import {
  condition,
  defineQuery,
  defineSignal,
  proxyActivities,
  setHandler,
  workflowInfo,
} from "@temporalio/workflow";
import type {
  OrderFulfillmentWorkflowInput,
  OrderWorkflowState,
  PreorderProductionWorkflowInput,
  PreorderWorkflowState,
  ProcurementLifecycleWorkflowInput,
  ProcurementWorkflowState,
  ProductionBatchWorkflowInput,
  ProductionWorkflowState,
  TemporalActivities,
} from "../temporal.types.js";

const activities = proxyActivities<TemporalActivities>({
  startToCloseTimeout: "3 minutes",
  retry: {
    initialInterval: "3s",
    backoffCoefficient: 2,
    maximumInterval: "1m",
    maximumAttempts: 5,
  },
});

export const orderPaymentConfirmedSignal = defineSignal<
  [{ paymentMethod?: string; amountCents?: number }]
>("orderPaymentConfirmed");
export const fulfillmentUpdatedSignal = defineSignal<[{ status: string }]>(
  "fulfillmentUpdated",
);
export const deliveryCompletedSignal = defineSignal("deliveryCompleted");
export const cancelOrderWorkflowSignal = defineSignal<[{ reason?: string }]>(
  "cancelOrderWorkflow",
);
export const getOrderWorkflowStateQuery = defineQuery<OrderWorkflowState>(
  "getOrderWorkflowState",
);

export async function orderFulfillmentWorkflow(
  input: OrderFulfillmentWorkflowInput,
): Promise<OrderWorkflowState> {
  const info = workflowInfo();
  const state: OrderWorkflowState = {
    organizationId: input.organizationId,
    orderId: input.orderId,
    paymentConfirmed: !(input.requiresPayment ?? false),
    fulfillmentStatus: "PENDING",
    delivered: false,
    cancelled: false,
    escalationsSent: 0,
    lastUpdatedAt: new Date(info.startTime).toISOString(),
  };

  setHandler(orderPaymentConfirmedSignal, () => {
    state.paymentConfirmed = true;
    state.lastUpdatedAt = new Date().toISOString();
  });

  setHandler(fulfillmentUpdatedSignal, (payload) => {
    state.fulfillmentStatus = payload.status;
    if (payload.status === "COMPLETED" || payload.status === "DELIVERED") {
      state.delivered = true;
    }
    state.lastUpdatedAt = new Date().toISOString();
  });

  setHandler(deliveryCompletedSignal, () => {
    state.delivered = true;
    state.fulfillmentStatus = "COMPLETED";
    state.lastUpdatedAt = new Date().toISOString();
  });

  setHandler(cancelOrderWorkflowSignal, () => {
    state.cancelled = true;
    state.lastUpdatedAt = new Date().toISOString();
  });

  setHandler(getOrderWorkflowStateQuery, () => state);

  try {
    const initial = await activities.verifyOrderFulfillmentStatusActivity({
      organizationId: input.organizationId,
      orderId: input.orderId,
    });
    if (initial.isPaid) state.paymentConfirmed = true;
    if (initial.isFulfilled) {
      state.delivered = true;
      state.fulfillmentStatus = initial.status;
    }

    if (!state.paymentConfirmed && !state.cancelled) {
      const paymentTimeoutMs =
        Math.max(1, input.paymentSlaHours ?? 24) * 60 * 60 * 1000;
      const paidInTime = await condition(
        () => state.paymentConfirmed || state.cancelled || state.delivered,
        paymentTimeoutMs,
      );
      if (!paidInTime && !state.cancelled) {
        const snapshot =
          await activities.verifyOrderFulfillmentStatusActivity({
            organizationId: input.organizationId,
            orderId: input.orderId,
          });
        if (snapshot.isPaid) {
          state.paymentConfirmed = true;
        } else {
          state.escalationsSent += 1;
          await activities.emitOrganizationNotificationActivity({
            organizationId: input.organizationId,
            eventType: "ORDER_PAYMENT_SLA_REMINDER",
            subject: `Payment pending for order ${input.orderNumber ?? input.orderId}`,
            message: `Order ${input.orderNumber ?? input.orderId} has exceeded its ${input.paymentSlaHours ?? 24}h payment window.`,
            entityType: "Order",
            entityId: input.orderId,
            targetRoles:
              input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
          });
        }
      }
    }

    if (!state.delivered && !state.cancelled) {
      const fulfillmentTimeoutMs =
        Math.max(1, input.fulfillmentSlaHours ?? 48) * 60 * 60 * 1000;
      const fulfilledInTime = await condition(
        () => state.delivered || state.cancelled,
        fulfillmentTimeoutMs,
      );
      if (!fulfilledInTime && !state.cancelled) {
        const snapshot =
          await activities.verifyOrderFulfillmentStatusActivity({
            organizationId: input.organizationId,
            orderId: input.orderId,
          });
        if (snapshot.isFulfilled) {
          state.delivered = true;
          state.fulfillmentStatus = snapshot.status;
        } else {
          state.escalationsSent += 1;
          await activities.emitOrganizationNotificationActivity({
            organizationId: input.organizationId,
            eventType: "ORDER_FULFILLMENT_SLA_BREACH",
            subject: `Fulfillment SLA attention needed for order ${input.orderNumber ?? input.orderId}`,
            message: `Order ${input.orderNumber ?? input.orderId} has not completed fulfillment within ${input.fulfillmentSlaHours ?? 48}h.`,
            entityType: "Order",
            entityId: input.orderId,
            targetRoles:
              input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
          });
        }
      }
    }

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "ORDER_FULFILLMENT",
      status: state.cancelled ? "CANCELLED" : "COMPLETED",
      result: state as unknown as Record<string, unknown>,
    });

    return state;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "ORDER_FULFILLMENT",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export const goodsReceivedSignal = defineSignal<[{ receiptId?: string }]>(
  "goodsReceived",
);
export const qcCompletedSignal = defineSignal<[{ passed: boolean }]>(
  "qcCompleted",
);
export const vendorBillPaidSignal = defineSignal("vendorBillPaid");
export const cancelProcurementWorkflowSignal = defineSignal(
  "cancelProcurementWorkflow",
);
export const getProcurementWorkflowStateQuery =
  defineQuery<ProcurementWorkflowState>("getProcurementWorkflowState");

