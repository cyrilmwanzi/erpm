import { LowStockAlertSeverity, ThresholdSource } from "@scace/db";

export interface ThresholdPolicyInput {
  defaultReorderPoint: number;
  defaultTargetStockQty: number | null;
}

export interface ThresholdItemInput {
  reorderPoint: number | null;
  targetStockQty: number | null;
}

export interface ThresholdBalanceInput {
  onHandQty: number;
  reservedQty: number;
  reorderPointOverride: number | null;
  targetStockQtyOverride: number | null;
  lowStockAlertsEnabled: boolean;
}

export interface EffectiveThresholdResult {
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
  effectiveThreshold: number;
  effectiveTargetQty: number | null;
  thresholdSource: ThresholdSource;
  alertsEnabled: boolean;
  isLowStock: boolean;
  severity: LowStockAlertSeverity | null;
  deficitQty: number;
  suggestedOrderQty: number;
}

/**
 * Resolves effective low-stock threshold using 3-tier inheritance:
 * Location override -> Item override -> Organization default.
 */
export function resolveEffectiveLowStockThreshold(
  balance: ThresholdBalanceInput | null | undefined,
  item: ThresholdItemInput,
  policy: ThresholdPolicyInput,
  supplierMinOrderQty?: number | null,
): EffectiveThresholdResult {
  const onHandQty = balance?.onHandQty ?? 0;
  const reservedQty = balance?.reservedQty ?? 0;
  const availableQty = onHandQty - reservedQty;
  const alertsEnabled = balance?.lowStockAlertsEnabled ?? true;

  let effectiveThreshold: number;
  let thresholdSource: ThresholdSource;

  if (
    balance?.reorderPointOverride !== null &&
    balance?.reorderPointOverride !== undefined
  ) {
    effectiveThreshold = Math.max(0, balance.reorderPointOverride);
    thresholdSource = ThresholdSource.LOCATION;
  } else if (item.reorderPoint !== null && item.reorderPoint !== undefined) {
    effectiveThreshold = Math.max(0, item.reorderPoint);
    thresholdSource = ThresholdSource.ITEM;
  } else {
    effectiveThreshold = Math.max(0, policy.defaultReorderPoint);
    thresholdSource = ThresholdSource.ORG_DEFAULT;
  }

  const effectiveTargetQty =
    balance?.targetStockQtyOverride ??
    item.targetStockQty ??
    policy.defaultTargetStockQty ??
    null;

  const isLowStock =
    alertsEnabled && effectiveThreshold >= 0 && availableQty <= effectiveThreshold && (effectiveThreshold > 0 || availableQty <= 0);

  let severity: LowStockAlertSeverity | null = null;
  if (isLowStock) {
    severity =
      availableQty <= 0
        ? LowStockAlertSeverity.CRITICAL
        : LowStockAlertSeverity.WARNING;
  }

  const deficitQty = Math.max(0, effectiveThreshold - availableQty);

  const rawSuggested =
    effectiveTargetQty !== null && effectiveTargetQty !== undefined
      ? Math.max(1, effectiveTargetQty - availableQty)
      : Math.max(1, effectiveThreshold * 2 - availableQty, deficitQty + 1);

  const moq = supplierMinOrderQty && supplierMinOrderQty > 1 ? supplierMinOrderQty : 1;
  const suggestedOrderQty = Math.max(moq, Math.ceil(rawSuggested));

  return {
    onHandQty,
    reservedQty,
    availableQty,
    effectiveThreshold,
    effectiveTargetQty,
    thresholdSource,
    alertsEnabled,
    isLowStock,
    severity,
    deficitQty,
    suggestedOrderQty,
  };
}
