import { BadRequestException, NotFoundException } from "@nestjs/common";
import {
  CapacityReservationStatus,
  FulfillmentStatus,
  LocationStatus,
  OrderPlanningStatus,
  OrderStatus,
  Prisma,
  ProductionBatchStatus,
  ProductionQcStatus,
  StockMovementType,
  WorkItemStatus,
} from "@scace/db";
import {
  allocateAndDeductLotsInTx,
  assertReservableStockExpiryInTx,
  computeReservableAvailableQtyInTx,
  recordAllocatedStockMovementsInTx,
} from "../locations/lot-allocation.utils.js";

export interface StockTargetRequirement {
  itemId: string;
  sku: string;
  baseQty: number;
}

export async function resolveLineStockTargets(
  tx: Prisma.TransactionClient,
  organizationId: string,
  item: {
    id: string;
    sku: string;
    trackInventory: boolean;
    isBundle: boolean;
  },
  baseQty: number,
  lineQty: number,
): Promise<StockTargetRequirement[]> {
  if (item.trackInventory) {
    return [{ itemId: item.id, sku: item.sku, baseQty }];
  }

  if (!item.isBundle) {
    return [];
  }

  const components = await tx.itemBundleComponent.findMany({
    where: { organizationId, bundleItemId: item.id, isOptional: false },
    include: {
      componentItem: {
        select: { id: true, sku: true, trackInventory: true },
      },
      componentPack: {
        select: { unitsPerPack: true },
      },
    },
  });

  const targets: StockTargetRequirement[] = [];
  for (const comp of components) {
    if (comp.componentItem.trackInventory) {
      const compBase =
        comp.quantity * lineQty * (comp.componentPack?.unitsPerPack ?? 1);
      targets.push({
        itemId: comp.componentItem.id,
        sku: comp.componentItem.sku,
        baseQty: compBase,
      });
    }
  }

  return targets;
}

export async function reserveStockBalance(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    itemId: string;
    locationId: string;
    locationCode: string;
    baseQty: number;
  },
): Promise<void> {
  if (params.baseQty <= 0) return;

  const item = await tx.item.findFirstOrThrow({
    where: { id: params.itemId, organizationId: params.organizationId },
    select: {
      sku: true,
      trackInventory: true,
      allowNegativeStock: true,
      trackExpiry: true,
    },
  });
  if (!item.trackInventory) return;

  const bal = await tx.stockBalance.findUnique({
    where: {
      organizationId_itemId_locationId: {
        organizationId: params.organizationId,
        itemId: params.itemId,
        locationId: params.locationId,
      },
    },
  });

  const onHand = bal?.onHandQty ?? 0;
  const reserved = bal?.reservedQty ?? 0;
  const available = onHand - reserved;

  if (available < params.baseQty && !item.allowNegativeStock) {
    throw new BadRequestException(
      `Insufficient available stock to reserve SKU "${item.sku}" at "${params.locationCode}" (available: ${available}, requested: ${params.baseQty}).`,
    );
  }

  await assertReservableStockExpiryInTx(tx, {
    organizationId: params.organizationId,
    itemId: params.itemId,
    sku: item.sku,
    trackExpiry: item.trackExpiry,
    allowNegativeStock: item.allowNegativeStock,
    locationId: params.locationId,
    locationCode: params.locationCode,
    stockBalanceOnHand: onHand,
    alreadyReservedQty: reserved,
    requestedBaseQty: params.baseQty,
  });

  if (bal) {
    await tx.stockBalance.update({
      where: { id: bal.id },
      data: { reservedQty: reserved + params.baseQty },
    });
  } else {
    await tx.stockBalance.create({
      data: {
        organizationId: params.organizationId,
        itemId: params.itemId,
        locationId: params.locationId,
        onHandQty: 0,
        reservedQty: params.baseQty,
      },
    });
  }
}