export async function procurementLifecycleWorkflow(
  input: ProcurementLifecycleWorkflowInput,
): Promise<ProcurementWorkflowState> {
  const info = workflowInfo();
  const state: ProcurementWorkflowState = {
    organizationId: input.organizationId,
    purchaseOrderId: input.purchaseOrderId,
    goodsReceived: false,
    qcCompleted: false,
    vendorBillPaid: false,
    cancelled: false,
    overdueEscalated: false,
  };

  setHandler(goodsReceivedSignal, () => {
    state.goodsReceived = true;
  });
  setHandler(qcCompletedSignal, () => {
    state.qcCompleted = true;
  });
  setHandler(vendorBillPaidSignal, () => {
    state.vendorBillPaid = true;
  });
  setHandler(cancelProcurementWorkflowSignal, () => {
    state.cancelled = true;
  });
  setHandler(getProcurementWorkflowStateQuery, () => state);

  try {
    const deadlineMs = input.expectedAt
      ? Math.max(60_000, Date.parse(input.expectedAt) - Date.now())
      : Math.max(1, input.followUpHours ?? 72) * 60 * 60 * 1000;

    const receivedInTime = await condition(
      () => state.goodsReceived || state.cancelled,
      deadlineMs,
    );

    if (!receivedInTime && !state.cancelled) {
      const check = await activities.verifyProcurementStatusActivity({
        organizationId: input.organizationId,
        purchaseOrderId: input.purchaseOrderId,
      });
      if (check.isReceived) {
        state.goodsReceived = true;
      } else {
        state.overdueEscalated = true;
        await activities.emitOrganizationNotificationActivity({
          organizationId: input.organizationId,
          eventType: "PROCUREMENT_DELIVERY_OVERDUE",
          subject: `Purchase order ${input.poNumber ?? input.purchaseOrderId} delivery follow-up`,
          message: `Purchase order ${input.poNumber ?? input.purchaseOrderId} has passed its expected delivery window without full receipt.`,
          entityType: "PurchaseOrder",
          entityId: input.purchaseOrderId,
          targetRoles:
            input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
        });
      }
    }

    if (!state.cancelled) {
      await condition(
        () => state.vendorBillPaid || state.cancelled || state.goodsReceived,
        7 * 24 * 60 * 60 * 1000,
      );
    }

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "PROCUREMENT_LIFECYCLE",
      status: state.cancelled ? "CANCELLED" : "COMPLETED",
      result: state as unknown as Record<string, unknown>,
    });

    return state;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "PROCUREMENT_LIFECYCLE",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export const operationCompletedSignal = defineSignal<[{ operationId: string }]>(
  "operationCompleted",
);
export const qcPassedSignal = defineSignal("qcPassed");
export const batchCompletedSignal = defineSignal("batchCompleted");
export const cancelProductionWorkflowSignal = defineSignal(
  "cancelProductionWorkflow",
);
export const getProductionWorkflowStateQuery =
  defineQuery<ProductionWorkflowState>("getProductionWorkflowState");

