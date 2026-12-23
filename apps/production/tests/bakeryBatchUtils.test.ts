import assert from "node:assert/strict";
import test from "node:test";
import {
  PRODUCT_TEMPLATES,
  computeWeightVariance,
  deriveProductCode,
  deriveShiftCode,
  formatBakeryBatchCode,
  formatDateToken,
  getJulianDayOfYear,
  inferProductTemplate,
  resolveEffectiveSequence,
  scaleQtyString,
} from "../src/lib/bakeryBatchUtils.ts";
import type { BakerySettingsState } from "../src/types/scace.ts";

const baseSettings: BakerySettingsState = {
  batchPrefix: "SCB",
  dateFormat: "YYMMDD",
  separator: "-",
  includeProductCode: true,
  includeShiftCode: true,
  seqPadding: 3,
  dailyReset: true,
  lastSeqDate: "2026-12-22",
  nextSeq: 7,
  requirePostBakeQa: true,
  allergenLineClearance: true,
  ovenLineProfile: "MIWE Condo + Bongard Rack",
  prooferTempC: 27.5,
  prooferHumidityPct: 78,
};

test("getJulianDayOfYear computes standard and leap-year Julian days accurately", () => {
  assert.equal(getJulianDayOfYear(new Date(2026, 0, 1)), 1);
  assert.equal(getJulianDayOfYear(new Date(2026, 11, 31)), 365);
  assert.equal(getJulianDayOfYear(new Date(2024, 1, 29)), 60);
  assert.equal(getJulianDayOfYear(new Date(2024, 11, 31)), 366);
});

test("formatDateToken supports YYMM, YYMMDD, YYYYMMDD, and YYJJJ", () => {
  const sample = new Date(2026, 11, 22); // 2026-12-22 (day 356)
  assert.equal(formatDateToken(sample, "YYMM"), "2612");
  assert.equal(formatDateToken(sample, "YYMMDD"), "261222");
  assert.equal(formatDateToken(sample, "YYYYMMDD"), "20261222");
  assert.equal(formatDateToken(sample, "YYJJJ"), "26356");
});

test("formatBakeryBatchCode builds structured bakery IDs with toggles, separators, and padding", () => {
  const d = new Date(2026, 11, 22);
  assert.equal(
    formatBakeryBatchCode(baseSettings, {
      recipe: { id: "RCP-CAK-06", name: "Vanilla Cake" },
      wave: "Morning (07:30)",
      date: d,
    }),
    "SCB-261222-CAK-M-007",
  );
  assert.equal(
    formatBakeryBatchCode(
      { ...baseSettings, dateFormat: "YYJJJ", separator: "_", seqPadding: 4, nextSeq: 12 },
      { recipe: { id: "RCP-SRD-04", name: "Country Sourdough" }, wave: "Dawn (04:00)", date: d },
    ),
    "SCB_26356_SRD_D_0012",
  );
  assert.equal(
    formatBakeryBatchCode(
      {
        ...baseSettings,
        separator: "",
        includeProductCode: false,
        includeShiftCode: false,
        seqPadding: 2,
        nextSeq: 3,
      },
      { wave: "Midday (11:00)", date: d },
    ),
    "SCB26122203",
  );
});

test("resolveEffectiveSequence resets to 1 when dailyReset is enabled and date rolls over", () => {
  assert.equal(resolveEffectiveSequence(baseSettings, new Date(2026, 11, 22)), 7);
  assert.equal(resolveEffectiveSequence(baseSettings, new Date(2026, 11, 23)), 1);
  assert.equal(
    resolveEffectiveSequence({ ...baseSettings, dailyReset: false }, new Date(2026, 11, 23)),
    7,
  );
});

test("deriveProductCode and deriveShiftCode normalize recipe and wave tokens", () => {
  assert.equal(deriveProductCode("RCP-CRS-01", "Butter Croissant"), "CRS");
  assert.equal(deriveProductCode(undefined, "Focaccia"), "FOC");
  assert.equal(deriveShiftCode("Dawn (04:00)"), "D");
  assert.equal(deriveShiftCode("Morning (07:30)"), "M");
  assert.equal(deriveShiftCode("Midday (11:00)"), "A");
});

test("inferProductTemplate maps bakery recipes to the right workflow template", () => {
  assert.equal(
    inferProductTemplate({ id: "RCP-CAK-06", name: "Vanilla Cake", category: "ENRICHED_PASTRY" }),
    "CELEBRATION_CAKE",
  );
  assert.equal(
    inferProductTemplate({ id: "RCP-SRD-04", name: "Country Sourdough", category: "ARTISAN_BREAD" }),
    "ARTISAN_BREAD",
  );
  assert.equal(
    inferProductTemplate({ id: "RCP-CRS-01", name: "Butter Croissant", category: "VIENNOISERIE" }),
    "LAMINATED_PASTRY",
  );
  assert.equal(
    inferProductTemplate({ id: "RCP-FOC-02", name: "Rosemary Focaccia", category: "ARTISAN_BREAD" }),
    "SAVORY_FOCACCIA",
  );
  assert.ok(PRODUCT_TEMPLATES.CELEBRATION_CAKE.buildStages({
    station: "Deck 1",
    flourLot: "LOT-CAK-301",
    priority: "STANDARD",
    window: "08:00 – 09:00",
    bakeTempC: 175,
    bakeMinutes: 35,
    steamSeconds: 0,
    coldProofHours: 0,
    hydrationPct: 68,
  }).length >= 4);
});

test("computeWeightVariance flags deviations beyond ±2% tolerance and scaleQtyString scales weights", () => {
  const ok = computeWeightVariance(10, 10.15);
  assert.equal(ok?.outOfTolerance, false);
  const bad = computeWeightVariance(10, 10.35);
  assert.equal(bad?.outOfTolerance, true);
  assert.equal(bad?.pct, 3.5);
  assert.equal(scaleQtyString("10.00 kg", 0.5), "5.00 kg");
  assert.equal(computeWeightVariance(10, undefined), null);
});