export async function deductStockBalance(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    itemId: string;
    locationId: string;
    locationCode: string;
    baseQty: number;
    releaseReservedQty: number;
    referenceType: string;
    referenceId: string;
    reason: string;
    actorUserId: string;
  },
): Promise<void> {
  if (params.baseQty <= 0) return;

  const item = await tx.item.findFirstOrThrow({
    where: { id: params.itemId, organizationId: params.organizationId },
    select: {
      sku: true,
      trackInventory: true,
      allowNegativeStock: true,
      trackExpiry: true,
      lotAllocationStrategy: true,
    },
  });
  if (!item.trackInventory) return;

  const bal = await tx.stockBalance.findUnique({
    where: {
      organizationId_itemId_locationId: {
        organizationId: params.organizationId,
        itemId: params.itemId,
        locationId: params.locationId,
      },
    },
  });

  const currentQty = bal?.onHandQty ?? 0;
  const nextQty = currentQty - params.baseQty;

  if (nextQty < 0 && !item.allowNegativeStock) {
    throw new BadRequestException(
      `Insufficient stock for SKU "${item.sku}" at location "${params.locationCode}" (on hand: ${currentQty}, needed: ${params.baseQty}).`,
    );
  }

  const allocation = await allocateAndDeductLotsInTx(tx, {
    organizationId: params.organizationId,
    itemId: params.itemId,
    sku: item.sku,
    trackExpiry: item.trackExpiry,
    allowNegativeStock: item.allowNegativeStock,
    lotAllocationStrategy: item.lotAllocationStrategy,
    locationId: params.locationId,
    locationCode: params.locationCode,
    currentBalanceOnHand: currentQty,
    baseQty: params.baseQty,
  });

  const nextReserved = Math.max(
    0,
    (bal?.reservedQty ?? 0) - params.releaseReservedQty,
  );

  if (bal) {
    await tx.stockBalance.update({
      where: { id: bal.id },
      data: { onHandQty: nextQty, reservedQty: nextReserved },
    });
  } else {
    await tx.stockBalance.create({
      data: {
        organizationId: params.organizationId,
        itemId: params.itemId,
        locationId: params.locationId,
        onHandQty: nextQty,
        reservedQty: 0,
      },
    });
  }

  await recordAllocatedStockMovementsInTx(tx, {
    organizationId: params.organizationId,
    itemId: params.itemId,
    locationId: params.locationId,
    type: StockMovementType.SALE,
    startingBalanceOnHand: currentQty,
    usedLots: allocation.usedLots,
    unlottedQty: allocation.unlottedQty,
    referenceType: params.referenceType,
    referenceId: params.referenceId,
    reason: params.reason,
    actorUserId: params.actorUserId,
  });
}

export async function reserveOrderStockInTransaction(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    orderId: string;
  },
): Promise<boolean> {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, organizationId: params.organizationId },
    include: {
      location: { select: { id: true, code: true, status: true } },
      lines: { include: { item: true } },
    },
  });
  if (!order) {
    throw new NotFoundException("Order was not found.");
  }
  if (order.location.status !== LocationStatus.ACTIVE) {
    throw new BadRequestException("Order location must be ACTIVE.");
  }

  let reservedAny = false;
  for (const line of order.lines) {
    const remainingToReserve = Math.max(
      0,
      line.orderedBaseQty - line.fulfilledBaseQty - line.reservedBaseQty,
    );
    if (remainingToReserve <= 0) {
      continue;
    }

    const targets = await resolveLineStockTargets(
      tx,
      params.organizationId,
      line.item,
      remainingToReserve,
      Math.max(1, line.quantity - line.fulfilledQty),
    );

    let totalReservedForLine = 0;
    for (const target of targets) {
      await reserveStockBalance(tx, {
        organizationId: params.organizationId,
        itemId: target.itemId,
        locationId: order.locationId,
        locationCode: order.location.code,
        baseQty: target.baseQty,
      });
      totalReservedForLine += target.baseQty;
    }

    if (totalReservedForLine > 0) {
      reservedAny = true;
      await tx.orderLine.update({
        where: { id: line.id },
        data: { reservedBaseQty: line.reservedBaseQty + totalReservedForLine },
      });
    }
  }

  return reservedAny;
}