export async function productionBatchWorkflow(
  input: ProductionBatchWorkflowInput,
): Promise<ProductionWorkflowState> {
  const info = workflowInfo();
  const state: ProductionWorkflowState = {
    organizationId: input.organizationId,
    batchId: input.batchId,
    completedOperations: [],
    qcPassed: false,
    batchCompleted: false,
    cancelled: false,
    slaEscalated: false,
  };

  setHandler(operationCompletedSignal, ({ operationId }) => {
    if (!state.completedOperations.includes(operationId)) {
      state.completedOperations.push(operationId);
    }
  });
  setHandler(qcPassedSignal, () => {
    state.qcPassed = true;
  });
  setHandler(batchCompletedSignal, () => {
    state.batchCompleted = true;
  });
  setHandler(cancelProductionWorkflowSignal, () => {
    state.cancelled = true;
  });
  setHandler(getProductionWorkflowStateQuery, () => state);

  try {
    const slaMs =
      Math.max(1, input.targetCompletionHours ?? 48) * 60 * 60 * 1000;
    const finished = await condition(
      () => state.batchCompleted || state.cancelled,
      slaMs,
    );

    if (!finished && !state.cancelled) {
      const check = await activities.verifyProductionBatchStatusActivity({
        organizationId: input.organizationId,
        batchId: input.batchId,
      });
      if (check.status === "COMPLETED") {
        state.batchCompleted = true;
      } else {
        state.slaEscalated = true;
        await activities.emitOrganizationNotificationActivity({
          organizationId: input.organizationId,
          eventType: "PRODUCTION_BATCH_SLA_ALERT",
          subject: `Production batch ${input.batchNumber ?? input.batchId} SLA alert`,
          message: `Production batch ${input.batchNumber ?? input.batchId} is still in status ${check.status} after ${input.targetCompletionHours ?? 48}h.`,
          entityType: "ProductionBatch",
          entityId: input.batchId,
          targetRoles:
            input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
        });
      }
    }

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "PRODUCTION_BATCH",
      status: state.cancelled ? "CANCELLED" : "COMPLETED",
      result: state as unknown as Record<string, unknown>,
    });

    return state;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "PRODUCTION_BATCH",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export const materialsRestockedSignal = defineSignal<
  [{ restockedItemIds?: string[]; notes?: string }]
>("materialsRestocked");
export const scheduleUpdatedSignal = defineSignal<
  [
    {
      batchIds?: string[];
      workItemIds?: string[];
      assignedShiftIds?: string[];
      assignedStaffIds?: string[];
    },
  ]
>("scheduleUpdated");
export const preorderProductionCompletedSignal = defineSignal<
  [{ batchId?: string }]
>("productionCompleted");
export const cancelPreorderWorkflowSignal = defineSignal<[{ reason?: string }]>(
  "cancelPreorderWorkflow",
);
export const getPreorderWorkflowStateQuery =
  defineQuery<PreorderWorkflowState>("getPreorderWorkflowState");

