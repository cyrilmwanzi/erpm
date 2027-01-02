export type FacilityMode = "factory" | "bakery";

export type RouteId =
  // Shared
  | "setup"
  | "signin"
  // Factory (21 screens)
  | "f-command"
  | "f-orders"
  | "f-order-detail"
  | "f-dispatch"
  | "f-operator"
  | "f-task-detail"
  | "f-qa"
  | "f-qa-detail"
  | "f-batches"
  | "f-batch-detail"
  | "f-engineering"
  | "f-spec-detail"
  | "f-inventory"
  | "f-lot-detail"
  | "f-shortages"
  | "f-fulfillment"
  | "f-fulfillment-detail"
  | "f-approvals"
  | "f-approval-detail"
  | "f-workflows"
  | "f-workflow-detail"
  | "f-settings"
  // Bakery (16 screens, including New Batch Dialog and Create Recipe Sheet triggers/views)
  | "b-command"
  | "b-orders"
  | "b-order-detail"
  | "b-schedule"
  | "b-station"
  | "b-qa"
  | "b-qa-detail"
  | "b-batches"
  | "b-batch-detail"
  | "b-new-batch"
  | "b-recipes"
  | "b-recipe-detail"
  | "b-create-recipe"
  | "b-inventory"
  | "b-shortages"
  | "b-fulfillment"
  | "b-approvals"
  | "b-approval-detail"
  | "b-workflows"
  | "b-workflow-detail"
  | "b-settings"
  // Fallback
  | "not-found";

export interface NavState {
  route: RouteId;
  entityId?: string;
}

export type StatusTone = "success" | "warning" | "info" | "destructive" | "secondary" | "tertiary" | "neutral";

export interface ApiOrganization {
  id: string;
  name: string;
  slug: string;
  role: string;
  memberId?: string;
  logo?: string | null;
}

export interface ApiLocation {
  id: string;
  code: string;
  name: string;
  type: "RETAIL_STORE" | "WAREHOUSE" | string;
}

export interface ConnectionConfig {
  baseUrl: string;
  facilityMode: FacilityMode;
  orgId: string;
  orgSlug?: string;
  orgName?: string;
  branchId: string;
  branchName: string;
  tlsPinning: boolean;
  schemaVersion: string;
  lastCheckedAt: string;
}

export type RoleKey = "SUPERVISOR" | "QA_MANAGER" | "PLANNER" | "OPERATOR" | "READ_ONLY";

export interface SessionUser {
  id: string;
  name: string;
  role: string;
  roleKey?: RoleKey;
  badgeId: string;
  terminalId: string;
  email: string;
  facility: FacilityMode;
  serverRole?: string;
  permissions?: Record<string, string[]>;
}

export interface ScrapReworkEntry {
  id: string;
  type: "SCRAP" | "REWORK";
  qty: number;
  reason: string;
  costImpact: number;
  loggedBy: string;
  timestamp: string;
  notes?: string;
}

export interface ShortageOverrideLog {
  overriddenBy: string;
  role: string;
  reason: string;
  shortMaterials: string[];
  timestamp: string;
}

// ---------- Shared Preorder & Fulfillment Policy ----------
export type PreorderProductionRouting =
  | "AUTO_ON_SUBMIT"
  | "AUTO_AFTER_DEPOSIT"
  | "MANUAL_PUSH";

export interface FulfillmentPolicySettings {
  preorderProductionRouting: PreorderProductionRouting;
  requireFullPaymentForPickup: boolean;
}

export interface OrderAddonSelection {
  groupName?: string;
  optionName: string;
  quantity: number;
  unitPriceDelta?: number;
  totalPriceDelta?: number;
  productionInstructions?: string | null;
}

// ---------- Factory Entities ----------
export interface FactoryOrderLineItem {
  id: string;
  specId: string;
  name: string;
  subtitle: string;
  qty: number;
  unit: string;
  targetStation: string;
  batchId?: string;
  variantName?: string | null;
  addons?: OrderAddonSelection[];
  customSpecs?: Record<string, unknown> | null;
  customNotes?: string | null;
  status: "NOT_QUEUED" | "SCHEDULED" | "IN_PRODUCTION" | "QC_HOLD" | "RELEASED";
}