export async function deductOrderStockInTransaction(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    orderId: string;
    actorUserId: string;
    reason: string;
  },
): Promise<void> {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, organizationId: params.organizationId },
    include: {
      location: { select: { id: true, code: true } },
      lines: { include: { item: true } },
    },
  });
  if (!order) {
    throw new NotFoundException("Order was not found.");
  }

  for (const line of order.lines) {
    const remainingBaseQty = Math.max(
      0,
      line.orderedBaseQty - line.fulfilledBaseQty,
    );
    const remainingLineQty = Math.max(0, line.quantity - line.fulfilledQty);
    if (remainingBaseQty <= 0 && remainingLineQty <= 0) {
      continue;
    }

    const releaseReserved = Math.min(line.reservedBaseQty, remainingBaseQty);
    const targets = await resolveLineStockTargets(
      tx,
      params.organizationId,
      line.item,
      remainingBaseQty,
      Math.max(1, remainingLineQty),
    );

    let remainingReserveToRelease = releaseReserved;
    for (const target of targets) {
      const releaseForTarget = Math.min(
        remainingReserveToRelease,
        target.baseQty,
      );
      remainingReserveToRelease -= releaseForTarget;

      await deductStockBalance(tx, {
        organizationId: params.organizationId,
        itemId: target.itemId,
        locationId: order.locationId,
        locationCode: order.location.code,
        baseQty: target.baseQty,
        releaseReservedQty: releaseForTarget,
        referenceType: "Order",
        referenceId: order.id,
        reason: params.reason,
        actorUserId: params.actorUserId,
      });
    }

    await tx.orderLine.update({
      where: { id: line.id },
      data: {
        fulfilledQty: line.quantity,
        fulfilledBaseQty: line.orderedBaseQty,
        reservedBaseQty: 0,
      },
    });
  }
}

export async function releaseOrderStockInTransaction(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    orderId: string;
  },
): Promise<void> {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, organizationId: params.organizationId },
    include: {
      lines: { include: { item: true } },
    },
  });
  if (!order) {
    return;
  }

  for (const line of order.lines) {
    if (line.reservedBaseQty <= 0) {
      continue;
    }
    const targets = await resolveLineStockTargets(
      tx,
      params.organizationId,
      line.item,
      line.reservedBaseQty,
      Math.max(1, line.quantity - line.fulfilledQty),
    );
    let toRelease = line.reservedBaseQty;
    for (const target of targets) {
      const chunk = Math.min(toRelease, target.baseQty);
      toRelease -= chunk;
      if (chunk > 0) {
        const bal = await tx.stockBalance.findUnique({
          where: {
            organizationId_itemId_locationId: {
              organizationId: params.organizationId,
              itemId: target.itemId,
              locationId: order.locationId,
            },
          },
        });
        if (bal) {
          await tx.stockBalance.update({
            where: { id: bal.id },
            data: { reservedQty: Math.max(0, bal.reservedQty - chunk) },
          });
        }
      }
    }
    await tx.orderLine.update({
      where: { id: line.id },
      data: { reservedBaseQty: 0 },
    });
  }
}

export interface PartialOrderStockAllocationLine {
  orderLineId: string;
  itemId: string;
  sku: string;
  isCustom: boolean;
  requestedBaseQty: number;
  reservedNowBaseQty: number;
  totalReservedBaseQty: number;
  shortfallBaseQty: number;
}

