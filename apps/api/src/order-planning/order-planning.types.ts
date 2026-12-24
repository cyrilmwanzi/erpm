import type {
  AddonChargeScope,
  CapacityReservationStatus,
  DeliveryMode,
  FulfillmentStatus,
  FulfillmentType,
  OrderPlanningStatus,
  OrderStatus,
  OrderType,
  PreorderDepositStatus,
  ProductionBatchStatus,
  ProductionPriority,
  ProductionQcStatus,
  StaffJobStatus,
} from "@scace/db";
import type {
  AddonSelectionInput,
  ResolvedSelectedAddon,
} from "../addons/addons.types.js";

export interface UpsertCapacityPolicyInput {
  id?: string;
  code: string;
  name: string;
  locationId?: string | null;
  workCenterId?: string | null;
  orderType?: OrderType | null;
  slotIntervalMinutes?: number;
  maxOrdersPerSlot?: number;
  maxUnitsPerSlot?: number;
  maxProductionMinutesPerSlot?: number;
  dailyProductionCapMinutes?: number | null;
  minLeadTimeMinutes?: number;
  cutoffLeadMinutes?: number;
  maxStaffUtilizationPct?: number;
  operatingHours?: Record<
    string,
    { enabled?: boolean; startHour?: number; endHour?: number }
  > | null;
  isActive?: boolean;
}

export interface ListCapacityPoliciesQuery {
  locationId?: string;
  workCenterId?: string;
  orderType?: OrderType;
  isActive?: boolean;
}

export interface EvaluateLineInput {
  itemId: string;
  quantity: number;
  packId?: string | null;
  servicePlanId?: string | null;
  isCustom?: boolean;
  customizationSpecs?: Record<string, unknown> | null;
  customNotes?: string | null;
  customBomId?: string | null;
  customRoutingId?: string | null;
  requestedDueAt?: string | null;
  requiredSkills?: string[];
  estimatedMinutesOverride?: number | null;
  overrideUnitPriceCents?: number | null;
  addonSelections?: AddonSelectionInput[];
}

export interface EvaluateAvailabilityInput {
  locationId: string;
  customerId?: string | null;
  orderType?: OrderType;
  priceBookId?: string | null;
  promoCodes?: string[];
  currency?: string;
  targetSlotStart?: string | null;
  lines: EvaluateLineInput[];
}

export type LineReadinessStatus =
  | "READY_FROM_STOCK"
  | "MAKE_TO_ORDER_READY"
  | "MATERIAL_CONSTRAINED"
  | "CAPACITY_CONSTRAINED"
  | "NEEDS_ENGINEERING_REVIEW";

export interface MaterialShortfallDetail {
  componentItemId: string;
  sku: string;
  name: string;
  requiredQty: number;
  availableQty: number;
  shortfallQty: number;
}

export interface EvaluatedLineAvailability {
  lineIndex: number;
  itemId: string;
  sku: string;
  name: string;
  isCustom: boolean;
  quantity: number;
  unitsPerPack: number;
  requestedBaseQty: number;
  finishedStockAvailableQty: number;
  finishedStockExpiredBlockedQty: number;
  reservableFromStockQty: number;
  productionRequiredQty: number;
  bomId: string | null;
  bomInheritedFromTemplate: boolean;
  routingId: string | null;
  routingInheritedFromTemplate: boolean;
  addonsTotalCents: number;
  selectedAddons: ResolvedSelectedAddon[];
  estimatedProductionMinutes: number;
  requiredSkills: string[];
  readinessStatus: LineReadinessStatus;
  materialReady: boolean;
  materialShortfalls: MaterialShortfallDetail[];
}

export interface QueryAvailableSlotsInput {
  locationId: string;
  workCenterId?: string;
  orderType?: OrderType;
  from?: string;
  to?: string;
  requiredUnits?: number;
  requiredProductionMinutes?: number;
  requiredSkills?: string[];
}

export type SlotAvailabilityState =
  | "OPEN"
  | "LIMITED"
  | "FULL"
  | "CUTOFF_PASSED"
  | "CAPACITY_CONSTRAINED";

export interface SlotAvailabilitySummary {
  slotStart: string;
  slotEnd: string;
  state: SlotAvailabilityState;
  policyId: string | null;
  policyCode: string;
  maxOrdersPerSlot: number;
  usedOrders: number;
  remainingOrders: number;
  maxUnitsPerSlot: number;
  usedUnits: number;
  remainingUnits: number;
  maxProductionMinutesPerSlot: number;
  usedProductionMinutes: number;
  remainingProductionMinutes: number;
  qualifiedShiftCount: number;
  availableStaffMinutes: number;
  projectedUtilizationPct: number;
}

