import type {
  BakeryBatch,
  BakeryProductTemplate,
  BakeryRecipe,
  BakerySettingsState,
} from "../types/scace.ts";

export interface ProductTemplateDef {
  id: BakeryProductTemplate;
  label: string;
  shortLabel: string;
  description: string;
  defaultHolding: "AMBIENT" | "CHILLED" | "FROZEN";
  readingHint: string;
  buildStages: (ctx: {
    station: string;
    flourLot: string;
    priority: string;
    window: string;
    bakeTempC: number;
    bakeMinutes: number;
    steamSeconds: number;
    coldProofHours: number;
    hydrationPct: number;
  }) => {
    stage: string;
    window: string;
    reading: string;
    status: "DONE" | "ACTIVE" | "QUEUED" | "PENDING";
  }[];
}

export const PRODUCT_TEMPLATES: Record<BakeryProductTemplate, ProductTemplateDef> = {
  ARTISAN_BREAD: {
    id: "ARTISAN_BREAD",
    label: "Artisan Bread",
    shortLabel: "Bread",
    description: "Autolyse, levain bulk ferment, cold retard, scoring, hearth steam bake, core temp check.",
    defaultHolding: "AMBIENT",
    readingHint: "e.g. DDT 24.5 °C · pH 4.2 · 94 °C core",
    buildStages: (ctx) => [
      {
        stage: "1. Scaling & Autolyse",
        window: ctx.window,
        reading: `${ctx.priority} · Flour ${ctx.flourLot} · ${ctx.hydrationPct}% hydr.`,
        status: "ACTIVE",
      },
      {
        stage: "2. Levain Mix & Bulk Ferment",
        window: "Fold schedule · 3–4h",
        reading: "Target DDT 24–25 °C · pH pending",
        status: "QUEUED",
      },
      {
        stage: "3. Divide, Shape & Cold Retard",
        window: `${ctx.coldProofHours}h target`,
        reading: "Check banneton fill & surface tension",
        status: "QUEUED",
      },
      {
        stage: `4. Score & Hearth Bake (${ctx.station})`,
        window: `${ctx.bakeMinutes} min @ ${ctx.bakeTempC} °C`,
        reading: ctx.steamSeconds > 0 ? `Steam ${ctx.steamSeconds}s · Vent @ 65%` : "Dry hearth",
        status: "QUEUED",
      },
      {
        stage: "5. Core Temp, Weight & Label",
        window: "Cool ≥ 45 min",
        reading: "Target ≥ 94 °C internal · log net wt",
        status: "QUEUED",
      },
    ],
  },
  CELEBRATION_CAKE: {
    id: "CELEBRATION_CAKE",
    label: "Celebration Cake",
    shortLabel: "Cake",
    description: "Batter aeration, pan fill check, bake level test, chill, fill/crumb coat, allergen & box label.",
    defaultHolding: "CHILLED",
    readingHint: "e.g. Batter 20 °C · Skewer clean · Chilled 4 °C",
    buildStages: (ctx) => [
      {
        stage: "1. Scaling & Batter Emulsion",
        window: ctx.window,
        reading: `${ctx.priority} · Flour ${ctx.flourLot} · Verify eggs & dairy`,
        status: "ACTIVE",
      },
      {
        stage: "2. Pan Prep & Fill Weight",
        window: "Pre-bake check",
        reading: "Check uniform tin fill weight & release",
        status: "QUEUED",
      },
      {
        stage: `3. Bake & Level Check (${ctx.station})`,
        window: `${ctx.bakeMinutes} min @ ${ctx.bakeTempC} °C`,
        reading: "Dry heat · Skewer test & dome check",
        status: "QUEUED",
      },
      {
        stage: "4. Cool, Chill & Crumb Coat",
        window: "Chill to ≤ 5 °C",
        reading: "Record layer fill, buttercream & finish",
        status: "QUEUED",
      },
      {
        stage: "5. Allergen Label & Final Box",
        window: "Chilled dispatch gate",
        reading: "Verify wheat/egg/dairy label & best-before",
        status: "QUEUED",
      },
    ],
  },
  LAMINATED_PASTRY: {
    id: "LAMINATED_PASTRY",
    label: "Laminated Pastry",
    shortLabel: "Pastry",
    description: "Détrempe mix, butter lock-in & turns, sheeting & cut, proofer check, egg wash & glaze bake.",
    defaultHolding: "AMBIENT",
    readingHint: "e.g. Butter 14 °C · 3-4-3 turns · Proofer 27 °C",
    buildStages: (ctx) => [
      {
        stage: "1. Détrempe Mix & Chill",
        window: ctx.window,
        reading: `${ctx.priority} · Flour ${ctx.flourLot} · Chill dough ≤ 4 °C`,
        status: "ACTIVE",
      },
      {
        stage: "2. Butter Lock-In & Lamination",
        window: "Book & letter folds",
        reading: "Target butter temp 13–15 °C · verify turns",
        status: "QUEUED",
      },
      {
        stage: "3. Sheet, Cut, Shape & Proof",
        window: `${ctx.coldProofHours}h retard / proof`,
        reading: "Target wobble proof · 27 °C / 78% RH",
        status: "QUEUED",
      },
      {
        stage: `4. Egg Wash & Bake (${ctx.station})`,
        window: `${ctx.bakeMinutes} min @ ${ctx.bakeTempC} °C`,
        reading: ctx.steamSeconds > 0 ? `Initial steam ${ctx.steamSeconds}s` : "Convection dry bake",
        status: "QUEUED",
      },
      {
        stage: "5. Cool, Glaze & Honeycomb Check",
        window: "Post-bake inspection",
        reading: "Log net unit weight & shelf-life sticker",
        status: "QUEUED",
      },
    ],
  },
  SAVORY_FOCACCIA: {
    id: "SAVORY_FOCACCIA",
    label: "Savory / Focaccia",
    shortLabel: "Savory",
    description: "High-hydration mix, pan olive oil dress, dimple & topping prep, bake, oil/herb finish & label.",
    defaultHolding: "AMBIENT",
    readingHint: "e.g. Oil dress 80g/tray · 96 °C core",
    buildStages: (ctx) => [
      {
        stage: "1. Scaling & High-Hydration Mix",
        window: ctx.window,
        reading: `${ctx.priority} · Flour ${ctx.flourLot} · ${ctx.hydrationPct}% hydr.`,
        status: "ACTIVE",
      },
      {
        stage: "2. Cold Ferment & Tray Press",
        window: `${ctx.coldProofHours}h target`,
        reading: "Oil sheet pans & verify even spread",
        status: "QUEUED",
      },
      {
        stage: "3. Dimple, Brine & Toppings",
        window: "Pre-load station check",
        reading: "Log herbs/cheese/allium topping lots",
        status: "QUEUED",
      },
      {
        stage: `4. Deck Bake (${ctx.station})`,
        window: `${ctx.bakeMinutes} min @ ${ctx.bakeTempC} °C`,
        reading: ctx.steamSeconds > 0 ? `Steam ${ctx.steamSeconds}s` : "Crisp bottom check",
        status: "QUEUED",
      },
      {
        stage: "5. Finish Oil, Cut & Pack Label",
        window: "Cool to ambient",
        reading: "Log slab weight, pack count & best-before",
        status: "QUEUED",
      },
    ],
  },
  CUSTOM: {
    id: "CUSTOM",
    label: "Custom Run",
    shortLabel: "Custom",
    description: "General-purpose 4-stage checklist for specialty, seasonal, or R&D bakery runs.",
    defaultHolding: "AMBIENT",
    readingHint: "Enter manual observation or measurement",
    buildStages: (ctx) => [
      {
        stage: "1. Scaling & Mix Queue",
        window: ctx.window,
        reading: `${ctx.priority} · Flour ${ctx.flourLot}`,
        status: "ACTIVE",
      },
      {
        stage: "2. Prep & Resting",
        window: `${ctx.coldProofHours}h target`,
        reading: `${ctx.hydrationPct}% hydration`,
        status: "QUEUED",
      },
      {
        stage: `3. Bake (${ctx.station})`,
        window: `${ctx.bakeMinutes} min @ ${ctx.bakeTempC} °C`,
        reading: ctx.steamSeconds > 0 ? `Steam ${ctx.steamSeconds}s` : "Dry heat",
        status: "QUEUED",
      },
      {
        stage: "4. Final Check & Labeling",
        window: "Post-bake gate",
        reading: "Core temp, weight & best-before label",
        status: "QUEUED",
      },
    ],
  },
};