export async function reserveAvailableOrderStockInTransaction(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    orderId: string;
    reserveCustomLinesFromStock?: boolean;
  },
): Promise<{
  reservedAny: boolean;
  fullyReserved: boolean;
  lineAllocations: PartialOrderStockAllocationLine[];
}> {
  const order = await tx.order.findFirst({
    where: { id: params.orderId, organizationId: params.organizationId },
    include: {
      location: { select: { id: true, code: true, status: true } },
      lines: { include: { item: true } },
    },
  });
  if (!order) {
    throw new NotFoundException("Order was not found.");
  }
  if (order.location.status !== LocationStatus.ACTIVE) {
    throw new BadRequestException("Order location must be ACTIVE.");
  }

  let reservedAny = false;
  let fullyReserved = true;
  const lineAllocations: PartialOrderStockAllocationLine[] = [];

  for (const line of order.lines) {
    const remainingToReserve = Math.max(
      0,
      line.orderedBaseQty - line.fulfilledBaseQty - line.reservedBaseQty,
    );
    if (remainingToReserve <= 0) {
      lineAllocations.push({
        orderLineId: line.id,
        itemId: line.itemId,
        sku: line.sku,
        isCustom: line.isCustom,
        requestedBaseQty: 0,
        reservedNowBaseQty: 0,
        totalReservedBaseQty: line.reservedBaseQty,
        shortfallBaseQty: 0,
      });
      continue;
    }

    if (line.isCustom && !params.reserveCustomLinesFromStock) {
      fullyReserved = false;
      await tx.orderLine.update({
        where: { id: line.id },
        data: { productionRequiredBaseQty: remainingToReserve },
      });
      lineAllocations.push({
        orderLineId: line.id,
        itemId: line.itemId,
        sku: line.sku,
        isCustom: true,
        requestedBaseQty: remainingToReserve,
        reservedNowBaseQty: 0,
        totalReservedBaseQty: line.reservedBaseQty,
        shortfallBaseQty: remainingToReserve,
      });
      continue;
    }

    const targets = await resolveLineStockTargets(
      tx,
      params.organizationId,
      line.item,
      remainingToReserve,
      Math.max(1, line.quantity - line.fulfilledQty),
    );

    if (targets.length === 0) {
      lineAllocations.push({
        orderLineId: line.id,
        itemId: line.itemId,
        sku: line.sku,
        isCustom: line.isCustom,
        requestedBaseQty: remainingToReserve,
        reservedNowBaseQty: 0,
        totalReservedBaseQty: line.reservedBaseQty,
        shortfallBaseQty: 0,
      });
      continue;
    }

    // Determine the reservable fraction across targets
    let maxLineUnitsReservable = remainingToReserve;
    for (const target of targets) {
      const targetItem = await tx.item.findFirstOrThrow({
        where: { id: target.itemId, organizationId: params.organizationId },
        select: {
          trackInventory: true,
          allowNegativeStock: true,
          trackExpiry: true,
        },
      });
      const bal = await tx.stockBalance.findUnique({
        where: {
          organizationId_itemId_locationId: {
            organizationId: params.organizationId,
            itemId: target.itemId,
            locationId: order.locationId,
          },
        },
      });
      const avail = await computeReservableAvailableQtyInTx(tx, {
        organizationId: params.organizationId,
        itemId: target.itemId,
        trackInventory: targetItem.trackInventory,
        trackExpiry: targetItem.trackExpiry,
        allowNegativeStock: targetItem.allowNegativeStock,
        locationId: order.locationId,
        stockBalanceOnHand: bal?.onHandQty ?? 0,
        alreadyReservedQty: bal?.reservedQty ?? 0,
      });
      if (!avail.unlimitedByPolicy) {
        if (targets.length === 1) {
          maxLineUnitsReservable = Math.min(
            maxLineUnitsReservable,
            avail.availableQty,
          );
        } else {
          // Bundle components scale proportionally; cap if any required component is short
          const perUnit = Math.max(
            1,
            Math.ceil(target.baseQty / Math.max(1, remainingToReserve)),
          );
          const supportedLineUnits = Math.floor(avail.availableQty / perUnit);
          maxLineUnitsReservable = Math.min(
            maxLineUnitsReservable,
            supportedLineUnits,
          );
        }
      }
    }

    let reservedNowBaseQty = 0;
    if (maxLineUnitsReservable > 0) {
      const reserveTargets =
        targets.length === 1
          ? [{ ...targets[0]!, baseQty: maxLineUnitsReservable }]
          : await resolveLineStockTargets(
              tx,
              params.organizationId,
              line.item,
              maxLineUnitsReservable,
              Math.max(1, Math.floor(maxLineUnitsReservable / Math.max(1, line.unitsPerPack))),
            );

      for (const rt of reserveTargets) {
        if (rt.baseQty <= 0) continue;
        await reserveStockBalance(tx, {
          organizationId: params.organizationId,
          itemId: rt.itemId,
          locationId: order.locationId,
          locationCode: order.location.code,
          baseQty: rt.baseQty,
        });
        reservedNowBaseQty += rt.baseQty;
      }
    }

    const totalReserved = line.reservedBaseQty + reservedNowBaseQty;
    const shortfall = Math.max(0, remainingToReserve - maxLineUnitsReservable);
    if (shortfall > 0) {
      fullyReserved = false;
    }
    if (reservedNowBaseQty > 0) {
      reservedAny = true;
    }

    await tx.orderLine.update({
      where: { id: line.id },
      data: {
        ...(reservedNowBaseQty > 0 ? { reservedBaseQty: totalReserved } : {}),
        productionRequiredBaseQty: shortfall,
      },
    });

    lineAllocations.push({
      orderLineId: line.id,
      itemId: line.itemId,
      sku: line.sku,
      isCustom: line.isCustom,
      requestedBaseQty: remainingToReserve,
      reservedNowBaseQty,
      totalReservedBaseQty: totalReserved,
      shortfallBaseQty: shortfall,
    });
  }

  return { reservedAny, fullyReserved, lineAllocations };
}

export async function releaseOrderCapacityReservationsInTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    orderId: string;
    now?: Date;
  },
): Promise<number> {
  if (!tx.orderCapacityReservation) {
    return 0;
  }
  const now = params.now ?? new Date();
  const res = await tx.orderCapacityReservation.updateMany({
    where: {
      organizationId: params.organizationId,
      orderId: params.orderId,
      status: CapacityReservationStatus.ACTIVE,
    },
    data: {
      status: CapacityReservationStatus.RELEASED,
      releasedAt: now,
    },
  });
  return res.count;
}