export interface CreatePlannedOrderInput {
  orderNumber?: string;
  locationId: string;
  customerId?: string | null;
  orderType: OrderType;
  priceBookId?: string | null;
  promoCodes?: string[];
  currency?: string;
  taxCents?: number;
  notes?: string | null;
  scheduledTargetAt?: string | null;
  slotWindowStart?: string | null;
  slotWindowEnd?: string | null;
  autoPlanProduction?: boolean;
  createPrepJob?: boolean;
  autoAssignOperators?: boolean;
  priority?: ProductionPriority;
  fulfillmentType?: FulfillmentType;
  deliveryMode?: DeliveryMode | null;
  deliveryAddressLine1?: string | null;
  deliveryAddressLine2?: string | null;
  deliveryCity?: string | null;
  deliveryState?: string | null;
  deliveryPostalCode?: string | null;
  deliveryCountry?: string | null;
  deliveryInstructions?: string | null;
  pickupInstructions?: string | null;
  preparationNotes?: string | null;
  depositRequiredCents?: number;
  cashPaymentCents?: number;
  requireDepositBeforeConfirm?: boolean;
  overrideCapacity?: boolean;
  overrideReason?: string | null;
  lines: EvaluateLineInput[];
}

export interface PlanExistingOrderInput {
  slotWindowStart?: string | null;
  slotWindowEnd?: string | null;
  scheduledTargetAt?: string | null;
  priority?: ProductionPriority;
  autoAssignOperators?: boolean;
  createPrepJob?: boolean;
  reserveAvailableStock?: boolean;
  overrideCapacity?: boolean;
  overrideReason?: string | null;
}

export interface RescheduleOrderSlotInput {
  slotWindowStart: string;
  slotWindowEnd?: string | null;
  scheduledTargetAt?: string | null;
  overrideCapacity?: boolean;
  overrideReason?: string | null;
}

export interface WorkloadOverviewQuery {
  locationId?: string;
  workCenterId?: string;
  from?: string;
  to?: string;
  requiredSkills?: string[];
}

export interface StaffWorkloadSummary {
  staffId: string;
  displayName: string;
  employeeCode: string | null;
  skills: string[];
  matchesRequiredSkills: boolean;
  shiftCount: number;
  grossShiftMinutes: number;
  timeOffMinutes: number;
  netShiftMinutes: number;
  assignedWorkItemMinutes: number;
  assignedOperationMinutes: number;
  assignedJobCount: number;
  assignedJobEstimatedMinutes: number;
  totalAssignedMinutes: number;
  remainingMinutes: number;
  utilizationPct: number;
  overloaded: boolean;
}

export interface AssignBalancedLoadInput {
  orderId?: string;
  workCenterId?: string;
  locationId?: string;
  operationIds?: string[];
  staffJobIds?: string[];
  workItemIds?: string[];
  preferredStaffId?: string | null;
  requiredSkills?: string[];
  maxUtilizationPct?: number;
  overrideCapacity?: boolean;
  overrideReason?: string | null;
}