export const PRODUCT_TEMPLATE_LIST: ProductTemplateDef[] = [
  PRODUCT_TEMPLATES.ARTISAN_BREAD,
  PRODUCT_TEMPLATES.CELEBRATION_CAKE,
  PRODUCT_TEMPLATES.LAMINATED_PASTRY,
  PRODUCT_TEMPLATES.SAVORY_FOCACCIA,
  PRODUCT_TEMPLATES.CUSTOM,
];

export function inferProductTemplate(recipe?: Pick<BakeryRecipe, "id" | "name" | "category">): BakeryProductTemplate {
  if (!recipe) return "CUSTOM";
  const name = recipe.name.toLowerCase();
  const id = recipe.id.toUpperCase();
  if (id.includes("CAK") || name.includes("cake") || name.includes("sponge") || name.includes("torte")) {
    return "CELEBRATION_CAKE";
  }
  if (name.includes("focaccia") || name.includes("savory") || name.includes("flatbread") || name.includes("pizza")) {
    return "SAVORY_FOCACCIA";
  }
  if (recipe.category === "VIENNOISERIE" || recipe.category === "ENRICHED_PASTRY" || name.includes("croissant") || name.includes("danish") || name.includes("brioche") || name.includes("tart")) {
    return "LAMINATED_PASTRY";
  }
  if (recipe.category === "ARTISAN_BREAD" || recipe.category === "RYE_HERITAGE") {
    return "ARTISAN_BREAD";
  }
  return "CUSTOM";
}