export interface LinkedOrderCompletionSyncResult {
  synced: boolean;
  orderId?: string;
  orderNumber?: string;
  allocatedBaseQty: number;
  planningStatus?: OrderPlanningStatus;
  fulfillmentId?: string;
  fulfillmentMarkedReady?: boolean;
  shouldNotifyPreorderReady?: boolean;
}

export async function allocateProducedStockToLinkedOrderInTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    batchId: string;
    actorUserId: string;
    now?: Date;
  },
): Promise<LinkedOrderCompletionSyncResult> {
  const now = params.now ?? new Date();
  const batch = await tx.productionBatch.findFirst({
    where: { id: params.batchId, organizationId: params.organizationId },
    select: {
      id: true,
      batchNumber: true,
      locationId: true,
      outputItemId: true,
      actualOutputQty: true,
      status: true,
      qcStatus: true,
      orderId: true,
      orderLineId: true,
      orderFulfillmentId: true,
    },
  });

  if (!batch?.orderId) {
    return { synced: false, allocatedBaseQty: 0 };
  }
  if (
    batch.status !== ProductionBatchStatus.COMPLETED ||
    batch.qcStatus === ProductionQcStatus.PENDING ||
    batch.qcStatus === ProductionQcStatus.FAILED
  ) {
    return { synced: false, allocatedBaseQty: 0 };
  }

  const order = await tx.order.findFirst({
    where: { id: batch.orderId, organizationId: params.organizationId },
    include: {
      location: { select: { id: true, code: true } },
      lines: { include: { item: true } },
      fulfillment: true,
    },
  });
  if (!order || order.status === OrderStatus.CANCELLED) {
    return { synced: false, allocatedBaseQty: 0 };
  }

  let allocatedBaseQty = 0;
  let availableFromBatch = Math.max(0, batch.actualOutputQty);

  const candidateLines = batch.orderLineId
    ? order.lines.filter((l) => l.id === batch.orderLineId)
    : order.lines.filter((l) => l.itemId === batch.outputItemId);

  for (const line of candidateLines) {
    if (availableFromBatch <= 0) break;
    const needed = Math.max(
      0,
      line.orderedBaseQty - line.fulfilledBaseQty - line.reservedBaseQty,
    );
    if (needed <= 0) continue;

    const alloc = Math.min(needed, availableFromBatch);
    if (alloc <= 0) continue;

    if (line.item.trackInventory) {
      const bal = await tx.stockBalance.findUnique({
        where: {
          organizationId_itemId_locationId: {
            organizationId: params.organizationId,
            itemId: line.itemId,
            locationId: order.locationId,
          },
        },
      });
      const currentAvailable =
        (bal?.onHandQty ?? 0) - (bal?.reservedQty ?? 0);
      const actualReserve = Math.min(
        alloc,
        Math.max(0, currentAvailable),
      );
      if (actualReserve > 0 && bal) {
        await tx.stockBalance.update({
          where: { id: bal.id },
          data: { reservedQty: bal.reservedQty + actualReserve },
        });
      }
      const nextProdReq = Math.max(0, line.productionRequiredBaseQty - actualReserve);
      await tx.orderLine.update({
        where: { id: line.id },
        data: {
          reservedBaseQty: line.reservedBaseQty + actualReserve,
          productionRequiredBaseQty: nextProdReq,
        },
      });
      allocatedBaseQty += actualReserve;
      availableFromBatch -= actualReserve;
    } else {
      await tx.orderLine.update({
        where: { id: line.id },
        data: {
          reservedBaseQty: line.reservedBaseQty + alloc,
          productionRequiredBaseQty: Math.max(
            0,
            line.productionRequiredBaseQty - alloc,
          ),
        },
      });
      allocatedBaseQty += alloc;
      availableFromBatch -= alloc;
    }
  }

  // Re-evaluate overall order & fulfillment readiness
  const refreshedOrder = await tx.order.findFirstOrThrow({
    where: { id: order.id, organizationId: params.organizationId },
    include: {
      lines: true,
      fulfillment: true,
    },
  });

  const openLinkedBatches = await tx.productionBatch.count({
    where: {
      organizationId: params.organizationId,
      orderId: order.id,
      id: { not: batch.id },
      status: {
        in: [
          ProductionBatchStatus.PLANNED,
          ProductionBatchStatus.RELEASED,
          ProductionBatchStatus.IN_PROGRESS,
          ProductionBatchStatus.QC_HOLD,
        ],
      },
    },
  });

  const allLinesCovered = refreshedOrder.lines.every(
    (l) =>
      l.fulfilledBaseQty + l.reservedBaseQty >= l.orderedBaseQty &&
      l.productionRequiredBaseQty <= 0,
  );

  const nextPlanningStatus =
    allLinesCovered && openLinkedBatches === 0
      ? OrderPlanningStatus.READY
      : openLinkedBatches > 0
        ? OrderPlanningStatus.IN_PRODUCTION
        : OrderPlanningStatus.PENDING_REVIEW;

  if (refreshedOrder.planningStatus !== nextPlanningStatus) {
    await tx.order.update({
      where: { id: refreshedOrder.id },
      data: {
        planningStatus: nextPlanningStatus,
        updatedByUserId: params.actorUserId,
      },
    });
  }

  let fulfillmentMarkedReady = false;
  let shouldNotifyPreorderReady = false;
  const fulfillment = refreshedOrder.fulfillment;

  if (
    fulfillment &&
    nextPlanningStatus === OrderPlanningStatus.READY &&
    (fulfillment.status === FulfillmentStatus.PENDING ||
      fulfillment.status === FulfillmentStatus.IN_PROGRESS)
  ) {
    await tx.orderFulfillment.update({
      where: { id: fulfillment.id },
      data: {
        status: FulfillmentStatus.READY,
        stockReserved: true,
        readyAt: fulfillment.readyAt ?? now,
        updatedByUserId: params.actorUserId,
      },
    });

    if (tx.orderCapacityReservation) {
      await tx.orderCapacityReservation.updateMany({
        where: {
          organizationId: params.organizationId,
          orderId: refreshedOrder.id,
          status: CapacityReservationStatus.ACTIVE,
        },
        data: {
          status: CapacityReservationStatus.CONSUMED,
          consumedAt: now,
        },
      });
    }

    if (tx.workItem) {
      await tx.workItem.updateMany({
        where: {
          organizationId: params.organizationId,
          orderId: refreshedOrder.id,
          status: {
            in: [
              WorkItemStatus.BACKLOG,
              WorkItemStatus.TODO,
              WorkItemStatus.IN_PROGRESS,
              WorkItemStatus.BLOCKED,
              WorkItemStatus.IN_REVIEW,
            ],
          },
        },
        data: {
          status: WorkItemStatus.DONE,
          completedAt: now,
        },
      });
    }

    fulfillmentMarkedReady = true;
    shouldNotifyPreorderReady =
      fulfillment.notificationsEnabled && fulfillment.notifyOnPreorderReady;
  } else if (
    nextPlanningStatus === OrderPlanningStatus.READY &&
    tx.workItem
  ) {
    await tx.workItem.updateMany({
      where: {
        organizationId: params.organizationId,
        orderId: refreshedOrder.id,
        status: {
          in: [
            WorkItemStatus.BACKLOG,
            WorkItemStatus.TODO,
            WorkItemStatus.IN_PROGRESS,
            WorkItemStatus.BLOCKED,
            WorkItemStatus.IN_REVIEW,
          ],
        },
      },
      data: {
        status: WorkItemStatus.DONE,
        completedAt: now,
      },
    });
  }

  return {
    synced: true,
    orderId: refreshedOrder.id,
    orderNumber: refreshedOrder.orderNumber,
    allocatedBaseQty,
    planningStatus: nextPlanningStatus,
    fulfillmentId: fulfillment?.id,
    fulfillmentMarkedReady,
    shouldNotifyPreorderReady,
  };
}

export async function markOrderLinkedBatchAttentionInTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    batchId: string;
    actorUserId: string;
  },
): Promise<void> {
  const batch = await tx.productionBatch.findFirst({
    where: { id: params.batchId, organizationId: params.organizationId },
    select: { id: true, orderId: true },
  });
  if (!batch?.orderId) return;

  const order = await tx.order.findFirst({
    where: { id: batch.orderId, organizationId: params.organizationId },
    select: { id: true, status: true },
  });
  if (!order || order.status === OrderStatus.CANCELLED) return;

  await tx.order.update({
    where: { id: order.id },
    data: {
      planningStatus: OrderPlanningStatus.PENDING_REVIEW,
      updatedByUserId: params.actorUserId,
    },
  });
}