export interface UnifiedOrderTrackingResponse {
  order: {
    id: string;
    orderNumber: string;
    channel: string;
    orderType: OrderType;
    planningStatus: OrderPlanningStatus;
    status: OrderStatus;
    currency: string;
    totalCents: number;
    paidAmountCents: number;
    depositRequiredCents: number;
    scheduledTargetAt: Date | null;
    slotWindowStart: Date | null;
    slotWindowEnd: Date | null;
    location: { id: string; code: string; name: string };
    customer: { id: string; code: string; name: string } | null;
  };
  lines: Array<{
    id: string;
    sku: string;
    name: string;
    isCustom: boolean;
    customizationSpecs: unknown;
    customNotes: string | null;
    quantity: number;
    orderedBaseQty: number;
    reservedBaseQty: number;
    fulfilledBaseQty: number;
    productionRequiredBaseQty: number;
    estimatedProductionMinutes: number;
    requestedDueAt: Date | null;
    addonsTotalCents: number;
    addons: Array<{
      id: string;
      groupCode: string;
      groupName: string;
      optionCode: string;
      optionName: string;
      quantity: number;
      chargeScope: AddonChargeScope;
      unitPriceDeltaCents: number;
      totalPriceDeltaCents: number;
      productionInstructions: string | null;
    }>;
  }>;
  capacityReservations: Array<{
    id: string;
    status: CapacityReservationStatus;
    slotStart: Date;
    slotEnd: Date;
    reservedOrders: number;
    reservedUnits: number;
    reservedMinutes: number;
    overridden: boolean;
  }>;
  production: {
    totalBatches: number;
    completedBatches: number;
    qcHoldBatches: number;
    overallProgressPct: number;
    batches: Array<{
      id: string;
      batchNumber: string;
      status: ProductionBatchStatus;
      qcStatus: ProductionQcStatus;
      plannedOutputQty: number;
      actualOutputQty: number;
      scheduledStartAt: Date | null;
      scheduledEndAt: Date | null;
      completedAt: Date | null;
      qcReleasedAt: Date | null;
      progressPct: number;
      operationsCount: number;
      completedOperationsCount: number;
    }>;
  };
  fulfillment: {
    id: string;
    fulfillmentNumber: string;
    type: FulfillmentType;
    status: FulfillmentStatus;
    deliveryStage: string;
    trackingCode: string | null;
    depositRequiredCents: number;
    depositStatus: PreorderDepositStatus;
    scheduledFulfillmentAt: Date | null;
    readyAt: Date | null;
    deliveredAt: Date | null;
    completedAt: Date | null;
    staffJobs: Array<{
      id: string;
      jobNumber: string;
      title: string;
      status: StaffJobStatus;
      targetDueAt: Date | null;
      assignedStaffName: string | null;
    }>;
    notificationsCount: number;
  } | null;
}

export interface PreorderRestockAdjustmentInput {
  itemId: string;
  quantityDelta: number;
  reason?: string;
}

export interface RestockAndResumePreorderInput {
  locationId?: string;
  adjustments?: PreorderRestockAdjustmentInput[];
  autoAssignOperators?: boolean;
  autoCreateShifts?: boolean;
  maxUtilizationPct?: number;
  overrideCapacity?: boolean;
  overrideReason?: string | null;
  notes?: string | null;
}

export interface SchedulePreorderProductionInput {
  startAt?: string | null;
  autoAssignOperators?: boolean;
  autoCreateShifts?: boolean;
  createPrepJob?: boolean;
  requiredSkills?: string[];
  maxUtilizationPct?: number;
  rebalance?: boolean;
  overrideCapacity?: boolean;
  overrideReason?: string | null;
  notes?: string | null;
}

export interface CompletePreorderProductionInput {
  actualOutputQty?: number;
  waivePendingQcCheckpoints?: boolean;
  notes?: string | null;
}

export interface PreorderAssignedTaskSummary {
  workItemId: string;
  itemNumber: string;
  title: string;
  status: string;
  estimatedMinutes: number;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  productionBatchId: string | null;
  productionOperationId: string | null;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  staffShiftId: string | null;
  staffShiftNumber: string | null;
  shiftAutoCreated: boolean;
  projectedUtilizationPct: number | null;
}

export interface PreorderWorkflowOverviewResponse {
  organizationId: string;
  orderId: string;
  orderNumber: string;
  orderType: OrderType;
  planningStatus: OrderPlanningStatus;
  workflowId: string;
  stage:
    | "INITIALIZING"
    | "AWAITING_DEPOSIT"
    | "MANUAL_QUEUE"
    | "AWAITING_RESTOCK"
    | "MATERIALS_READY"
    | "IN_PRODUCTION"
    | "READY"
    | "CANCELLED";
  materialsReady: boolean;
  shortfalls: MaterialShortfallDetail[];
  batches: Array<{
    id: string;
    batchNumber: string;
    status: ProductionBatchStatus;
    qcStatus: ProductionQcStatus;
    plannedOutputQty: number;
    actualOutputQty: number;
  }>;
  workItems: Array<{
    id: string;
    itemNumber: string;
    title: string;
    status: string;
    assignedStaffId: string | null;
    assignedStaffName: string | null;
    staffShiftId: string | null;
    staffShiftNumber: string | null;
    estimatedMinutes: number;
    scheduledStartAt: Date | null;
    scheduledEndAt: Date | null;
  }>;
  assignedShifts: Array<{
    id: string;
    shiftNumber: string;
    staffId: string | null;
    staffName: string | null;
    status: string;
    startAt: Date;
    endAt: Date;
    plannedWorkMinutes: number;
  }>;
  temporalState: unknown | null;
  workflowRun: {
    workflowId: string;
    status: string;
    startedAt: Date | null;
    completedAt: Date | null;
  } | null;
}