export interface FactoryOrder {
  id: string;
  orderNumber?: string;
  orderType?: "STANDARD" | "PREORDER" | "CUSTOM";
  planningStatus?: string | null;
  fulfillmentId?: string | null;
  fulfillmentStatus?: string | null;
  paymentStanding?: "PAID" | "DEPOSIT_PAID" | "UNPAID";
  totalAmount?: number;
  paidAmount?: number;
  balanceDue?: number;
  customer: string;
  product: string;
  specId: string;
  qty: number;
  unit: string;
  dueDate: string;
  priority: "RUSH" | "HIGH" | "NORMAL";
  status: "PENDING_REVIEW" | "SCHEDULED" | "IN_PRODUCTION" | "QC_HOLD" | "READY_TO_SHIP" | "DISPATCHED";
  branch: string;
  reservedLots: { lotId: string; material: string; qty: string; status: string }[];
  lineItems?: FactoryOrderLineItem[];
  gates: { label: string; done: boolean; owner: string }[];
  notes: string;
}

export interface FactoryBatch {
  id: string;
  orderId: string;
  product: string;
  specId: string;
  station: string;
  operator: string;
  shift: "Shift A" | "Shift B";
  window: string;
  outputDone: number;
  outputTarget: number;
  status: "IN_PRODUCTION" | "QC_HOLD" | "RELEASED" | "SCHEDULED" | "REJECTED";
  priority?: "RUSH" | "HIGH" | "NORMAL";
  progress: number;
  lotsConsumed: { lotId: string; material: string; qty: string; verified: boolean }[];
  operations: { step: string; title: string; operator: string; reading: string; status: "DONE" | "ACTIVE" | "PENDING"; timestamp: string }[];
  events?: { time: string; text: string }[];
  scrapRework?: ScrapReworkEntry[];
  laborMinutes?: number;
  laborRatePerHour?: number;
  overheadCost?: number;
  shortageOverride?: ShortageOverrideLog;
}

export interface OperatorTask {
  id: string;
  batchId: string;
  title: string;
  station: string;
  specId: string;
  operator: string;
  priority: "RUSH" | "HIGH" | "NORMAL";
  estMinutes: number;
  elapsedSeconds: number;
  status: "IN_PROGRESS" | "QUEUED" | "PAUSED" | "DONE";
  instructions: { id: string; text: string; target?: string; checked: boolean; reading?: string }[];
}

export interface QaInspection {
  id: string;
  batchId: string;
  orderId: string;
  product: string;
  inspector: string;
  aged: string;
  status: "QA_HOLD" | "IN_REVIEW" | "RELEASED" | "REJECTED" | "REWORK";
  severity: "NORMAL" | "AGED" | "CRITICAL";
  checkpoints: { id: string; param: string; target: string; measured: string; passed: boolean | null }[];
  notes: string;
}

export interface CatalogItemSummary {
  id: string;
  sku: string;
  name: string;
  type: string;
  unitOfMeasure: string;
  costPriceCents: number;
  sellable?: boolean;
  defaultProductionUnitId?: string | null;
  status?: string;
}

export interface UnitOfMeasureSummary {
  id: string;
  code: string;
  name: string;
  symbol: string;
  dimension: string;
  allowDecimals: boolean;
  decimalPlaces: number;
  isActive?: boolean;
}

export interface UnitConversionSummary {
  id: string;
  fromUnitId: string;
  toUnitId: string;
  factor: number;
  isExact: boolean;
  isActive?: boolean;
}

export interface EngineeringSpecBomLine {
  componentItemId?: string;
  sku: string;
  material: string;
  qtyPerUnit: string;
  quantity?: number;
  unitId?: string | null;
  unitSymbol?: string;
  baseUnit?: string;
  baseQuantity?: number;
  conversionFactor?: number;
  scrapBps?: number;
  notes?: string;
  lotClass: string;
}