export function deriveProductCode(recipeId?: string, recipeName?: string): string {
  if (recipeId) {
    const parts = recipeId.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    const candidate = parts.find((p) => p !== "RCP" && p !== "REC" && p !== "BTH" && !/^\d+$/.test(p));
    if (candidate) {
      return candidate.slice(0, 3).padEnd(3, "X");
    }
  }
  if (recipeName) {
    const alpha = recipeName.toUpperCase().replace(/[^A-Z]/g, "");
    if (alpha.length > 0) return alpha.slice(0, 3).padEnd(3, "X");
  }
  return "GEN";
}

export function deriveShiftCode(wave?: BakeryBatch["wave"] | string): string {
  if (!wave) return "M";
  const lower = wave.toLowerCase();
  if (lower.startsWith("dawn")) return "D";
  if (lower.startsWith("morning")) return "M";
  if (lower.startsWith("midday") || lower.startsWith("afternoon")) return "A";
  if (lower.startsWith("night") || lower.startsWith("overnight")) return "N";
  return "M";
}

export function toISOShortDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getJulianDayOfYear(date: Date = new Date()): number {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const current = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((current - start) / 86400000);
}

export function formatDateToken(
  date: Date = new Date(),
  format: BakerySettingsState["dateFormat"] = "YYMMDD",
): string {
  const yyyy = String(date.getFullYear());
  const yy = yyyy.slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  if (format === "YYMM") return `${yy}${mm}`;
  if (format === "YYYYMMDD") return `${yyyy}${mm}${dd}`;
  if (format === "YYJJJ") return `${yy}${String(getJulianDayOfYear(date)).padStart(3, "0")}`;
  return `${yy}${mm}${dd}`;
}

export function resolveEffectiveSequence(settings: BakerySettingsState, date: Date = new Date()): number {
  const todayISO = toISOShortDate(date);
  if (settings.dailyReset && settings.lastSeqDate && settings.lastSeqDate !== todayISO) {
    return 1;
  }
  return Math.max(1, Math.floor(Number(settings.nextSeq) || 1));
}

export function formatBakeryBatchCode(
  settings: BakerySettingsState,
  opts?: {
    recipe?: Pick<BakeryRecipe, "id" | "name">;
    recipeId?: string;
    recipeName?: string;
    wave?: BakeryBatch["wave"] | string;
    date?: Date;
    seqOverride?: number;
  },
): string {
  const date = opts?.date ?? new Date();
  const prefix = (settings.batchPrefix || "SCB").toUpperCase().replace(/[^A-Z0-9]/g, "") || "SCB";
  const sep = settings.separator ?? "-";
  const dateToken = formatDateToken(date, settings.dateFormat || "YYMMDD");
  const padLen = settings.seqPadding ?? 3;
  const rawSeq = opts?.seqOverride ?? resolveEffectiveSequence(settings, date);
  const seqToken = String(Math.max(1, Math.floor(rawSeq))).padStart(padLen, "0");

  const tokens: string[] = [prefix, dateToken];
  if (settings.includeProductCode) {
    tokens.push(deriveProductCode(opts?.recipe?.id ?? opts?.recipeId, opts?.recipe?.name ?? opts?.recipeName));
  }
  if (settings.includeShiftCode) {
    tokens.push(deriveShiftCode(opts?.wave));
  }
  tokens.push(seqToken);
  return tokens.join(sep);
}

export function parseQtyNumber(qtyStr: string): { value: number; unit: string } {
  const m = qtyStr.trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*(.*)$/);
  if (!m) return { value: 0, unit: "kg" };
  return { value: Number(m[1]) || 0, unit: m[2].trim() || "kg" };
}

export function scaleQtyString(qtyStr: string, factor: number): string {
  const { value, unit } = parseQtyNumber(qtyStr);
  if (value <= 0) return qtyStr;
  return `${(value * factor).toFixed(2)} ${unit}`;
}

export function computeWeightVariance(
  targetQty: number,
  actualQty?: number,
): { diff: number; pct: number; outOfTolerance: boolean } | null {
  if (actualQty === undefined || Number.isNaN(actualQty) || targetQty <= 0) return null;
  const diff = Number((actualQty - targetQty).toFixed(2));
  const pct = Number((((actualQty - targetQty) / targetQty) * 100).toFixed(1));
  return {
    diff,
    pct,
    outOfTolerance: Math.abs(pct) > 2,
  };
}
