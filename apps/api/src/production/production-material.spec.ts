import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ConflictException } from "@nestjs/common";
import {
  computeConsumptionVariance,
  computeLineCostCentsFromMicro,
  computeRatioMicro,
  computeScaledBomRequirementMicro,
  decimalLikeToMicro,
  getStockBalanceAvailableMicro,
  throwInsufficientMaterialShortage,
} from "./production-material.utils.js";
import { computeNextRunDate, formatIsoDate } from "./b2b-schedules.service.js";

describe("production-material.utils decimal precision", () => {
  it("scales fractional BOM quantities without rounding up to whole units", () => {
    const baseQtyMicro = decimalLikeToMicro("0.05"); // 0.05 kg
    const scaleMicro = decimalLikeToMicro("2.5"); // 2.5x batch
    const res = computeScaledBomRequirementMicro(baseQtyMicro, scaleMicro, 0);
    assert.equal(res.netReqMicro, 125_000n); // 0.125 kg
    assert.equal(res.scrapAllowanceMicro, 0n);
    assert.equal(res.grossReqMicro, 125_000n);
  });

  it("applies scrap allowance in basis points accurately on decimal quantities", () => {
    const baseQtyMicro = decimalLikeToMicro("1.2"); // 1.2 kg
    const scaleMicro = decimalLikeToMicro("1");
    const res = computeScaledBomRequirementMicro(baseQtyMicro, scaleMicro, 500); // 5% scrap
    assert.equal(res.netReqMicro, 1_200_000n);
    assert.equal(res.scrapAllowanceMicro, 60_000n); // 0.06 kg
    assert.equal(res.grossReqMicro, 1_260_000n); // 1.26 kg
  });

  it("computes exact ratios and line costs from micro quantities", () => {
    const ratio = computeRatioMicro(decimalLikeToMicro("7.5"), decimalLikeToMicro("3"));
    assert.equal(ratio, 2_500_000n); // 2.5
    const cost = computeLineCostCentsFromMicro(1200, decimalLikeToMicro("0.25"));
    assert.equal(cost, 300); // $3.00 for 0.25 @ $12.00
  });

  it("computes available stock from decimal onHand minus reserved without negative overflow", () => {
    const avail = getStockBalanceAvailableMicro({
      onHandQty: 1,
      reservedQty: 0,
      onHandQtyDecimal: "1.750000",
      reservedQtyDecimal: "0.500000",
    });
    assert.equal(avail, 1_250_000n);

    const clamped = getStockBalanceAvailableMicro({
      onHandQty: 0,
      reservedQty: 0,
      onHandQtyDecimal: "0.200000",
      reservedQtyDecimal: "0.500000",
    });
    assert.equal(clamped, 0n);
  });

  it("computes planned vs actual consumption variance accurately", () => {
    const over = computeConsumptionVariance({
      plannedBaseMicro: decimalLikeToMicro("2.0"),
      actualBaseMicro: decimalLikeToMicro("2.5"),
      unitCostCents: 400,
    });
    assert.equal(over.varianceBaseMicro, 500_000n);
    assert.equal(over.varianceBaseQtyDecimal, "0.5");
    assert.equal(over.variancePercent, 25);
    assert.equal(over.varianceCostCents, 200);

    const under = computeConsumptionVariance({
      plannedBaseMicro: decimalLikeToMicro("2.0"),
      actualBaseMicro: decimalLikeToMicro("1.5"),
      unitCostCents: 400,
    });
    assert.equal(under.varianceBaseMicro, -500_000n);
    assert.equal(under.variancePercent, -25);
    assert.equal(under.varianceCostCents, -200);
  });

  it("throws 409 INSUFFICIENT_MATERIAL_STOCK with full structured shortages list", () => {
    assert.throws(
      () =>
        throwInsufficientMaterialShortage(
          [
            {
              itemId: "item_flour",
              sku: "FLR-001",
              name: "Bread Flour",
              locationId: "loc_main",
              locationCode: "MAIN",
              unitId: "unit_kg",
              unitSymbol: "kg",
              baseUnitSymbol: "kg",
              conversionFactorDecimal: "1",
              requiredQtyDecimal: "5.25",
              requiredBaseQtyDecimal: "5.25",
              scrapAllowanceBaseQtyDecimal: "0.25",
              availableBaseQtyDecimal: "3.0",
              shortageBaseQtyDecimal: "2.25",
              shortageQtyDecimal: "2.25",
              bomLineId: "line_1",
              allowNegativeStock: false,
              trackInventory: true,
            },
          ],
          "launch batch B-001",
        ),
      (err: unknown) => {
        assert.ok(err instanceof ConflictException);
        const body = err.getResponse() as { code: string; shortages: Array<{ sku: string }> };
        assert.equal(body.code, "INSUFFICIENT_MATERIAL_STOCK");
        assert.equal(body.shortages.length, 1);
        assert.equal(body.shortages[0]?.sku, "FLR-001");
        return true;
      },
    );
  });
});

describe("b2b-schedules computeNextRunDate", () => {
  it("picks the same day when strictlyAfter is false and day matches", () => {
    // 2027-01-04 is a Monday (day 1)
    const next = computeNextRunDate({
      daysOfWeek: [1, 3, 5],
      fromDate: new Date("2027-01-04T08:00:00Z"),
    });
    assert.ok(next);
    assert.equal(formatIsoDate(next), "2027-01-04");
  });

  it("advances to next scheduled weekday when strictlyAfter is true", () => {
    // 2027-01-04 is Monday -> next in [1,3,5] is Wednesday 2027-01-06
    const next = computeNextRunDate({
      daysOfWeek: [1, 3, 5],
      fromDate: new Date("2027-01-04T08:00:00Z"),
      strictlyAfter: true,
    });
    assert.ok(next);
    assert.equal(formatIsoDate(next), "2027-01-06");
  });

  it("returns null when next valid day is past endsOn", () => {
    const next = computeNextRunDate({
      daysOfWeek: [5],
      fromDate: new Date("2027-01-04T08:00:00Z"),
      endsOn: new Date("2027-01-06T00:00:00Z"),
    });
    assert.equal(next, null);
  });

  it("returns null when daysOfWeek has no valid weekdays", () => {
    const next = computeNextRunDate({
      daysOfWeek: [],
      fromDate: new Date("2027-01-04T08:00:00Z"),
    });
    assert.equal(next, null);
  });
});