export interface EngineeringSpec {
  id: string;
  code?: string;
  itemId?: string;
  outputSku?: string;
  outputName?: string;
  outputUnit?: string;
  yieldQty?: number;
  description?: string;
  notes?: string;
  name: string;
  revision: string;
  category: string;
  status: "APPROVED" | "IN_REVIEW" | "DRAFT";
  updatedAt: string;
  owner: string;
  tolerances: { param: string; nominal: string; tol: string; method: string }[];
  bom: EngineeringSpecBomLine[];
}

export interface InventoryLot {
  id: string;
  material: string;
  sku: string;
  supplier: string;
  qtyOnHand: number;
  qtyReserved: number;
  unit: string;
  location: string;
  expiresIn: string;
  receivedAt: string;
  status: "AVAILABLE" | "EXPIRING" | "QUARANTINE" | "LOW_STOCK";
  allocations: { batchId: string; orderId: string; qty: string; status: string }[];
  coaRef: string;
  itemId?: string;
  locationId?: string;
  unitCost?: number;
  notes?: string;
}

export interface FulfillmentOrder {
  id: string;
  customer: string;
  product: string;
  qty: string;
  carrier: string;
  dock: string;
  eta: string;
  status: "STAGING" | "READY" | "PICKED_UP" | "HOLD";
  blockingBatchId?: string;
  checklist: { label: string; checked: boolean }[];
  pallets: { id: string; boxes: number; weightKg: number; lotRef: string }[];
}

export interface ApprovalRequest {
  id: string;
  title: string;
  type: "BOM_CHANGE" | "LOT_OVERRIDE" | "QA_DEVIATION" | "RECIPE_UPDATE";
  refId: string;
  requestedBy: string;
  submittedAt: string;
  facility: FacilityMode;
  status: "PENDING" | "APPROVED" | "REJECTED";
  impact: string;
  summary: string;
  diffBefore: string;
  diffAfter: string;
}

export interface WorkflowRule {
  id: string;
  name: string;
  trigger: string;
  action: string;
  runs24h: number;
  successRate: string;
  enabled: boolean;
  lastRun: string;
  steps: { stage: string; detail: string; status: "OK" | "FALLBACK" }[];
  logs: { ts: string; batchId: string; outcome: string; durationMs: number }[];
}

export interface FactorySettingsState {
  batchPrefix: string;
  separator: "-" | "_" | "";
  plantSegment: "NYC01" | "L04" | "NONE";
  dateToken: "YYMM" | "YYYYMMDD" | "YYWww" | "NONE";
  seqPadding: 4 | 5 | 6;
  nextSeq: number;
  lotPrefix: string;
  qaPrefix: string;
  ebrPrefix: string;
  resetPolicy: "NEVER" | "MONTHLY" | "YEARLY";
  enforceDualSignOff: boolean;
  requirePhotoProof: boolean;
  autoHoldOnFail: boolean;
  shiftStart: string;
  shiftLengthHours: number;
}

// ---------- Bakery Entities ----------
export interface BakeryOrderLineItem {
  id: string;
  recipeId: string;
  name: string;
  subtitle: string;
  qty: number;
  unit: string;
  targetStation: string;
  allergens: string[];
  batchId?: string;
  variantName?: string | null;
  addons?: OrderAddonSelection[];
  customSpecs?: Record<string, unknown> | null;
  customNotes?: string | null;
  status: "NOT_QUEUED" | "QUEUED" | "IN_OVEN" | "PROOFING" | "MIXING" | "QA_HOLD" | "RELEASED" | "READY";
}

