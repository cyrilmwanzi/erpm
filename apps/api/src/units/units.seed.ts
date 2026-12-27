import { UnitDimension } from "@scace/db";

export interface SeedUnitDefinition {
  code: string;
  name: string;
  symbol: string;
  dimension: UnitDimension;
  allowDecimals: boolean;
  decimalPlaces: number;
  isBaseForDimension: boolean;
}

export interface SeedConversionDefinition {
  fromCode: string;
  toCode: string;
  factor: string;
  isExact: boolean;
  notes?: string;
}

export const DEFAULT_SYSTEM_UNITS: SeedUnitDefinition[] = [
  // Count
  {
    code: "UNIT",
    name: "Unit",
    symbol: "unit",
    dimension: UnitDimension.COUNT,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: true,
  },
  {
    code: "EA",
    name: "Each",
    symbol: "ea",
    dimension: UnitDimension.COUNT,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
  {
    code: "PR",
    name: "Pair",
    symbol: "pr",
    dimension: UnitDimension.COUNT,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
  {
    code: "DZ",
    name: "Dozen",
    symbol: "dz",
    dimension: UnitDimension.COUNT,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },

  // Weight
  {
    code: "G",
    name: "Gram",
    symbol: "g",
    dimension: UnitDimension.WEIGHT,
    allowDecimals: true,
    decimalPlaces: 2,
    isBaseForDimension: true,
  },
  {
    code: "MG",
    name: "Milligram",
    symbol: "mg",
    dimension: UnitDimension.WEIGHT,
    allowDecimals: true,
    decimalPlaces: 2,
    isBaseForDimension: false,
  },
  {
    code: "KG",
    name: "Kilogram",
    symbol: "kg",
    dimension: UnitDimension.WEIGHT,
    allowDecimals: true,
    decimalPlaces: 3,
    isBaseForDimension: false,
  },
  {
    code: "T",
    name: "Metric Ton",
    symbol: "t",
    dimension: UnitDimension.WEIGHT,
    allowDecimals: true,
    decimalPlaces: 4,
    isBaseForDimension: false,
  },
  {
    code: "OZ",
    name: "Ounce",
    symbol: "oz",
    dimension: UnitDimension.WEIGHT,
    allowDecimals: true,
    decimalPlaces: 3,
    isBaseForDimension: false,
  },
  {
    code: "LB",
    name: "Pound",
    symbol: "lb",
    dimension: UnitDimension.WEIGHT,
    allowDecimals: true,
    decimalPlaces: 3,
    isBaseForDimension: false,
  },

  // Volume
  {
    code: "ML",
    name: "Milliliter",
    symbol: "ml",
    dimension: UnitDimension.VOLUME,
    allowDecimals: true,
    decimalPlaces: 1,
    isBaseForDimension: true,
  },
  {
    code: "CL",
    name: "Centiliter",
    symbol: "cl",
    dimension: UnitDimension.VOLUME,
    allowDecimals: true,
    decimalPlaces: 2,
    isBaseForDimension: false,
  },
  {
    code: "L",
    name: "Liter",
    symbol: "L",
    dimension: UnitDimension.VOLUME,
    allowDecimals: true,
    decimalPlaces: 3,
    isBaseForDimension: false,
  },
  {
    code: "FL_OZ",
    name: "Fluid Ounce",
    symbol: "fl oz",
    dimension: UnitDimension.VOLUME,
    allowDecimals: true,
    decimalPlaces: 2,
    isBaseForDimension: false,
  },
  {
    code: "CUP",
    name: "Cup",
    symbol: "cup",
    dimension: UnitDimension.VOLUME,
    allowDecimals: true,
    decimalPlaces: 2,
    isBaseForDimension: false,
  },
  {
    code: "GAL",
    name: "Gallon (US)",
    symbol: "gal",
    dimension: UnitDimension.VOLUME,
    allowDecimals: true,
    decimalPlaces: 3,
    isBaseForDimension: false,
  },

  // Length
  {
    code: "MM",
    name: "Millimeter",
    symbol: "mm",
    dimension: UnitDimension.LENGTH,
    allowDecimals: true,
    decimalPlaces: 1,
    isBaseForDimension: true,
  },
  {
    code: "CM",
    name: "Centimeter",
    symbol: "cm",
    dimension: UnitDimension.LENGTH,
    allowDecimals: true,
    decimalPlaces: 2,
    isBaseForDimension: false,
  },
  {
    code: "M",
    name: "Meter",
    symbol: "m",
    dimension: UnitDimension.LENGTH,
    allowDecimals: true,
    decimalPlaces: 3,
    isBaseForDimension: false,
  },
  {
    code: "IN",
    name: "Inch",
    symbol: "in",
    dimension: UnitDimension.LENGTH,
    allowDecimals: true,
    decimalPlaces: 2,
    isBaseForDimension: false,
  },
  {
    code: "FT",
    name: "Foot",
    symbol: "ft",
    dimension: UnitDimension.LENGTH,
    allowDecimals: true,
    decimalPlaces: 3,
    isBaseForDimension: false,
  },

  // Packaging
  {
    code: "PACK",
    name: "Pack",
    symbol: "pk",
    dimension: UnitDimension.PACK,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: true,
  },
  {
    code: "BOX",
    name: "Box",
    symbol: "box",
    dimension: UnitDimension.PACK,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
  {
    code: "CASE",
    name: "Case",
    symbol: "cs",
    dimension: UnitDimension.PACK,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
  {
    code: "CARTON",
    name: "Carton",
    symbol: "ctn",
    dimension: UnitDimension.PACK,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
  {
    code: "BAG",
    name: "Bag",
    symbol: "bag",
    dimension: UnitDimension.PACK,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
  {
    code: "SACK",
    name: "Sack",
    symbol: "sk",
    dimension: UnitDimension.PACK,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
  {
    code: "DRUM",
    name: "Drum",
    symbol: "drum",
    dimension: UnitDimension.PACK,
    allowDecimals: true,
    decimalPlaces: 2,
    isBaseForDimension: false,
  },
  {
    code: "TRAY",
    name: "Tray",
    symbol: "tray",
    dimension: UnitDimension.PACK,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
  {
    code: "PALLET",
    name: "Pallet",
    symbol: "plt",
    dimension: UnitDimension.PACK,
    allowDecimals: false,
    decimalPlaces: 0,
    isBaseForDimension: false,
  },
];

export const DEFAULT_SYSTEM_CONVERSIONS: SeedConversionDefinition[] = [
  // Count
  { fromCode: "EA", toCode: "UNIT", factor: "1", isExact: true },
  { fromCode: "PR", toCode: "UNIT", factor: "2", isExact: true },
  { fromCode: "DZ", toCode: "UNIT", factor: "12", isExact: true },

  // Weight (base: G)
  { fromCode: "KG", toCode: "G", factor: "1000", isExact: true },
  { fromCode: "G", toCode: "MG", factor: "1000", isExact: true },
  { fromCode: "T", toCode: "KG", factor: "1000", isExact: true },
  { fromCode: "LB", toCode: "G", factor: "453.59237", isExact: false },
  { fromCode: "OZ", toCode: "G", factor: "28.349523", isExact: false },
  { fromCode: "LB", toCode: "OZ", factor: "16", isExact: true },

  // Volume (base: ML)
  { fromCode: "L", toCode: "ML", factor: "1000", isExact: true },
  { fromCode: "CL", toCode: "ML", factor: "10", isExact: true },
  { fromCode: "CUP", toCode: "ML", factor: "240", isExact: false },
  { fromCode: "FL_OZ", toCode: "ML", factor: "29.57353", isExact: false },
  { fromCode: "GAL", toCode: "L", factor: "3.785412", isExact: false },

  // Length (base: MM)
  { fromCode: "CM", toCode: "MM", factor: "10", isExact: true },
  { fromCode: "M", toCode: "CM", factor: "100", isExact: true },
  { fromCode: "IN", toCode: "MM", factor: "25.4", isExact: true },
  { fromCode: "FT", toCode: "IN", factor: "12", isExact: true },
];