export async function preorderProductionWorkflow(
  input: PreorderProductionWorkflowInput,
): Promise<PreorderWorkflowState> {
  const info = workflowInfo();
  const state: PreorderWorkflowState = {
    organizationId: input.organizationId,
    orderId: input.orderId,
    orderNumber: input.orderNumber ?? null,
    stage: "INITIALIZING",
    materialsReady: false,
    shortfalls: [],
    batchIds: [],
    workItemIds: [],
    assignedShiftIds: [],
    assignedStaffIds: [],
    restockSignalsReceived: 0,
    productionCompleted: false,
    cancelled: false,
    lastUpdatedAt: new Date(info.startTime).toISOString(),
  };

  setHandler(materialsRestockedSignal, () => {
    state.restockSignalsReceived += 1;
    state.lastUpdatedAt = new Date().toISOString();
  });

  setHandler(scheduleUpdatedSignal, (payload) => {
    if (payload.batchIds) state.batchIds = payload.batchIds;
    if (payload.workItemIds) state.workItemIds = payload.workItemIds;
    if (payload.assignedShiftIds) state.assignedShiftIds = payload.assignedShiftIds;
    if (payload.assignedStaffIds) state.assignedStaffIds = payload.assignedStaffIds;
    if (state.stage === "MATERIALS_READY" || state.stage === "AWAITING_RESTOCK") {
      state.stage = "IN_PRODUCTION";
    }
    state.lastUpdatedAt = new Date().toISOString();
  });

  setHandler(preorderProductionCompletedSignal, () => {
    state.productionCompleted = true;
    state.lastUpdatedAt = new Date().toISOString();
  });

  setHandler(cancelPreorderWorkflowSignal, () => {
    state.cancelled = true;
    state.stage = "CANCELLED";
    state.lastUpdatedAt = new Date().toISOString();
  });

  setHandler(getPreorderWorkflowStateQuery, () => state);

  try {
    const initialEval = await activities.evaluatePreorderStockAndNotifyActivity({
      organizationId: input.organizationId,
      orderId: input.orderId,
      notifyOnPlaced: true,
      notifyOnShortfall: true,
    });

    state.orderNumber = initialEval.orderNumber ?? state.orderNumber;
    state.shortfalls = initialEval.shortfalls;

    if (!initialEval.exists || initialEval.cancelled) {
      state.cancelled = true;
      state.stage = "CANCELLED";
      await activities.recordWorkflowLifecycle({
        organizationId: input.organizationId,
        workflowId: info.workflowId,
        workflowType: "PREORDER_PRODUCTION",
        status: "CANCELLED",
        result: state as unknown as Record<string, unknown>,
      });
      return state;
    }

    if (initialEval.alreadyReady) {
      await activities.finalizePreorderReadyActivity({
        organizationId: input.organizationId,
        orderId: input.orderId,
      });
      state.materialsReady = true;
      state.productionCompleted = true;
      state.stage = "READY";
      await activities.recordWorkflowLifecycle({
        organizationId: input.organizationId,
        workflowId: info.workflowId,
        workflowType: "PREORDER_PRODUCTION",
        status: "COMPLETED",
        result: state as unknown as Record<string, unknown>,
      });
      return state;
    }

    state.materialsReady = initialEval.materialsReady;
    const restockWaitMs =
      Math.max(1, input.restockFollowUpHours ?? 24) * 60 * 60 * 1000;

    while (!state.cancelled && !state.productionCompleted) {
      while (!state.materialsReady && !state.cancelled && !state.productionCompleted) {
        state.stage = "AWAITING_RESTOCK";
        state.lastUpdatedAt = new Date().toISOString();
        const prevCount = state.restockSignalsReceived;
        const wokeBySignal = await condition(
          () =>
            state.restockSignalsReceived > prevCount ||
            state.cancelled ||
            state.productionCompleted,
          restockWaitMs,
        );

        if (state.cancelled || state.productionCompleted) {
          break;
        }

        const recheck = await activities.evaluatePreorderStockAndNotifyActivity({
          organizationId: input.organizationId,
          orderId: input.orderId,
          notifyOnPlaced: false,
          notifyOnShortfall: true,
        });
        state.shortfalls = recheck.shortfalls;
        if (!recheck.exists || recheck.cancelled) {
          state.cancelled = true;
          state.stage = "CANCELLED";
          break;
        }
        if (recheck.alreadyReady) {
          state.materialsReady = true;
          state.productionCompleted = true;
          break;
        }
        if (recheck.materialsReady) {
          state.materialsReady = true;
          state.stage = "MATERIALS_READY";
          await activities.emitOrganizationNotificationActivity({
            organizationId: input.organizationId,
            eventType: "PREORDER_MATERIALS_RESTOCKED",
            subject: `Raw materials restocked for pre-order ${state.orderNumber ?? input.orderId}`,
            message: `Required component stock is now available for pre-order ${state.orderNumber ?? input.orderId}. Proceeding to schedule production tasks and staff shifts.`,
            entityType: "Order",
            entityId: input.orderId,
            targetRoles:
              input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
          });
        } else if (!wokeBySignal) {
          await activities.emitOrganizationNotificationActivity({
            organizationId: input.organizationId,
            eventType: "PREORDER_RESTOCK_REMINDER",
            subject: `Restock reminder: pre-order ${state.orderNumber ?? input.orderId} waiting on materials`,
            message: `Pre-order ${state.orderNumber ?? input.orderId} remains paused waiting on ${recheck.shortfalls.length} short component(s).`,
            entityType: "Order",
            entityId: input.orderId,
            targetRoles:
              input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
          });
        }
      }

      if (state.cancelled || state.productionCompleted) {
        break;
      }

      const scheduled =
        await activities.preparePreorderProductionAndScheduleStaffActivity({
          organizationId: input.organizationId,
          orderId: input.orderId,
          autoAssignOperators: input.autoAssignOperators ?? true,
          maxStaffUtilizationPct: input.maxStaffUtilizationPct,
        });

      state.shortfalls = scheduled.shortfalls;
      if (!scheduled.materialsReady) {
        state.materialsReady = false;
        continue;
      }

      state.batchIds = scheduled.batchIds;
      state.workItemIds = scheduled.workItemIds;
      state.assignedShiftIds = scheduled.assignedShiftIds;
      state.assignedStaffIds = scheduled.assignedStaffIds;
      state.stage = "IN_PRODUCTION";
      state.lastUpdatedAt = new Date().toISOString();
      break;
    }

    if (!state.cancelled && !state.productionCompleted) {
      const slaMs =
        Math.max(1, input.productionSlaHours ?? 48) * 60 * 60 * 1000;
      while (!state.productionCompleted && !state.cancelled) {
        const finished = await condition(
          () => state.productionCompleted || state.cancelled,
          slaMs,
        );
        if (!finished && !state.cancelled && !state.productionCompleted) {
          const check = await activities.verifyOrderFulfillmentStatusActivity({
            organizationId: input.organizationId,
            orderId: input.orderId,
          });
          if (!check.exists || check.status === "CANCELLED") {
            state.cancelled = true;
            state.stage = "CANCELLED";
            break;
          }
          await activities.emitOrganizationNotificationActivity({
            organizationId: input.organizationId,
            eventType: "PREORDER_PRODUCTION_SLA_ALERT",
            subject: `Pre-order production follow-up: ${state.orderNumber ?? input.orderId}`,
            message: `Pre-order ${state.orderNumber ?? input.orderId} production has exceeded the ${input.productionSlaHours ?? 48}h target window.`,
            entityType: "Order",
            entityId: input.orderId,
            targetRoles:
              input.targetRoles?.length ? input.targetRoles : ["owner", "admin", "manager"],
          });
        }
      }
    }

    if (!state.cancelled) {
      await activities.finalizePreorderReadyActivity({
        organizationId: input.organizationId,
        orderId: input.orderId,
      });
      state.stage = "READY";
      state.lastUpdatedAt = new Date().toISOString();
    }

    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "PREORDER_PRODUCTION",
      status: state.cancelled ? "CANCELLED" : "COMPLETED",
      result: state as unknown as Record<string, unknown>,
    });

    return state;
  } catch (error) {
    await activities.recordWorkflowLifecycle({
      organizationId: input.organizationId,
      workflowId: info.workflowId,
      workflowType: "PREORDER_PRODUCTION",
      status: "FAILED",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