export interface BakeryOrder {
  id: string;
  orderNumber?: string;
  orderType?: "STANDARD" | "PREORDER" | "CUSTOM";
  planningStatus?: string | null;
  fulfillmentId?: string | null;
  fulfillmentStatus?: string | null;
  paymentStanding?: "PAID" | "DEPOSIT_PAID" | "UNPAID";
  totalAmount?: number;
  paidAmount?: number;
  balanceDue?: number;
  customer: string;
  routeId: string;
  channel: "WHOLESALE" | "CAFE" | "EVENT" | "GROCER" | "STANDING";
  deliveryWindow: string;
  dropPeriod: "MORNING" | "MIDDAY" | "AFTERNOON";
  itemCount: number;
  totalUnits: number;
  summaryItems: string;
  allergens: string[];
  primaryStation: string;
  leadBaker: string;
  status: "NEEDS_PRODUCTION" | "QUEUED" | "IN_PRODUCTION" | "QA_PENDING" | "QA_RELEASED" | "READY_TO_LOAD" | "DISPATCHED" | "PROOFING";
  lineItems: BakeryOrderLineItem[];
  prepNotes: string;
}

export type BakeryProductTemplate =
  | "ARTISAN_BREAD"
  | "CELEBRATION_CAKE"
  | "LAMINATED_PASTRY"
  | "SAVORY_FOCACCIA"
  | "CUSTOM";

export interface BakeryFinalCheck {
  coreTempC?: number;
  avgUnitWeightG?: number;
  holdingMode: "AMBIENT" | "CHILLED" | "FROZEN";
  packCount?: number;
  bestBefore: string;
  checkedBy?: string;
  checkedAt?: string;
  notes?: string;
}

export interface BakeryBatchManifestItem {
  name: string;
  lotRef: string;
  qty: string;
  checked?: boolean;
  actualLotId?: string;
  actualQty?: number;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface BakeryBatch {
  id: string;
  recipeId: string;
  orderId?: string;
  source: "STANDING" | string;
  product: string;
  station: string;
  baker: string;
  wave: "Dawn (04:00)" | "Morning (07:30)" | "Midday (11:00)";
  window: string;
  priority: "STANDARD" | "RUSH";
  stage: "QUEUED" | "AUTOLYSE" | "MIXING" | "BULK_FERMENT" | "PROOFING" | "BAKING" | "COOLING" | "QA_HOLD" | "RELEASED";
  tempC: number;
  targetTempC: number;
  steamPct: number;
  steamPulseSec: number;
  hydrationPct: number;
  doughWeightKg: number;
  yieldDone: number;
  yieldTarget: number;
  unitLabel: string;
  flourLot: string;
  butterLot?: string;
  bestBefore: string;
  ph: number;
  elapsedMinutes: number;
  totalMinutes: number;
  damperVentAtMin?: number;
  damperVented?: boolean;
  coldRetardLabel: string;
  qaSignedBy?: string;
  status: "QUEUED" | "MIXING" | "PROOFING" | "BAKING" | "IN_OVEN" | "PAUSED" | "QA_HOLD" | "RELEASED" | "SCHEDULED" | "CANCELLED";
  allergens: string[];
  curve: { min: number; actual: number; target: number; steam: number }[];
  stageLog: { stage: string; window: string; reading: string; status: "DONE" | "ACTIVE" | "QUEUED" | "PENDING"; checkedBy?: string; timestamp?: string }[];
  manifest: BakeryBatchManifestItem[];
  events: { time: string; text: string }[];
  scrapRework?: ScrapReworkEntry[];
  laborMinutes?: number;
  laborRatePerHour?: number;
  overheadCost?: number;
  shortageOverride?: ShortageOverrideLog;
  productTemplate?: BakeryProductTemplate;
  pausedReason?: string;
  cancelReason?: string;
  splitFromBatchId?: string;
  finalCheck?: BakeryFinalCheck;
}

export interface BakeryRecipeIngredient {
  componentItemId?: string;
  name: string;
  spec: string;
  bakersPct: number;
  weightKg: number;
  unitId?: string | null;
  unitSymbol?: string;
  baseUnit?: string;
  baseQty?: number;
  conversionFactor?: number;
  scrapBps?: number;
  notes?: string;
  allergen?: string;
}

export interface BakeryRecipe {
  id: string;
  code?: string;
  itemId?: string;
  outputSku?: string;
  outputName?: string;
  name: string;
  subtitle: string;
  category: "ARTISAN_BREAD" | "VIENNOISERIE" | "RYE_HERITAGE" | "ENRICHED_PASTRY";
  revision: number;
  updatedAt: string;
  updatedBy: string;
  hydrationPct: number;
  unitWeightG: number;
  bakedWeightG: number;
  defaultYield: number;
  yieldUnit: string;
  shelfLifeHours: number;
  bakeTempC: number;
  bakeMinutes: number;
  steamSeconds: number;
  coldProofHours: number;
  allergens: string[];
  requireQaGate: boolean;
  qaRequirementNote: string;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  ingredients: BakeryRecipeIngredient[];
  processSteps: { num: number; title: string; detail: string }[];
  notes: string;
  recentBatches: { batchId: string; date: string; yield: string; qa: string }[];
}

export interface BakeryQaCheck {
  id: string;
  batchId: string;
  recipeId: string;
  product: string;
  baker: string;
  station: string;
  yieldLabel: string;
  flourLot: string;
  butterLot?: string;
  bestBefore: string;
  unloadedAt: string;
  coolingMinutes: number;
  coreTempC: number;
  targetCoreTempC: number;
  avgWeightLabel: string;
  allergenBadge: string;
  allergens: string[];
  inspector: string;
  status: "QA_HOLD" | "RELEASED" | "REJECTED";
  checks: { id: string; title: string; detail: string; spec: string; measured: string; passed: boolean | null }[];
  timeline: { label: string; time: string }[];
  notes: string;
}

export interface BakeryOvenSlot {
  id: string;
  equipment: string;
  model: string;
  zone: string;
  tempC: number;
  targetC: number;
  humidityPct?: number;
  summaryText: string;
  status: "ACTIVE" | "RUNNING" | "PREHEATING" | "IDLE" | "SANITATION";
  currentBatchId?: string;
  currentProduct?: string;
  progress: number;
  slots: { time: string; batchId: string; label: string; startCol: number; spanCols: number; tone: StatusTone }[];
}

export interface BakeryIngredientLot {
  id: string;
  ingredient: string;
  category: "FLOUR" | "DAIRY" | "SWEETENER" | "YEAST" | "INCLUSION";
  supplier: string;
  labSpec: string;
  storage: string;
  qtyOnHand: number;
  unit: string;
  bestBefore: string;
  allergen: string;
  itemId?: string;
  locationId?: string;
  unitCost?: number;
  status: "RELEASED" | "USE_FIRST" | "LOW" | "EXPIRING" | "QUARANTINE";
}

export interface BakeryRouteOrder {
  orderId: string;
  customer: string;
  crates: number;
  tempZone: string;
  qaBatchId?: string;
  status: "PACKING" | "LOADED" | "DELIVERED";
}

export interface BakeryRoute {
  id: string;
  name: string;
  van: string;
  driver: string;
  departure: string;
  departedAt?: string;
  stops: number;
  cratesLoaded: number;
  cratesTotal: number;
  qaGateNote: string;
  blockingBatchId?: string;
  orders: BakeryRouteOrder[];
  status: "LOADING" | "HOLD" | "DISPATCHED" | "COMPLETED";
}

export interface BakerySettingsState {
  batchPrefix: string;
  dateFormat: "YYMM" | "YYMMDD" | "YYYYMMDD" | "YYJJJ";
  separator: "-" | "_" | "";
  includeProductCode: boolean;
  includeShiftCode: boolean;
  seqPadding: 2 | 3 | 4;
  dailyReset: boolean;
  lastSeqDate?: string;
  nextSeq: number;
  requirePostBakeQa: boolean;
  allergenLineClearance: boolean;
  ovenLineProfile: string;
  prooferTempC: number;
  prooferHumidityPct: number;
}
