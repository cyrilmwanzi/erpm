import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  ItemStatus,
  ItemType,
  ItemVariantKind,
  LocationStatus,
  LotAllocationStrategy,
  OrganizationContext,
  Prisma,
  StockMovementType,
  StockTransferRequestStatus,
  StockTransferStatus,
  StorageEntityType,
  TransferPriority,
  TransferVarianceReason,
} from "@scace/db";
import type { FastifyRequest } from "fastify";
import { PrismaService } from "../database/prisma.service.js";
import {
  type BulkQuantityInput,
  decomposeBaseToBulk,
  normalizeBulkQuantity,
} from "../procurement/delivery-units.utils.js";
import {
  AttachmentsService,
  STORED_OBJECT_SUMMARY_SELECT,
} from "../storage/attachments.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { KraComplianceService } from "../kra/kra-compliance.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import {
  allocateAndDeductLotsInTx,
  assertReservableStockExpiryInTx,
  recordAllocatedStockMovementsInTx,
} from "./lot-allocation.utils.js";
import {
  type PackingListLotEntry,
  type TransferPackingListManifest,
  renderPackingListCsv,
  renderPackingListPdf,
  sanitizeTransferFilenamePart,
} from "./packing-list.utils.js";

export interface ListBalancesQuery {
  locationId?: string;
  itemId?: string;
  lowStockOnly?: boolean;
  limit: number;
  cursor?: string;
}

export interface ListMovementsQuery {
  locationId?: string;
  itemId?: string;
  type?: StockMovementType;
  limit: number;
  cursor?: string;
}

export interface ListLotsQuery {
  locationId?: string;
  itemId?: string;
  supplierId?: string;
  supplierItemId?: string;
  supplierBatchNumber?: string;
  itemType?: ItemType;
  lotNumber?: string;
  expiringBefore?: string;
  includeZero?: boolean;
  limit: number;
  cursor?: string;
}

export interface SuggestLotsInput extends BulkQuantityInput {
  itemId: string;
  locationId: string;
  strategy?: "FEFO" | "FIFO";
  packId?: string | null;
  includeExpired?: boolean;
}

export interface AdjustStockInput {
  itemId: string;
  locationId: string;
  quantityDelta: number;
  reason: string;
}

export interface CreateTransferRequestInput {
  requestNumber?: string;
  fromLocationId: string;
  toLocationId: string;
  departmentId?: string | null;
  priority?: TransferPriority;
  neededByAt?: string | null;
  reason?: string | null;
  notes?: string | null;
  submitImmediately?: boolean;
  lines: Array<{
    itemId: string;
    requestedQty: number;
    notes?: string | null;
  }>;
}

export interface UpdateTransferRequestInput {
  priority?: TransferPriority;
  departmentId?: string | null;
  neededByAt?: string | null;
  reason?: string | null;
  notes?: string | null;
  lines?: Array<{
    itemId: string;
    requestedQty: number;
    notes?: string | null;
  }>;
}

export interface ListTransferRequestsQuery {
  status?: StockTransferRequestStatus;
  priority?: TransferPriority;
  fromLocationId?: string;
  toLocationId?: string;
  departmentId?: string;
  limit: number;
  cursor?: string;
}

export interface ApproveTransferRequestInput {
  decisionNote?: string | null;
  transferNumber?: string;
  transferNotes?: string | null;
  lineApprovals?: Array<{
    itemId: string;
    approvedQty: number;
    notes?: string | null;
  }>;
}

export interface CreateTransferInput {
  transferNumber?: string;
  fromLocationId: string;
  toLocationId: string;
  priority?: TransferPriority;
  notes?: string;
  packingNotes?: string;
  reserveStock?: boolean;
  lines: Array<{ itemId: string; quantity: number }>;
}

export interface ListTransfersQuery {
  status?: StockTransferStatus;
  priority?: TransferPriority;
  fromLocationId?: string;
  toLocationId?: string;
  transferRequestId?: string;
  limit: number;
  cursor?: string;
}

export interface DispatchTransferInput {
  lines?: Array<{
    itemId: string;
    dispatchQty: number;
    lotAllocations?: Array<{ stockLotId: string; quantity: number }>;
  }>;
  closeRemainingReservation?: boolean;
  carrierName?: string | null;
  vehicleNumber?: string | null;
  trackingNumber?: string | null;
  sealNumber?: string | null;
  packageCount?: number | null;
  totalWeightKg?: number | null;
  packingNotes?: string | null;
  notes?: string | null;
}

export interface ReceiveTransferInput {
  lines?: Array<{
    itemId: string;
    receivedGoodQty: number;
    damagedQty?: number;
    varianceReason?: TransferVarianceReason;
    varianceNotes?: string | null;
  }>;
  closeWithVariance?: boolean;
  notes?: string | null;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

@Injectable()
export class InventoryService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(AttachmentsService)
    private readonly attachmentsService: AttachmentsService,
    @Optional()
    @Inject(TemporalService)
    private readonly temporalService?: TemporalService,
    @Optional()
    @Inject(KraComplianceService)
    private readonly kraCompliance?: KraComplianceService,
  ) {}

  async listBalances(tenant: AuthenticatedOrganization, query: ListBalancesQuery) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);

    const records = await this.prismaService.scoped.stockBalance.findMany({
      where: {
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.itemId ? { itemId: query.itemId } : {}),
      },
      include: {
        item: {
          select: {
            id: true,
            sku: true,
            name: true,
            type: true,
            status: true,
            unitOfMeasure: true,
            reorderPoint: true,
            trackInventory: true,
            allowNegativeStock: true,
          },
        },
        location: {
          select: {
            id: true,
            code: true,
            name: true,
            type: true,
            status: true,
          },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    });

    const filtered = query.lowStockOnly
      ? records.filter(
          (row) =>
            row.item.reorderPoint !== null &&
            row.onHandQty <= row.item.reorderPoint,
        )
      : records;

    const hasMore = filtered.length > take;
    const sliced = hasMore ? filtered.slice(0, take) : filtered;
    const nextCursor = hasMore ? (sliced[sliced.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items: sliced.map((row) => ({
        ...row,
        availableQty: row.onHandQty - row.reservedQty,
      })),
      nextCursor,
    };
  }

  async listMovements(tenant: AuthenticatedOrganization, query: ListMovementsQuery) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);

    const records = await this.prismaService.scoped.stockMovement.findMany({
      where: {
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.itemId ? { itemId: query.itemId } : {}),
        ...(query.type ? { type: query.type } : {}),
      },
      include: {
        item: { select: { id: true, sku: true, name: true, unitOfMeasure: true } },
        location: { select: { id: true, code: true, name: true, type: true } },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = records.length > take;
    const items = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor,
    };
  }

  async listLots(tenant: AuthenticatedOrganization, query: ListLotsQuery) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const lotNumber = query.lotNumber?.trim();
    const supplierBatchNumber = query.supplierBatchNumber?.trim();

    const records = await this.prismaService.scoped.stockLot.findMany({
      where: {
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.itemId ? { itemId: query.itemId } : {}),
        ...(query.supplierId ? { supplierId: query.supplierId } : {}),
        ...(query.supplierItemId
          ? { supplierItemId: query.supplierItemId }
          : {}),
        ...(query.itemType ? { item: { type: query.itemType } } : {}),
        ...(lotNumber
          ? { lotNumber: { contains: lotNumber, mode: "insensitive" } }
          : {}),
        ...(supplierBatchNumber
          ? {
              supplierBatchNumber: {
                contains: supplierBatchNumber,
                mode: "insensitive",
              },
            }
          : {}),
        ...(query.expiringBefore
          ? { expiresAt: { lte: new Date(query.expiringBefore) } }
          : {}),
        ...(!query.includeZero
          ? { OR: [{ onHandQty: { gt: 0 } }, { quarantinedQty: { gt: 0 } }] }
          : {}),
      },
      include: {
        item: {
          select: {
            id: true,
            sku: true,
            name: true,
            type: true,
            unitOfMeasure: true,
          },
        },
        location: { select: { id: true, code: true, name: true, type: true } },
        supplier: { select: { id: true, code: true, name: true } },
        supplierItem: {
          select: { id: true, supplierSku: true, unitCostCents: true },
        },
        documentAttachments: {
          include: {
            storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
          },
          orderBy: { createdAt: "desc" },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ expiresAt: "asc" }, { createdAt: "desc" }],
    });

    const hasMore = records.length > take;
    const sliced = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (sliced[sliced.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items: sliced.map((lot) => ({
        ...lot,
        documentAttachments: lot.documentAttachments.map((att) =>
          this.attachmentsService.serializeAttachment(att),
        ),
      })),
      nextCursor,
    };
  }

  async suggestLots(tenant: AuthenticatedOrganization, input: SuggestLotsInput) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const strategy = input.strategy ?? "FEFO";
    const includeExpired = input.includeExpired ?? false;

    const [item, location] = await Promise.all([
      this.prismaService.raw.item.findFirst({
        where: { id: input.itemId, organizationId },
      }),
      this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
      }),
    ]);

    if (!item) {
      throw new NotFoundException("Catalog item was not found.");
    }
    if (!location) {
      throw new NotFoundException("Location was not found.");
    }

    let unitsPerPack = 1;
    let packLabel: string | null = null;
    if (input.packId) {
      const pack = await this.prismaService.raw.itemPack.findFirst({
        where: {
          id: input.packId,
          organizationId,
          itemId: item.id,
          isActive: true,
        },
      });
      if (!pack) {
        throw new BadRequestException(
          `Pack "${input.packId}" was not found or is inactive for SKU "${item.sku}".`,
        );
      }
      unitsPerPack = pack.unitsPerPack;
      packLabel = pack.unitOfMeasure ?? pack.name;
    }

    const normalized = normalizeBulkQuantity(input, {
      unitsPerPack,
      packLabel,
      baseLabel: item.unitOfMeasure,
      allowZero: false,
      fieldLabel: `lot suggestion for SKU "${item.sku}"`,
    });

    const now = new Date();
    const candidateLots = await this.prismaService.raw.stockLot.findMany({
      where: {
        organizationId,
        itemId: item.id,
        locationId: location.id,
        onHandQty: { gt: 0 },
        ...(!includeExpired
          ? { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }
          : {}),
      },
      include: {
        supplier: { select: { id: true, code: true, name: true } },
        supplierItem: { select: { id: true, supplierSku: true } },
      },
    });

    const sortedLots = [...candidateLots].sort((a, b) => {
      if (strategy === LotAllocationStrategy.FEFO) {
        const aExp = a.expiresAt ? a.expiresAt.getTime() : Number.POSITIVE_INFINITY;
        const bExp = b.expiresAt ? b.expiresAt.getTime() : Number.POSITIVE_INFINITY;
        if (aExp !== bExp) {
          return aExp - bExp;
        }
      }
      const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return a.id.localeCompare(b.id);
    });

    let remaining = normalized.totalBaseQty;
    const allocations: Array<{
      stockLotId: string;
      lotNumber: string;
      batchCode: string | null;
      supplierBatchNumber: string | null;
      supplier: { id: string; code: string; name: string } | null;
      supplierItem: { id: string; supplierSku: string | null } | null;
      supplierSku: string | null;
      manufacturedAt: Date | null;
      expiresAt: Date | null;
      availableQty: number;
      suggestedQty: number;
      suggestedBreakdown: ReturnType<typeof decomposeBaseToBulk>;
    }> = [];

    for (const lot of sortedLots) {
      if (remaining <= 0) {
        break;
      }
      const takeQty = Math.min(lot.onHandQty, remaining);
      if (takeQty <= 0) {
        continue;
      }
      allocations.push({
        stockLotId: lot.id,
        lotNumber: lot.lotNumber,
        batchCode: lot.batchCode,
        supplierBatchNumber: lot.supplierBatchNumber,
        supplier: lot.supplier,
        supplierItem: lot.supplierItem,
        supplierSku: lot.supplierSku,
        manufacturedAt: lot.manufacturedAt,
        expiresAt: lot.expiresAt,
        availableQty: lot.onHandQty,
        suggestedQty: takeQty,
        suggestedBreakdown: decomposeBaseToBulk(
          takeQty,
          unitsPerPack,
          packLabel,
          item.unitOfMeasure,
        ),
      });
      remaining -= takeQty;
    }

    const totalAllocatedQty = normalized.totalBaseQty - remaining;

    return {
      organizationId,
      itemId: item.id,
      sku: item.sku,
      itemName: item.name,
      itemType: item.type,
      locationId: location.id,
      locationCode: location.code,
      strategy,
      includeExpired,
      requestedBaseQty: normalized.totalBaseQty,
      requestedSummary: normalized.formattedSummary,
      totalAllocatedQty,
      shortfallQty: remaining,
      fullySatisfied: remaining === 0,
      allocations,
    };
  }

  async getLotTraceability(tenant: AuthenticatedOrganization, lotId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const lot = await this.prismaService.scoped.stockLot.findFirst({
      where: { id: lotId, organizationId },
      include: {
        item: {
          select: {
            id: true,
            sku: true,
            name: true,
            type: true,
            unitOfMeasure: true,
          },
        },
        location: { select: { id: true, code: true, name: true, type: true } },
        supplier: { select: { id: true, code: true, name: true } },
        supplierItem: {
          select: { id: true, supplierSku: true, unitCostCents: true },
        },
        documentAttachments: {
          include: {
            storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
          },
          orderBy: { createdAt: "desc" },
        },
        goodsReceiptLine: {
          include: {
            goodsReceipt: {
              select: {
                id: true,
                receiptNumber: true,
                status: true,
                deliveredAt: true,
                acceptedAt: true,
                packingSlipNumber: true,
                purchaseOrder: {
                  select: {
                    id: true,
                    poNumber: true,
                    status: true,
                    supplierId: true,
                  },
                },
                documentAttachments: {
                  include: {
                    storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
                  },
                  orderBy: { createdAt: "desc" },
                },
              },
            },
            documentAttachments: {
              include: {
                storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
              },
              orderBy: { createdAt: "desc" },
            },
          },
        },
        quarantineHolds: {
          orderBy: { createdAt: "desc" },
        },
        productionConsumptions: {
          include: {
            pack: {
              select: {
                id: true,
                code: true,
                name: true,
                unitOfMeasure: true,
                unitsPerPack: true,
              },
            },
            productionBatch: {
              select: {
                id: true,
                batchNumber: true,
                name: true,
                status: true,
                plannedOutputQty: true,
                actualOutputQty: true,
                startedAt: true,
                completedAt: true,
                outputItem: {
                  select: { id: true, sku: true, name: true, unitOfMeasure: true },
                },
                outputLot: {
                  select: {
                    id: true,
                    lotNumber: true,
                    batchCode: true,
                    expiresAt: true,
                  },
                },
              },
            },
          },
          orderBy: { consumedAt: "desc" },
        },
        producedFromBatches: {
          select: {
            id: true,
            batchNumber: true,
            name: true,
            status: true,
            actualOutputQty: true,
            completedAt: true,
            location: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });

    if (!lot) {
      throw new NotFoundException("Stock lot was not found.");
    }

    return {
      ...lot,
      documentAttachments: lot.documentAttachments.map((a) =>
        this.attachmentsService.serializeAttachment(a),
      ),
      goodsReceiptLine: lot.goodsReceiptLine
        ? {
            ...lot.goodsReceiptLine,
            documentAttachments: lot.goodsReceiptLine.documentAttachments.map(
              (a) => this.attachmentsService.serializeAttachment(a),
            ),
            goodsReceipt: {
              ...lot.goodsReceiptLine.goodsReceipt,
              documentAttachments:
                lot.goodsReceiptLine.goodsReceipt.documentAttachments.map((a) =>
                  this.attachmentsService.serializeAttachment(a),
                ),
            },
          }
        : null,
    };
  }

  async listLotFiles(tenant: AuthenticatedOrganization, lotId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const lot = await this.prismaService.scoped.stockLot.findFirst({
      where: { id: lotId, organizationId },
      select: { id: true, lotNumber: true },
    });
    if (!lot) {
      throw new NotFoundException("Stock lot was not found.");
    }

    const items = await this.attachmentsService.listForTarget(tenant, {
      stockLotId: lotId,
    });
    return {
      organizationId,
      stockLotId: lot.id,
      lotNumber: lot.lotNumber,
      items,
    };
  }

  async addLotFile(
    tenant: AuthenticatedOrganization,
    lotId: string,
    req: FastifyRequest,
    body: unknown,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const lot = await this.prismaService.scoped.stockLot.findFirst({
      where: { id: lotId, organizationId },
      select: { id: true },
    });
    if (!lot) {
      throw new NotFoundException("Stock lot was not found.");
    }

    return this.attachmentsService.handleUploadOrLinkRequest(tenant, req, body, {
      entityType: StorageEntityType.STOCK_LOT,
      entityId: lotId,
      target: { stockLotId: lotId },
    });
  }

  async removeLotFile(
    tenant: AuthenticatedOrganization,
    lotId: string,
    attachmentId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const lot = await this.prismaService.scoped.stockLot.findFirst({
      where: { id: lotId, organizationId },
      select: { id: true },
    });
    if (!lot) {
      throw new NotFoundException("Stock lot was not found.");
    }

    return this.attachmentsService.removeAttachment(
      tenant,
      attachmentId,
      { stockLotId: lotId },
      ipAddress,
    );
  }

  async adjustStock(
    tenant: AuthenticatedOrganization,
    input: AdjustStockInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.quantityDelta === 0) {
      throw new BadRequestException("quantityDelta must be a non-zero integer.");
    }

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const [item, location] = await Promise.all([
        tx.item.findFirst({
          where: { id: input.itemId, organizationId },
        }),
        tx.location.findFirst({
          where: { id: input.locationId, organizationId },
        }),
      ]);

      if (!item) {
        throw new NotFoundException("Catalog item was not found.");
      }
      if (item.status === ItemStatus.ARCHIVED) {
        throw new BadRequestException(
          "Cannot adjust stock for an archived catalog item.",
        );
      }
      if (item.variantKind === ItemVariantKind.TEMPLATE) {
        throw new BadRequestException(
          `Item "${item.sku}" is a product template. Adjust stock on concrete variant SKUs instead.`,
        );
      }
      if (!item.trackInventory) {
        throw new BadRequestException(
          `Item "${item.sku}" has trackInventory disabled and cannot hold stock.`,
        );
      }
      if (!location) {
        throw new NotFoundException("Location was not found.");
      }
      if (location.status !== LocationStatus.ACTIVE) {
        throw new BadRequestException(
          "Stock adjustments are only allowed on ACTIVE locations.",
        );
      }

      const existingBalance = await tx.stockBalance.findUnique({
        where: {
          organizationId_itemId_locationId: {
            organizationId,
            itemId: item.id,
            locationId: location.id,
          },
        },
      });

      const currentQty = existingBalance?.onHandQty ?? 0;
      const nextQty = currentQty + input.quantityDelta;

      if (nextQty < 0 && !item.allowNegativeStock) {
        throw new BadRequestException(
          `Insufficient stock for SKU "${item.sku}" at location "${location.code}" (on hand: ${currentQty}, delta: ${input.quantityDelta}).`,
        );
      }

      const balance = existingBalance
        ? await tx.stockBalance.update({
            where: { id: existingBalance.id },
            data: { onHandQty: nextQty },
          })
        : await tx.stockBalance.create({
            data: {
              organizationId,
              itemId: item.id,
              locationId: location.id,
              onHandQty: nextQty,
              reservedQty: 0,
            },
          });

      const movement = await tx.stockMovement.create({
        data: {
          organizationId,
          itemId: item.id,
          locationId: location.id,
          type: StockMovementType.ADJUSTMENT,
          quantityDelta: input.quantityDelta,
          balanceAfter: balance.onHandQty,
          referenceType: "ManualAdjustment",
          reason: input.reason,
          actorUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "inventory.adjusted",
          resourceType: "StockBalance",
          resourceId: balance.id,
          metadata: {
            itemId: item.id,
            sku: item.sku,
            locationId: location.id,
            locationCode: location.code,
            quantityDelta: input.quantityDelta,
            previousQty: currentQty,
            balanceAfter: balance.onHandQty,
            reason: input.reason,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        balance: {
          ...balance,
          availableQty: balance.onHandQty - balance.reservedQty,
        },
        movement,
      };
    });

    if (input.quantityDelta > 0) {
      void this.temporalService
        ?.notifyInventoryRestocked({
          organizationId,
          itemIds: [input.itemId],
          locationId: input.locationId,
          actorUserId: tenant.userId,
          restockSource: "INVENTORY_ADJUSTMENT",
          notes: input.reason,
        })
        .catch(() => undefined);
    }

    void this.kraCompliance?.recordStockMovementCompliance(organizationId, {
      movementId: result.movement.id,
      movementType: "ADJUSTMENT",
      locationId: input.locationId,
      itemId: input.itemId,
      quantityDelta: input.quantityDelta,
      resultingOnHandQty: result.balance.onHandQty,
      referenceNumber: result.movement.id,
      remark: input.reason,
      actorUserId: tenant.userId,
    });

    return result;
  }

  private auditActorUserId(tenant: AuthenticatedOrganization): string | null {
    if (
      tenant.isServicePrincipal ||
      !tenant.userId ||
      tenant.userId.startsWith("service:") ||
      tenant.userId.startsWith("device:")
    ) {
      return null;
    }
    return tenant.userId;
  }

  private async validateLocationsAndItemsInTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    fromLocationId: string,
    toLocationId: string,
    itemIds: string[],
  ) {
    if (fromLocationId === toLocationId) {
      throw new BadRequestException(
        "Source and destination locations must be different.",
      );
    }

    const [fromLoc, toLoc, items] = await Promise.all([
      tx.location.findFirst({
        where: { id: fromLocationId, organizationId },
      }),
      tx.location.findFirst({
        where: { id: toLocationId, organizationId },
      }),
      tx.item.findMany({
        where: {
          organizationId,
          id: { in: itemIds },
        },
      }),
    ]);

    if (!fromLoc || fromLoc.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException(
        "Source location must exist and be ACTIVE.",
      );
    }
    if (!toLoc || toLoc.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException(
        "Destination location must exist and be ACTIVE.",
      );
    }

    const itemMap = new Map(items.map((it) => [it.id, it]));
    for (const itemId of itemIds) {
      const item = itemMap.get(itemId);
      if (!item) {
        throw new NotFoundException(`Catalog item "${itemId}" not found.`);
      }
      if (item.status === ItemStatus.ARCHIVED) {
        throw new BadRequestException(
          `Archived item "${item.sku}" cannot be transferred.`,
        );
      }
      if (item.variantKind === ItemVariantKind.TEMPLATE) {
        throw new BadRequestException(
          `Item "${item.sku}" is a product template. Transfer concrete variant SKUs instead.`,
        );
      }
      if (!item.trackInventory) {
        throw new BadRequestException(
          `Item "${item.sku}" has trackInventory disabled and cannot be transferred.`,
        );
      }
    }

    return { fromLoc, toLoc, itemMap };
  }

  private async reserveSourceStockInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      fromLocationId: string;
      fromLocationCode: string;
      item: {
        id: string;
        sku: string;
        trackInventory: boolean;
        trackExpiry: boolean;
        allowNegativeStock: boolean;
      };
      qtyToReserve: number;
    },
  ): Promise<void> {
    if (params.qtyToReserve <= 0) {
      return;
    }

    const bal = await tx.stockBalance.findUnique({
      where: {
        organizationId_itemId_locationId: {
          organizationId: params.organizationId,
          itemId: params.item.id,
          locationId: params.fromLocationId,
        },
      },
    });

    const onHand = bal?.onHandQty ?? 0;
    const alreadyReserved = bal?.reservedQty ?? 0;
    const available = onHand - alreadyReserved;

    if (available < params.qtyToReserve && !params.item.allowNegativeStock) {
      throw new BadRequestException(
        `Insufficient available stock to reserve SKU "${params.item.sku}" at "${params.fromLocationCode}" (available: ${Math.max(0, available)}, requested: ${params.qtyToReserve}).`,
      );
    }

    if (!params.item.allowNegativeStock) {
      await assertReservableStockExpiryInTx(tx, {
        organizationId: params.organizationId,
        itemId: params.item.id,
        sku: params.item.sku,
        trackExpiry: params.item.trackExpiry,
        allowNegativeStock: params.item.allowNegativeStock,
        locationId: params.fromLocationId,
        locationCode: params.fromLocationCode,
        stockBalanceOnHand: onHand,
        alreadyReservedQty: alreadyReserved,
        requestedBaseQty: params.qtyToReserve,
      });
    }

    await tx.stockBalance.upsert({
      where: {
        organizationId_itemId_locationId: {
          organizationId: params.organizationId,
          itemId: params.item.id,
          locationId: params.fromLocationId,
        },
      },
      create: {
        organizationId: params.organizationId,
        itemId: params.item.id,
        locationId: params.fromLocationId,
        onHandQty: 0,
        reservedQty: params.qtyToReserve,
      },
      update: {
        reservedQty: { increment: params.qtyToReserve },
      },
    });
  }

  private async releaseSourceReservationInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      itemId: string;
      locationId: string;
      qtyToRelease: number;
    },
  ): Promise<number> {
    if (params.qtyToRelease <= 0) {
      return 0;
    }
    const bal = await tx.stockBalance.findUnique({
      where: {
        organizationId_itemId_locationId: {
          organizationId: params.organizationId,
          itemId: params.itemId,
          locationId: params.locationId,
        },
      },
    });
    if (!bal || bal.reservedQty <= 0) {
      return 0;
    }
    const actualRelease = Math.min(bal.reservedQty, params.qtyToRelease);
    await tx.stockBalance.update({
      where: { id: bal.id },
      data: {
        reservedQty: bal.reservedQty - actualRelease,
      },
    });
    return actualRelease;
  }

  private async getRemainingInTransitLotsForLineTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      transferId: string;
      fromLocationId: string;
      toLocationId: string;
      itemId: string;
    },
  ) {
    const [outboundMovements, inboundMovements] = await Promise.all([
      tx.stockMovement.findMany({
        where: {
          organizationId: params.organizationId,
          itemId: params.itemId,
          locationId: params.fromLocationId,
          type: StockMovementType.TRANSFER_OUT,
          referenceType: "StockTransfer",
          referenceId: params.transferId,
          stockLotId: { not: null },
        },
        include: { stockLot: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      tx.stockMovement.findMany({
        where: {
          organizationId: params.organizationId,
          itemId: params.itemId,
          locationId: params.toLocationId,
          type: StockMovementType.TRANSFER_IN,
          referenceType: "StockTransfer",
          referenceId: params.transferId,
          stockLotId: { not: null },
        },
        include: { stockLot: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    ]);

    const alreadyReceivedByLotNumber = new Map<string, number>();
    for (const inMov of inboundMovements) {
      const lotNumber = inMov.stockLot?.lotNumber;
      if (!lotNumber || inMov.quantityDelta <= 0) continue;
      alreadyReceivedByLotNumber.set(
        lotNumber,
        (alreadyReceivedByLotNumber.get(lotNumber) ?? 0) + inMov.quantityDelta,
      );
    }

    const remainingSlices: Array<{
      srcLot: NonNullable<(typeof outboundMovements)[number]["stockLot"]>;
      remainingQty: number;
    }> = [];

    for (const outMov of outboundMovements) {
      const srcLot = outMov.stockLot;
      const moveQty = Math.abs(outMov.quantityDelta);
      if (!srcLot || moveQty <= 0) continue;

      const alreadyRecv = alreadyReceivedByLotNumber.get(srcLot.lotNumber) ?? 0;
      const consumedHere = Math.min(moveQty, alreadyRecv);
      if (consumedHere > 0) {
        alreadyReceivedByLotNumber.set(srcLot.lotNumber, alreadyRecv - consumedHere);
      }
      const rem = moveQty - consumedHere;
      if (rem > 0) {
        remainingSlices.push({ srcLot, remainingQty: rem });
      }
    }

    return remainingSlices;
  }

  private transferInclude() {
    return {
      transferRequest: {
        select: {
          id: true,
          requestNumber: true,
          status: true,
          priority: true,
          neededByAt: true,
        },
      },
      fromLocation: { select: { id: true, code: true, name: true, type: true } },
      toLocation: { select: { id: true, code: true, name: true, type: true } },
      lines: {
        include: {
          item: { select: { id: true, sku: true, name: true, unitOfMeasure: true } },
        },
        orderBy: { createdAt: "asc" as const },
      },
    };
  }

  private transferRequestInclude() {
    return {
      fromLocation: { select: { id: true, code: true, name: true, type: true } },
      toLocation: { select: { id: true, code: true, name: true, type: true } },
      department: { select: { id: true, code: true, name: true } },
      lines: {
        include: {
          item: {
            select: {
              id: true,
              sku: true,
              name: true,
              unitOfMeasure: true,
              trackInventory: true,
              allowNegativeStock: true,
            },
          },
        },
        orderBy: { createdAt: "asc" as const },
      },
      transfers: {
        select: {
          id: true,
          transferNumber: true,
          status: true,
          isStockReserved: true,
          dispatchedAt: true,
          receivedAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" as const },
      },
    };
  }

  async createTransferRequest(
    tenant: AuthenticatedOrganization,
    input: CreateTransferRequestInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const dedupedLines = new Map<string, { requestedQty: number; notes: string | null }>();
    for (const line of input.lines) {
      const prev = dedupedLines.get(line.itemId);
      dedupedLines.set(line.itemId, {
        requestedQty: (prev?.requestedQty ?? 0) + line.requestedQty,
        notes: line.notes ?? prev?.notes ?? null,
      });
    }

    const requestNumber =
      input.requestNumber?.trim().toUpperCase() ||
      `TRQ-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const actorUserId = this.auditActorUserId(tenant);
    const now = new Date();
    const initialStatus = input.submitImmediately
      ? StockTransferRequestStatus.SUBMITTED
      : StockTransferRequestStatus.DRAFT;

    try {
      return await this.prismaService.raw.$transaction(async (tx) => {
        const { fromLoc, toLoc } = await this.validateLocationsAndItemsInTx(
          tx,
          organizationId,
          input.fromLocationId,
          input.toLocationId,
          Array.from(dedupedLines.keys()),
        );

        if (input.departmentId) {
          const dept = await tx.department.findFirst({
            where: { id: input.departmentId, organizationId },
            select: { id: true },
          });
          if (!dept) {
            throw new NotFoundException(
              `Department "${input.departmentId}" was not found.`,
            );
          }
        }

        const request = await tx.stockTransferRequest.create({
          data: {
            organizationId,
            requestNumber,
            fromLocationId: fromLoc.id,
            toLocationId: toLoc.id,
            departmentId: input.departmentId ?? null,
            status: initialStatus,
            priority: input.priority ?? TransferPriority.NORMAL,
            neededByAt: input.neededByAt ? new Date(input.neededByAt) : null,
            reason: input.reason ?? null,
            notes: input.notes ?? null,
            requestedByUserId: actorUserId,
            ...(input.submitImmediately
              ? { submittedByUserId: actorUserId, submittedAt: now }
              : {}),
            lines: {
              create: Array.from(dedupedLines.entries()).map(([itemId, val]) => ({
                organizationId,
                itemId,
                requestedQty: val.requestedQty,
                notes: val.notes,
              })),
            },
          },
          include: this.transferRequestInclude(),
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: input.submitImmediately
              ? "inventory.transfer_request.submitted"
              : "inventory.transfer_request.created",
            resourceType: "StockTransferRequest",
            resourceId: request.id,
            metadata: {
              requestNumber: request.requestNumber,
              fromLocationCode: fromLoc.code,
              toLocationCode: toLoc.code,
              priority: request.priority,
              lineCount: request.lines.length,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return request;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Transfer request number "${requestNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async listTransferRequests(
    tenant: AuthenticatedOrganization,
    query: ListTransferRequestsQuery,
  ) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);

    const records = await this.prismaService.scoped.stockTransferRequest.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.fromLocationId ? { fromLocationId: query.fromLocationId } : {}),
        ...(query.toLocationId ? { toLocationId: query.toLocationId } : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      },
      include: this.transferRequestInclude(),
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = records.length > take;
    const items = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor,
    };
  }

  async getTransferRequest(
    tenant: AuthenticatedOrganization,
    requestId: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const request = await this.prismaService.scoped.stockTransferRequest.findUnique({
      where: { id: requestId },
      include: this.transferRequestInclude(),
    });

    if (!request) {
      throw new NotFoundException("Stock transfer request was not found.");
    }

    const balances = await this.prismaService.scoped.stockBalance.findMany({
      where: {
        organizationId,
        locationId: request.fromLocationId,
        itemId: { in: request.lines.map((l) => l.itemId) },
      },
    });
    const balanceMap = new Map(balances.map((b) => [b.itemId, b]));

    return {
      ...request,
      lines: request.lines.map((line) => {
        const bal = balanceMap.get(line.itemId);
        const onHandQty = bal?.onHandQty ?? 0;
        const reservedQty = bal?.reservedQty ?? 0;
        return {
          ...line,
          sourceOnHandQty: onHandQty,
          sourceReservedQty: reservedQty,
          sourceAvailableQty: onHandQty - reservedQty,
        };
      }),
    };
  }

  async updateTransferRequest(
    tenant: AuthenticatedOrganization,
    requestId: string,
    input: UpdateTransferRequestInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.stockTransferRequest.findFirst({
        where: { id: requestId, organizationId },
        include: { lines: true },
      });
      if (!existing) {
        throw new NotFoundException("Stock transfer request was not found.");
      }
      if (existing.status !== StockTransferRequestStatus.DRAFT) {
        throw new BadRequestException(
          `Only DRAFT transfer requests can be edited (current status: ${existing.status}).`,
        );
      }

      if (input.departmentId) {
        const dept = await tx.department.findFirst({
          where: { id: input.departmentId, organizationId },
          select: { id: true },
        });
        if (!dept) {
          throw new NotFoundException(
            `Department "${input.departmentId}" was not found.`,
          );
        }
      }

      if (input.lines) {
        const dedupedLines = new Map<
          string,
          { requestedQty: number; notes: string | null }
        >();
        for (const line of input.lines) {
          const prev = dedupedLines.get(line.itemId);
          dedupedLines.set(line.itemId, {
            requestedQty: (prev?.requestedQty ?? 0) + line.requestedQty,
            notes: line.notes ?? prev?.notes ?? null,
          });
        }
        await this.validateLocationsAndItemsInTx(
          tx,
          organizationId,
          existing.fromLocationId,
          existing.toLocationId,
          Array.from(dedupedLines.keys()),
        );

        await tx.stockTransferRequestLine.deleteMany({
          where: { transferRequestId: existing.id, organizationId },
        });
        await tx.stockTransferRequestLine.createMany({
          data: Array.from(dedupedLines.entries()).map(([itemId, val]) => ({
            organizationId,
            transferRequestId: existing.id,
            itemId,
            requestedQty: val.requestedQty,
            notes: val.notes,
          })),
        });
      }

      const updated = await tx.stockTransferRequest.update({
        where: { id: existing.id },
        data: {
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.departmentId !== undefined
            ? { departmentId: input.departmentId }
            : {}),
          ...(input.neededByAt !== undefined
            ? { neededByAt: input.neededByAt ? new Date(input.neededByAt) : null }
            : {}),
          ...(input.reason !== undefined ? { reason: input.reason } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
        include: this.transferRequestInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "inventory.transfer_request.updated",
          resourceType: "StockTransferRequest",
          resourceId: existing.id,
          metadata: {
            requestNumber: existing.requestNumber,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async submitTransferRequest(
    tenant: AuthenticatedOrganization,
    requestId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);
    const now = new Date();

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.stockTransferRequest.findFirst({
        where: { id: requestId, organizationId },
        include: { lines: true },
      });
      if (!existing) {
        throw new NotFoundException("Stock transfer request was not found.");
      }
      if (existing.status !== StockTransferRequestStatus.DRAFT) {
        throw new BadRequestException(
          `Only DRAFT transfer requests can be submitted (current status: ${existing.status}).`,
        );
      }
      if (existing.lines.length === 0) {
        throw new BadRequestException(
          "Transfer request must contain at least one line before submission.",
        );
      }

      await this.validateLocationsAndItemsInTx(
        tx,
        organizationId,
        existing.fromLocationId,
        existing.toLocationId,
        existing.lines.map((l) => l.itemId),
      );

      const claimed = await tx.stockTransferRequest.updateMany({
        where: {
          id: requestId,
          organizationId,
          status: StockTransferRequestStatus.DRAFT,
        },
        data: {
          status: StockTransferRequestStatus.SUBMITTED,
          submittedAt: now,
          submittedByUserId: actorUserId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Transfer request state changed concurrently. Refresh and retry.",
        );
      }

      const submitted = await tx.stockTransferRequest.findFirstOrThrow({
        where: { id: requestId, organizationId },
        include: this.transferRequestInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "inventory.transfer_request.submitted",
          resourceType: "StockTransferRequest",
          resourceId: existing.id,
          metadata: {
            requestNumber: existing.requestNumber,
            lineCount: existing.lines.length,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return submitted;
    });
  }

  async approveTransferRequest(
    tenant: AuthenticatedOrganization,
    requestId: string,
    input: ApproveTransferRequestInput = {},
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);
    const now = new Date();

    const transferNumber =
      input.transferNumber?.trim().toUpperCase() ||
      `TRF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    try {
      return await this.prismaService.raw.$transaction(async (tx) => {
        const existing = await tx.stockTransferRequest.findFirst({
          where: { id: requestId, organizationId },
          include: {
            fromLocation: true,
            toLocation: true,
            lines: { include: { item: true } },
          },
        });
        if (!existing) {
          throw new NotFoundException("Stock transfer request was not found.");
        }
        if (existing.status !== StockTransferRequestStatus.SUBMITTED) {
          throw new BadRequestException(
            `Only SUBMITTED transfer requests can be approved (current status: ${existing.status}).`,
          );
        }

        await this.validateLocationsAndItemsInTx(
          tx,
          organizationId,
          existing.fromLocationId,
          existing.toLocationId,
          existing.lines.map((l) => l.itemId),
        );

        const overrideMap = new Map(
          (input.lineApprovals ?? []).map((la) => [la.itemId, la]),
        );

        for (const itemId of overrideMap.keys()) {
          if (!existing.lines.some((l) => l.itemId === itemId)) {
            throw new BadRequestException(
              `Item "${itemId}" is not part of transfer request "${existing.requestNumber}".`,
            );
          }
        }

        const resolvedLines: Array<{
          requestLineId: string;
          item: (typeof existing.lines)[number]["item"];
          requestedQty: number;
          approvedQty: number;
        }> = [];

        for (const line of existing.lines) {
          const override = overrideMap.get(line.itemId);
          const approvedQty = override?.approvedQty ?? line.requestedQty;
          if (approvedQty < 0 || approvedQty > line.requestedQty) {
            throw new BadRequestException(
              `Approved quantity (${approvedQty}) for SKU "${line.item.sku}" must be between 0 and requested quantity (${line.requestedQty}).`,
            );
          }
          resolvedLines.push({
            requestLineId: line.id,
            item: line.item,
            requestedQty: line.requestedQty,
            approvedQty,
          });
        }

        const positiveLines = resolvedLines.filter((l) => l.approvedQty > 0);
        if (positiveLines.length === 0) {
          throw new BadRequestException(
            "At least one line must have an approved quantity greater than 0. Reject the request instead.",
          );
        }

        // Reserve stock at the source location atomically
        for (const line of positiveLines) {
          await this.reserveSourceStockInTx(tx, {
            organizationId,
            fromLocationId: existing.fromLocationId,
            fromLocationCode: existing.fromLocation.code,
            item: line.item,
            qtyToReserve: line.approvedQty,
          });
        }

        const transfer = await tx.stockTransfer.create({
          data: {
            organizationId,
            transferNumber,
            transferRequestId: existing.id,
            fromLocationId: existing.fromLocationId,
            toLocationId: existing.toLocationId,
            status: StockTransferStatus.DRAFT,
            priority: existing.priority,
            isStockReserved: true,
            reservedAt: now,
            notes: input.transferNotes ?? existing.reason ?? existing.notes ?? null,
            packingNotes: existing.notes ?? null,
            createdByUserId: actorUserId,
            lines: {
              create: positiveLines.map((line) => ({
                organizationId,
                itemId: line.item.id,
                quantity: line.approvedQty,
                requestedQty: line.requestedQty,
                approvedQty: line.approvedQty,
                reservedQty: line.approvedQty,
                dispatchedQty: 0,
                receivedQty: 0,
                damagedOrLostQty: 0,
              })),
            },
          },
          include: this.transferInclude(),
        });

        for (const line of resolvedLines) {
          const override = overrideMap.get(line.item.id);
          await tx.stockTransferRequestLine.update({
            where: { id: line.requestLineId },
            data: {
              approvedQty: line.approvedQty,
              ...(override?.notes !== undefined ? { notes: override.notes } : {}),
            },
          });
        }

        const claimed = await tx.stockTransferRequest.updateMany({
          where: {
            id: existing.id,
            organizationId,
            status: StockTransferRequestStatus.SUBMITTED,
          },
          data: {
            status: StockTransferRequestStatus.CONVERTED,
            reviewedByUserId: actorUserId,
            reviewedAt: now,
            decisionNote: input.decisionNote ?? null,
            convertedTransferId: transfer.id,
          },
        });
        if (claimed.count !== 1) {
          throw new ConflictException(
            "Transfer request state changed concurrently. Refresh and retry.",
          );
        }

        const updatedRequest = await tx.stockTransferRequest.findFirstOrThrow({
          where: { id: existing.id, organizationId },
          include: this.transferRequestInclude(),
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: "inventory.transfer_request.approved",
            resourceType: "StockTransferRequest",
            resourceId: existing.id,
            metadata: {
              requestNumber: existing.requestNumber,
              convertedTransferId: transfer.id,
              transferNumber: transfer.transferNumber,
              reservedLinesCount: positiveLines.length,
              ...(input.decisionNote ? { decisionNote: input.decisionNote } : {}),
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return {
          request: updatedRequest,
          transfer,
        };
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Transfer number "${transferNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async rejectTransferRequest(
    tenant: AuthenticatedOrganization,
    requestId: string,
    decisionNote?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);
    const now = new Date();

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.stockTransferRequest.findFirst({
        where: { id: requestId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Stock transfer request was not found.");
      }
      if (existing.status !== StockTransferRequestStatus.SUBMITTED) {
        throw new BadRequestException(
          `Only SUBMITTED transfer requests can be rejected (current status: ${existing.status}).`,
        );
      }

      const claimed = await tx.stockTransferRequest.updateMany({
        where: {
          id: existing.id,
          organizationId,
          status: StockTransferRequestStatus.SUBMITTED,
        },
        data: {
          status: StockTransferRequestStatus.REJECTED,
          reviewedByUserId: actorUserId,
          reviewedAt: now,
          decisionNote: decisionNote ?? null,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Transfer request state changed concurrently. Refresh and retry.",
        );
      }

      const rejected = await tx.stockTransferRequest.findFirstOrThrow({
        where: { id: existing.id, organizationId },
        include: this.transferRequestInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "inventory.transfer_request.rejected",
          resourceType: "StockTransferRequest",
          resourceId: existing.id,
          metadata: {
            requestNumber: existing.requestNumber,
            ...(decisionNote ? { decisionNote } : {}),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return rejected;
    });
  }

  async cancelTransferRequest(
    tenant: AuthenticatedOrganization,
    requestId: string,
    reason?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);
    const now = new Date();

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.stockTransferRequest.findFirst({
        where: { id: requestId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Stock transfer request was not found.");
      }
      if (
        existing.status !== StockTransferRequestStatus.DRAFT &&
        existing.status !== StockTransferRequestStatus.SUBMITTED
      ) {
        throw new BadRequestException(
          `Transfer requests in status "${existing.status}" cannot be cancelled directly. Cancel the linked stock transfer instead.`,
        );
      }

      const claimed = await tx.stockTransferRequest.updateMany({
        where: {
          id: existing.id,
          organizationId,
          status: existing.status,
        },
        data: {
          status: StockTransferRequestStatus.CANCELLED,
          cancelledByUserId: actorUserId,
          cancelledAt: now,
          cancellationReason: reason ?? null,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Transfer request state changed concurrently. Refresh and retry.",
        );
      }

      const cancelled = await tx.stockTransferRequest.findFirstOrThrow({
        where: { id: existing.id, organizationId },
        include: this.transferRequestInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "inventory.transfer_request.cancelled",
          resourceType: "StockTransferRequest",
          resourceId: existing.id,
          metadata: {
            requestNumber: existing.requestNumber,
            previousStatus: existing.status,
            ...(reason ? { reason } : {}),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return cancelled;
    });
  }

  async createTransfer(
    tenant: AuthenticatedOrganization,
    input: CreateTransferInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);

    const dedupedLines = new Map<string, number>();
    for (const line of input.lines) {
      dedupedLines.set(
        line.itemId,
        (dedupedLines.get(line.itemId) ?? 0) + line.quantity,
      );
    }

    const transferNumber =
      input.transferNumber?.trim().toUpperCase() ||
      `TRF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const reserveStock = Boolean(input.reserveStock);
    const now = new Date();

    try {
      return await this.prismaService.raw.$transaction(async (tx) => {
        const { fromLoc, toLoc, itemMap } =
          await this.validateLocationsAndItemsInTx(
            tx,
            organizationId,
            input.fromLocationId,
            input.toLocationId,
            Array.from(dedupedLines.keys()),
          );

        if (reserveStock) {
          for (const [itemId, qty] of dedupedLines.entries()) {
            const item = itemMap.get(itemId)!;
            await this.reserveSourceStockInTx(tx, {
              organizationId,
              fromLocationId: fromLoc.id,
              fromLocationCode: fromLoc.code,
              item,
              qtyToReserve: qty,
            });
          }
        }

        const transfer = await tx.stockTransfer.create({
          data: {
            organizationId,
            transferNumber,
            fromLocationId: fromLoc.id,
            toLocationId: toLoc.id,
            status: StockTransferStatus.DRAFT,
            priority: input.priority ?? TransferPriority.NORMAL,
            isStockReserved: reserveStock,
            reservedAt: reserveStock ? now : null,
            notes: input.notes ?? null,
            packingNotes: input.packingNotes ?? null,
            createdByUserId: actorUserId,
            lines: {
              create: Array.from(dedupedLines.entries()).map(
                ([itemId, quantity]) => ({
                  organizationId,
                  itemId,
                  quantity,
                  approvedQty: quantity,
                  reservedQty: reserveStock ? quantity : 0,
                  dispatchedQty: 0,
                  receivedQty: 0,
                  damagedOrLostQty: 0,
                }),
              ),
            },
          },
          include: this.transferInclude(),
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: "inventory.transfer.created",
            resourceType: "StockTransfer",
            resourceId: transfer.id,
            metadata: {
              transferNumber: transfer.transferNumber,
              fromLocationCode: fromLoc.code,
              toLocationCode: toLoc.code,
              lineCount: transfer.lines.length,
              isStockReserved: reserveStock,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return transfer;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Transfer number "${transferNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async listTransfers(
    tenant: AuthenticatedOrganization,
    query: ListTransfersQuery,
  ) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);

    const records = await this.prismaService.scoped.stockTransfer.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.fromLocationId
          ? { fromLocationId: query.fromLocationId }
          : {}),
        ...(query.toLocationId ? { toLocationId: query.toLocationId } : {}),
        ...(query.transferRequestId
          ? { transferRequestId: query.transferRequestId }
          : {}),
      },
      include: this.transferInclude(),
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = records.length > take;
    const items = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor,
    };
  }

  async getTransfer(tenant: AuthenticatedOrganization, transferId: string) {
    this.resolveVerifiedOrganizationId(tenant);

    const transfer = await this.prismaService.scoped.stockTransfer.findUnique({
      where: { id: transferId },
      include: this.transferInclude(),
    });

    if (!transfer) {
      throw new NotFoundException("Stock transfer was not found.");
    }

    return transfer;
  }

  async getTransferPackingList(
    tenant: AuthenticatedOrganization,
    transferId: string,
  ): Promise<TransferPackingListManifest> {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const transfer = await this.prismaService.scoped.stockTransfer.findUnique({
      where: { id: transferId },
      include: {
        organization: { select: { id: true, name: true } },
        transferRequest: {
          select: {
            id: true,
            requestNumber: true,
            priority: true,
            neededByAt: true,
            reason: true,
          },
        },
        fromLocation: {
          select: {
            id: true,
            code: true,
            name: true,
            type: true,
            addressLine1: true,
            addressLine2: true,
            city: true,
            state: true,
            postalCode: true,
            country: true,
            phone: true,
            email: true,
          },
        },
        toLocation: {
          select: {
            id: true,
            code: true,
            name: true,
            type: true,
            addressLine1: true,
            addressLine2: true,
            city: true,
            state: true,
            postalCode: true,
            country: true,
            phone: true,
            email: true,
          },
        },
        lines: {
          include: {
            item: {
              select: {
                id: true,
                sku: true,
                name: true,
                unitOfMeasure: true,
                lotAllocationStrategy: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!transfer) {
      throw new NotFoundException("Stock transfer was not found.");
    }

    const outboundMovements = await this.prismaService.scoped.stockMovement.findMany({
      where: {
        organizationId,
        locationId: transfer.fromLocationId,
        type: StockMovementType.TRANSFER_OUT,
        referenceType: "StockTransfer",
        referenceId: transfer.id,
        stockLotId: { not: null },
      },
      include: {
        stockLot: {
          select: {
            id: true,
            lotNumber: true,
            batchCode: true,
            expiresAt: true,
          },
        },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    const allocatedByItem = new Map<string, PackingListLotEntry[]>();
    for (const mov of outboundMovements) {
      if (!mov.stockLot) continue;
      const qty = Math.abs(mov.quantityDelta);
      if (qty <= 0) continue;
      const list = allocatedByItem.get(mov.itemId) ?? [];
      const existing = list.find((e) => e.stockLotId === mov.stockLot!.id);
      if (existing) {
        existing.quantity += qty;
      } else {
        list.push({
          stockLotId: mov.stockLot.id,
          lotNumber: mov.stockLot.lotNumber,
          batchCode: mov.stockLot.batchCode,
          expiresAt: mov.stockLot.expiresAt
            ? mov.stockLot.expiresAt.toISOString()
            : null,
          quantity: qty,
          source: "ALLOCATED",
        });
      }
      allocatedByItem.set(mov.itemId, list);
    }

    // For lines with remaining quantities to pack/dispatch, include suggested FEFO/FIFO source lots
    const itemsNeedingSuggestion = transfer.lines.filter((line) => {
      const effectiveApproved = line.approvedQty > 0 ? line.approvedQty : line.quantity;
      return effectiveApproved - line.dispatchedQty > 0;
    });

    const suggestedByItem = new Map<string, PackingListLotEntry[]>();
    if (itemsNeedingSuggestion.length > 0) {
      const candidateLots = await this.prismaService.scoped.stockLot.findMany({
        where: {
          organizationId,
          locationId: transfer.fromLocationId,
          itemId: { in: itemsNeedingSuggestion.map((l) => l.itemId) },
          onHandQty: { gt: 0 },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
      });

      for (const line of itemsNeedingSuggestion) {
        const effectiveApproved =
          line.approvedQty > 0 ? line.approvedQty : line.quantity;
        let needed = Math.max(0, effectiveApproved - line.dispatchedQty);
        const itemLots = candidateLots.filter((lot) => lot.itemId === line.itemId);
        if (line.item.lotAllocationStrategy === LotAllocationStrategy.FIFO) {
          itemLots.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        }
        const entries: PackingListLotEntry[] = [];
        for (const lot of itemLots) {
          if (needed <= 0) break;
          const take = Math.min(lot.onHandQty, needed);
          if (take > 0) {
            entries.push({
              stockLotId: lot.id,
              lotNumber: lot.lotNumber,
              batchCode: lot.batchCode,
              expiresAt: lot.expiresAt ? lot.expiresAt.toISOString() : null,
              quantity: take,
              source: "SUGGESTED",
            });
            needed -= take;
          }
        }
        if (entries.length > 0) {
          suggestedByItem.set(line.itemId, entries);
        }
      }
    }

    let totalRequestedQty = 0;
    let totalApprovedQty = 0;
    let totalReservedQty = 0;
    let totalDispatchedQty = 0;
    let totalReceivedQty = 0;
    let totalDamagedOrLostQty = 0;
    let totalRemainingToDispatchQty = 0;
    let totalInTransitQty = 0;

    const manifestLines = transfer.lines.map((line, index) => {
      const effectiveApproved =
        line.approvedQty > 0 ? line.approvedQty : line.quantity;
      const remainingToDispatchQty = Math.max(
        0,
        effectiveApproved - line.dispatchedQty,
      );
      const inTransitQty = Math.max(
        0,
        line.dispatchedQty - line.receivedQty - line.damagedOrLostQty,
      );

      totalRequestedQty += line.requestedQty ?? 0;
      totalApprovedQty += effectiveApproved;
      totalReservedQty += line.reservedQty;
      totalDispatchedQty += line.dispatchedQty;
      totalReceivedQty += line.receivedQty;
      totalDamagedOrLostQty += line.damagedOrLostQty;
      totalRemainingToDispatchQty += remainingToDispatchQty;
      totalInTransitQty += inTransitQty;

      const allocated = allocatedByItem.get(line.itemId) ?? [];
      const suggested = suggestedByItem.get(line.itemId) ?? [];
      const lots = allocated.length > 0 ? [...allocated, ...suggested] : suggested;

      return {
        lineNumber: index + 1,
        lineId: line.id,
        itemId: line.itemId,
        sku: line.item.sku,
        name: line.item.name,
        unitOfMeasure: line.item.unitOfMeasure,
        requestedQty: line.requestedQty ?? null,
        approvedQty: effectiveApproved,
        reservedQty: line.reservedQty,
        dispatchedQty: line.dispatchedQty,
        receivedQty: line.receivedQty,
        damagedOrLostQty: line.damagedOrLostQty,
        remainingToDispatchQty,
        inTransitQty,
        varianceReason: line.varianceReason,
        varianceNotes: line.varianceNotes ?? null,
        lots,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      organization: {
        id: transfer.organization.id,
        name: transfer.organization.name,
      },
      transfer: {
        id: transfer.id,
        transferNumber: transfer.transferNumber,
        status: transfer.status,
        priority: transfer.priority,
        isStockReserved: transfer.isStockReserved,
        notes: transfer.notes ?? null,
        packingNotes: transfer.packingNotes ?? null,
        carrierName: transfer.carrierName ?? null,
        vehicleNumber: transfer.vehicleNumber ?? null,
        trackingNumber: transfer.trackingNumber ?? null,
        sealNumber: transfer.sealNumber ?? null,
        packageCount: transfer.packageCount ?? null,
        totalWeightKg: transfer.totalWeightKg ?? null,
        createdAt: transfer.createdAt.toISOString(),
        reservedAt: transfer.reservedAt ? transfer.reservedAt.toISOString() : null,
        dispatchedAt: transfer.dispatchedAt
          ? transfer.dispatchedAt.toISOString()
          : null,
        receivedAt: transfer.receivedAt ? transfer.receivedAt.toISOString() : null,
        closedAt: transfer.closedAt ? transfer.closedAt.toISOString() : null,
        cancelledAt: transfer.cancelledAt
          ? transfer.cancelledAt.toISOString()
          : null,
      },
      transferRequest: transfer.transferRequest
        ? {
            id: transfer.transferRequest.id,
            requestNumber: transfer.transferRequest.requestNumber,
            priority: transfer.transferRequest.priority,
            neededByAt: transfer.transferRequest.neededByAt
              ? transfer.transferRequest.neededByAt.toISOString()
              : null,
            reason: transfer.transferRequest.reason ?? null,
          }
        : null,
      fromLocation: transfer.fromLocation,
      toLocation: transfer.toLocation,
      totals: {
        lineCount: manifestLines.length,
        totalRequestedQty,
        totalApprovedQty,
        totalReservedQty,
        totalDispatchedQty,
        totalReceivedQty,
        totalDamagedOrLostQty,
        totalRemainingToDispatchQty,
        totalInTransitQty,
      },
      lines: manifestLines,
    };
  }

  async downloadTransferPackingList(
    tenant: AuthenticatedOrganization,
    transferId: string,
    format: "pdf" | "csv",
    ipAddress?: string,
  ): Promise<{
    filename: string;
    contentType: string;
    body: Buffer | string;
    manifest: TransferPackingListManifest;
  }> {
    const manifest = await this.getTransferPackingList(tenant, transferId);
    const safeNumber = sanitizeTransferFilenamePart(manifest.transfer.transferNumber);
    const filename = `packing-list-${safeNumber}.${format}`;
    const body =
      format === "pdf"
        ? renderPackingListPdf(manifest)
        : renderPackingListCsv(manifest);

    await this.prismaService.raw.auditLog.create({
      data: {
        organizationId: tenant.organizationId,
        actorUserId: this.auditActorUserId(tenant),
        action: "inventory.transfer.packing_list_downloaded",
        resourceType: "StockTransfer",
        resourceId: manifest.transfer.id,
        metadata: {
          transferNumber: manifest.transfer.transferNumber,
          format,
          filename,
          lineCount: manifest.totals.lineCount,
        } as Prisma.InputJsonValue,
        ipAddress: ipAddress ?? null,
      },
    });

    return {
      filename,
      contentType: format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8",
      body,
      manifest,
    };
  }

  async dispatchTransfer(
    tenant: AuthenticatedOrganization,
    transferId: string,
    input: DispatchTransferInput = {},
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);
    const now = new Date();

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.stockTransfer.findFirst({
        where: { id: transferId, organizationId },
        include: {
          fromLocation: true,
          toLocation: true,
          lines: { include: { item: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException("Stock transfer was not found.");
      }

      if (
        existing.status !== StockTransferStatus.DRAFT &&
        existing.status !== StockTransferStatus.PARTIALLY_DISPATCHED
      ) {
        throw new BadRequestException(
          `Only DRAFT or PARTIALLY_DISPATCHED transfers can be dispatched (current status: ${existing.status}).`,
        );
      }

      if (existing.fromLocation.status !== LocationStatus.ACTIVE) {
        throw new BadRequestException("Source location must be ACTIVE to dispatch.");
      }

      const lineByItemId = new Map(existing.lines.map((l) => [l.itemId, l]));
      const dispatchPlan = new Map<
        string,
        {
          dispatchQty: number;
          lotAllocations?: Array<{ stockLotId: string; quantity: number }>;
        }
      >();

      if (input.lines && input.lines.length > 0) {
        for (const reqLine of input.lines) {
          const line = lineByItemId.get(reqLine.itemId);
          if (!line) {
            throw new BadRequestException(
              `Item "${reqLine.itemId}" is not part of transfer "${existing.transferNumber}".`,
            );
          }
          if (dispatchPlan.has(reqLine.itemId)) {
            throw new BadRequestException(
              `Duplicate item "${line.item.sku}" in dispatch payload.`,
            );
          }
          const effectiveApproved =
            line.approvedQty > 0 ? line.approvedQty : line.quantity;
          const remainingAllowed = Math.max(
            0,
            effectiveApproved - line.dispatchedQty,
          );
          if (reqLine.dispatchQty > remainingAllowed) {
            throw new BadRequestException(
              `Dispatch quantity (${reqLine.dispatchQty}) for SKU "${line.item.sku}" exceeds remaining approved quantity (${remainingAllowed}).`,
            );
          }
          dispatchPlan.set(reqLine.itemId, {
            dispatchQty: reqLine.dispatchQty,
            lotAllocations: reqLine.lotAllocations,
          });
        }
      } else {
        for (const line of existing.lines) {
          const effectiveApproved =
            line.approvedQty > 0 ? line.approvedQty : line.quantity;
          const remaining = Math.max(0, effectiveApproved - line.dispatchedQty);
          if (remaining > 0) {
            dispatchPlan.set(line.itemId, { dispatchQty: remaining });
          }
        }
      }

      const totalDispatchDelta = Array.from(dispatchPlan.values()).reduce(
        (sum, v) => sum + v.dispatchQty,
        0,
      );
      if (totalDispatchDelta <= 0 && !input.closeRemainingReservation) {
        throw new BadRequestException(
          "No dispatchable quantity found for this transfer.",
        );
      }

      const dispatchedLineSummaries: Array<{
        sku: string;
        dispatchedDelta: number;
        releasedReservedQty: number;
      }> = [];
      const kraStockItems: Array<{
        itemId: string;
        quantityDelta: number;
        resultingOnHandQty: number;
      }> = [];

      for (const line of existing.lines) {
        const plan = dispatchPlan.get(line.itemId);
        const delta = plan?.dispatchQty ?? 0;

        if (delta > 0) {
          if (!line.item.trackInventory) {
            throw new BadRequestException(
              `Item "${line.item.sku}" does not track inventory.`,
            );
          }

          const bal = await tx.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.fromLocationId,
              },
            },
          });

          const currentQty = bal?.onHandQty ?? 0;
          const currentReserved = bal?.reservedQty ?? 0;
          const nextQty = currentQty - delta;

          if (nextQty < 0 && !line.item.allowNegativeStock) {
            throw new BadRequestException(
              `Insufficient stock for SKU "${line.item.sku}" at "${existing.fromLocation.code}" (on hand: ${currentQty}, dispatch qty: ${delta}).`,
            );
          }

          // Check other reservations (non-transfer reservations) won't be violated
          const unreservedRemainingAfterLine = Math.max(
            0,
            currentReserved - line.reservedQty,
          );
          if (
            nextQty < unreservedRemainingAfterLine &&
            !line.item.allowNegativeStock
          ) {
            throw new BadRequestException(
              `Stock for SKU "${line.item.sku}" at "${existing.fromLocation.code}" is reserved by other commitments.`,
            );
          }

          const allocation = await allocateAndDeductLotsInTx(tx, {
            organizationId,
            itemId: line.itemId,
            sku: line.item.sku,
            trackExpiry: line.item.trackExpiry,
            allowNegativeStock: line.item.allowNegativeStock,
            lotAllocationStrategy: line.item.lotAllocationStrategy,
            locationId: existing.fromLocationId,
            locationCode: existing.fromLocation.code,
            currentBalanceOnHand: currentQty,
            baseQty: delta,
            preferredLots: plan?.lotAllocations,
            now,
          });

          const lineReservedRelease = Math.min(line.reservedQty, delta);
          const balanceReservedRelease = Math.min(
            currentReserved,
            lineReservedRelease,
          );
          const nextReserved = Math.max(
            0,
            currentReserved - balanceReservedRelease,
          );

          if (bal) {
            await tx.stockBalance.update({
              where: { id: bal.id },
              data: {
                onHandQty: nextQty,
                reservedQty: nextReserved,
              },
            });
          } else {
            await tx.stockBalance.create({
              data: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.fromLocationId,
                onHandQty: nextQty,
                reservedQty: 0,
              },
            });
          }

          await recordAllocatedStockMovementsInTx(tx, {
            organizationId,
            itemId: line.itemId,
            locationId: existing.fromLocationId,
            type: StockMovementType.TRANSFER_OUT,
            startingBalanceOnHand: currentQty,
            usedLots: allocation.usedLots,
            unlottedQty: allocation.unlottedQty,
            referenceType: "StockTransfer",
            referenceId: existing.id,
            reason: `Dispatched transfer ${existing.transferNumber} to ${existing.toLocation.code}`,
            actorUserId: actorUserId ?? tenant.userId,
          });

          line.dispatchedQty += delta;
          line.reservedQty = Math.max(0, line.reservedQty - lineReservedRelease);

          dispatchedLineSummaries.push({
            sku: line.item.sku,
            dispatchedDelta: delta,
            releasedReservedQty: lineReservedRelease,
          });
          kraStockItems.push({
            itemId: line.itemId,
            quantityDelta: -delta,
            resultingOnHandQty: nextQty,
          });
        }

        // Release any unshipped reservation and short-close remaining approved qty if requested
        let extraReleased = 0;
        if (input.closeRemainingReservation) {
          if (line.reservedQty > 0) {
            extraReleased = await this.releaseSourceReservationInTx(tx, {
              organizationId,
              itemId: line.itemId,
              locationId: existing.fromLocationId,
              qtyToRelease: line.reservedQty,
            });
          }
          line.approvedQty = line.dispatchedQty;
          line.quantity = line.dispatchedQty;
          line.reservedQty = 0;
        }

        await tx.stockTransferLine.update({
          where: { id: line.id },
          data: {
            quantity: line.quantity,
            approvedQty: line.approvedQty > 0 ? line.approvedQty : line.quantity,
            reservedQty: line.reservedQty,
            dispatchedQty: line.dispatchedQty,
          },
        });

        if (extraReleased > 0 && !dispatchedLineSummaries.some((s) => s.sku === line.item.sku)) {
          dispatchedLineSummaries.push({
            sku: line.item.sku,
            dispatchedDelta: 0,
            releasedReservedQty: extraReleased,
          });
        }
      }

      const allFullyDispatched = existing.lines.every((line) => {
        const effectiveApproved =
          line.approvedQty > 0 ? line.approvedQty : line.quantity;
        return line.dispatchedQty >= effectiveApproved;
      });
      const anyDispatched = existing.lines.some((line) => line.dispatchedQty > 0);
      if (!anyDispatched) {
        throw new BadRequestException(
          "Transfer cannot be closed with 0 dispatched units. Cancel the transfer instead.",
        );
      }

      const anyAlreadyReceived = existing.lines.some(
        (line) => line.receivedQty > 0 || line.damagedOrLostQty > 0,
      );

      const nextStatus = allFullyDispatched
        ? anyAlreadyReceived
          ? StockTransferStatus.PARTIALLY_RECEIVED
          : StockTransferStatus.IN_TRANSIT
        : StockTransferStatus.PARTIALLY_DISPATCHED;

      const claimed = await tx.stockTransfer.updateMany({
        where: {
          id: transferId,
          organizationId,
          status: existing.status,
          updatedAt: existing.updatedAt,
        },
        data: {
          status: nextStatus,
          dispatchedAt: existing.dispatchedAt ?? now,
          dispatchedByUserId: actorUserId ?? tenant.userId,
          ...(input.carrierName !== undefined
            ? { carrierName: input.carrierName }
            : {}),
          ...(input.vehicleNumber !== undefined
            ? { vehicleNumber: input.vehicleNumber }
            : {}),
          ...(input.trackingNumber !== undefined
            ? { trackingNumber: input.trackingNumber }
            : {}),
          ...(input.sealNumber !== undefined
            ? { sealNumber: input.sealNumber }
            : {}),
          ...(input.packageCount !== undefined
            ? { packageCount: input.packageCount }
            : {}),
          ...(input.totalWeightKg !== undefined
            ? { totalWeightKg: input.totalWeightKg }
            : {}),
          ...(input.packingNotes !== undefined
            ? { packingNotes: input.packingNotes }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(
          "Stock transfer state changed concurrently. Refresh and retry.",
        );
      }

      const dispatched = await tx.stockTransfer.findFirstOrThrow({
        where: { id: transferId, organizationId },
        include: this.transferInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "inventory.transfer.dispatched",
          resourceType: "StockTransfer",
          resourceId: existing.id,
          metadata: {
            transferNumber: existing.transferNumber,
            fromLocationCode: existing.fromLocation.code,
            toLocationCode: existing.toLocation.code,
            status: nextStatus,
            closeRemainingReservation: Boolean(input.closeRemainingReservation),
            lines: dispatchedLineSummaries,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { dispatched, kraStockItems };
    }).then((res) => {
      for (const item of res.kraStockItems) {
        void this.kraCompliance?.recordStockMovementCompliance(organizationId, {
          movementId: `transfer-out:${res.dispatched.id}:${item.itemId}:${Date.now()}`,
          movementType: "TRANSFER_OUT",
          locationId: res.dispatched.fromLocationId,
          itemId: item.itemId,
          quantityDelta: item.quantityDelta,
          resultingOnHandQty: item.resultingOnHandQty,
          referenceNumber: res.dispatched.transferNumber,
          remark: `Transfer dispatch ${res.dispatched.transferNumber}`,
          actorUserId: tenant.userId,
        });
      }
      return res.dispatched;
    });
  }

  async receiveTransfer(
    tenant: AuthenticatedOrganization,
    transferId: string,
    input: ReceiveTransferInput = {},
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);
    const now = new Date();

    const received = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.stockTransfer.findFirst({
        where: { id: transferId, organizationId },
        include: {
          fromLocation: true,
          toLocation: true,
          lines: { include: { item: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException("Stock transfer was not found.");
      }

      if (
        existing.status !== StockTransferStatus.IN_TRANSIT &&
        existing.status !== StockTransferStatus.PARTIALLY_RECEIVED &&
        existing.status !== StockTransferStatus.PARTIALLY_DISPATCHED
      ) {
        throw new BadRequestException(
          `Transfers in status "${existing.status}" cannot be received.`,
        );
      }

      if (existing.toLocation.status !== LocationStatus.ACTIVE) {
        throw new BadRequestException(
          "Destination location must be ACTIVE to receive stock.",
        );
      }

      const lineByItemId = new Map(existing.lines.map((l) => [l.itemId, l]));
      const receivePlan = new Map<
        string,
        {
          receivedGoodQty: number;
          damagedQty: number;
          varianceReason?: TransferVarianceReason;
          varianceNotes?: string | null;
        }
      >();

      if (input.lines && input.lines.length > 0) {
        for (const reqLine of input.lines) {
          const line = lineByItemId.get(reqLine.itemId);
          if (!line) {
            throw new BadRequestException(
              `Item "${reqLine.itemId}" is not part of transfer "${existing.transferNumber}".`,
            );
          }
          if (receivePlan.has(reqLine.itemId)) {
            throw new BadRequestException(
              `Duplicate item "${line.item.sku}" in receive payload.`,
            );
          }
          const damagedQty = reqLine.damagedQty ?? 0;
          const inTransitQty = Math.max(
            0,
            line.dispatchedQty - line.receivedQty - line.damagedOrLostQty,
          );
          if (reqLine.receivedGoodQty + damagedQty > inTransitQty) {
            throw new BadRequestException(
              `Receive total (${reqLine.receivedGoodQty + damagedQty}) for SKU "${line.item.sku}" exceeds in-transit quantity (${inTransitQty}).`,
            );
          }
          receivePlan.set(reqLine.itemId, {
            receivedGoodQty: reqLine.receivedGoodQty,
            damagedQty,
            varianceReason: reqLine.varianceReason,
            varianceNotes: reqLine.varianceNotes,
          });
        }
      } else {
        for (const line of existing.lines) {
          const inTransitQty = Math.max(
            0,
            line.dispatchedQty - line.receivedQty - line.damagedOrLostQty,
          );
          if (inTransitQty > 0) {
            receivePlan.set(line.itemId, {
              receivedGoodQty: inTransitQty,
              damagedQty: 0,
            });
          }
        }
      }

      const totalHandled = Array.from(receivePlan.values()).reduce(
        (sum, p) => sum + p.receivedGoodQty + p.damagedQty,
        0,
      );
      if (totalHandled <= 0 && !input.closeWithVariance) {
        throw new BadRequestException(
          "No in-transit quantity available to receive.",
        );
      }

      const receivedItemIds: string[] = [];
      const kraReceivedStockItems: Array<{
        itemId: string;
        quantityDelta: number;
        resultingOnHandQty: number;
      }> = [];
      const varianceLogLines: Array<{
        sku: string;
        receivedGoodQty: number;
        damagedOrShortQty: number;
        varianceReason: string;
      }> = [];

      for (const line of existing.lines) {
        const plan = receivePlan.get(line.itemId);
        const goodQty = plan?.receivedGoodQty ?? 0;
        let varianceDelta = plan?.damagedQty ?? 0;

        if (goodQty > 0) {
          receivedItemIds.push(line.itemId);

          const previousBal = await tx.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.toLocationId,
              },
            },
          });
          let runningBal = previousBal?.onHandQty ?? 0;

          await tx.stockBalance.upsert({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.toLocationId,
              },
            },
            create: {
              organizationId,
              itemId: line.itemId,
              locationId: existing.toLocationId,
              onHandQty: goodQty,
              reservedQty: 0,
            },
            update: {
              onHandQty: { increment: goodQty },
            },
          });

          const remainingSlices =
            await this.getRemainingInTransitLotsForLineTx(tx, {
              organizationId,
              transferId: existing.id,
              fromLocationId: existing.fromLocationId,
              toLocationId: existing.toLocationId,
              itemId: line.itemId,
            });

          let leftToAllocateGood = goodQty;
          for (const slice of remainingSlices) {
            if (leftToAllocateGood <= 0) break;
            const moveQty = Math.min(slice.remainingQty, leftToAllocateGood);
            if (moveQty <= 0) continue;

            leftToAllocateGood -= moveQty;
            runningBal += moveQty;

            const existingDestLot = await tx.stockLot.findFirst({
              where: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.toLocationId,
                lotNumber: slice.srcLot.lotNumber,
              },
            });

            const destLot = existingDestLot
              ? await tx.stockLot.update({
                  where: { id: existingDestLot.id },
                  data: {
                    onHandQty: { increment: moveQty },
                    initialQty: { increment: moveQty },
                    ...(slice.srcLot.expiresAt && !existingDestLot.expiresAt
                      ? { expiresAt: slice.srcLot.expiresAt }
                      : {}),
                  },
                })
              : await tx.stockLot.create({
                  data: {
                    organizationId,
                    itemId: line.itemId,
                    locationId: existing.toLocationId,
                    supplierId: slice.srcLot.supplierId,
                    supplierItemId: slice.srcLot.supplierItemId,
                    supplierSku: slice.srcLot.supplierSku,
                    supplierBatchNumber: slice.srcLot.supplierBatchNumber,
                    goodsReceiptLineId: slice.srcLot.goodsReceiptLineId,
                    lotNumber: slice.srcLot.lotNumber,
                    batchCode: slice.srcLot.batchCode,
                    manufacturedAt: slice.srcLot.manufacturedAt,
                    expiresAt: slice.srcLot.expiresAt,
                    initialQty: moveQty,
                    onHandQty: moveQty,
                    quarantinedQty: 0,
                    consumedQty: 0,
                    unitCostCents: slice.srcLot.unitCostCents,
                  },
                });

            await tx.stockMovement.create({
              data: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.toLocationId,
                type: StockMovementType.TRANSFER_IN,
                quantityDelta: moveQty,
                balanceAfter: runningBal,
                stockLotId: destLot.id,
                referenceType: "StockTransfer",
                referenceId: existing.id,
                reason: `Received transfer ${existing.transferNumber} from ${existing.fromLocation.code} [Lot ${destLot.lotNumber}]`,
                actorUserId: actorUserId ?? tenant.userId,
              },
            });
          }

          if (leftToAllocateGood > 0) {
            runningBal += leftToAllocateGood;
            await tx.stockMovement.create({
              data: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.toLocationId,
                type: StockMovementType.TRANSFER_IN,
                quantityDelta: leftToAllocateGood,
                balanceAfter: runningBal,
                referenceType: "StockTransfer",
                referenceId: existing.id,
                reason: `Received transfer ${existing.transferNumber} from ${existing.fromLocation.code}`,
                actorUserId: actorUserId ?? tenant.userId,
              },
            });
          }

          kraReceivedStockItems.push({
            itemId: line.itemId,
            quantityDelta: goodQty,
            resultingOnHandQty: runningBal,
          });
        }

        // If closing transfer with variance, convert any leftover in-transit units to damaged/short variance
        const remainingInTransitAfterGood = Math.max(
          0,
          line.dispatchedQty -
            (line.receivedQty + goodQty) -
            (line.damagedOrLostQty + varianceDelta),
        );

        let releasedUnshipped = 0;
        if (input.closeWithVariance) {
          if (remainingInTransitAfterGood > 0) {
            varianceDelta += remainingInTransitAfterGood;
          }
          if (line.reservedQty > 0) {
            releasedUnshipped = await this.releaseSourceReservationInTx(tx, {
              organizationId,
              itemId: line.itemId,
              locationId: existing.fromLocationId,
              qtyToRelease: line.reservedQty,
            });
          }
        }

        const nextReceivedQty = line.receivedQty + goodQty;
        const nextDamagedQty = line.damagedOrLostQty + varianceDelta;
        let nextVarianceReason = line.varianceReason;
        if (varianceDelta > 0) {
          nextVarianceReason =
            plan?.varianceReason && plan.varianceReason !== TransferVarianceReason.NONE
              ? plan.varianceReason
              : input.closeWithVariance && remainingInTransitAfterGood > 0
                ? TransferVarianceReason.SHORT_SHIPPED
                : TransferVarianceReason.DAMAGED_IN_TRANSIT;
        } else if (
          input.closeWithVariance &&
          line.dispatchedQty < (line.approvedQty > 0 ? line.approvedQty : line.quantity)
        ) {
          nextVarianceReason =
            plan?.varianceReason && plan.varianceReason !== TransferVarianceReason.NONE
              ? plan.varianceReason
              : TransferVarianceReason.SHORT_SHIPPED;
        }

        const nextVarianceNotes =
          plan?.varianceNotes !== undefined
            ? plan.varianceNotes
            : line.varianceNotes;

        line.receivedQty = nextReceivedQty;
        line.damagedOrLostQty = nextDamagedQty;
        line.varianceReason = nextVarianceReason;
        line.varianceNotes = nextVarianceNotes;
        if (releasedUnshipped > 0) {
          line.reservedQty = 0;
        }

        await tx.stockTransferLine.update({
          where: { id: line.id },
          data: {
            receivedQty: nextReceivedQty,
            damagedOrLostQty: nextDamagedQty,
            varianceReason: nextVarianceReason,
            varianceNotes: nextVarianceNotes,
            ...(releasedUnshipped > 0 ? { reservedQty: 0 } : {}),
          },
        });

        if (goodQty > 0 || varianceDelta > 0) {
          varianceLogLines.push({
            sku: line.item.sku,
            receivedGoodQty: goodQty,
            damagedOrShortQty: varianceDelta,
            varianceReason: nextVarianceReason,
          });
        }
      }

      const anyRemainingToDispatch =
        !input.closeWithVariance &&
        existing.lines.some((line) => {
          const effectiveApproved =
            line.approvedQty > 0 ? line.approvedQty : line.quantity;
          return line.dispatchedQty < effectiveApproved;
        });

      const anyRemainingInTransit = existing.lines.some((line) => {
        const inTransit = Math.max(
          0,
          line.dispatchedQty - line.receivedQty - line.damagedOrLostQty,
        );
        return inTransit > 0;
      });

      const anyVariance = existing.lines.some((line) => {
        const effectiveApproved =
          line.approvedQty > 0 ? line.approvedQty : line.quantity;
        return (
          line.damagedOrLostQty > 0 ||
          line.receivedQty < effectiveApproved
        );
      });

      let nextStatus: StockTransferStatus;
      if (anyRemainingToDispatch) {
        nextStatus = StockTransferStatus.PARTIALLY_DISPATCHED;
      } else if (anyRemainingInTransit) {
        nextStatus = StockTransferStatus.PARTIALLY_RECEIVED;
      } else if (anyVariance) {
        nextStatus = StockTransferStatus.RECEIVED_WITH_VARIANCE;
      } else {
        nextStatus = StockTransferStatus.RECEIVED;
      }

      const isTerminal =
        nextStatus === StockTransferStatus.RECEIVED ||
        nextStatus === StockTransferStatus.RECEIVED_WITH_VARIANCE;

      const claimed = await tx.stockTransfer.updateMany({
        where: {
          id: transferId,
          organizationId,
          status: existing.status,
          updatedAt: existing.updatedAt,
        },
        data: {
          status: nextStatus,
          receivedAt: now,
          receivedByUserId: actorUserId ?? tenant.userId,
          ...(isTerminal ? { closedAt: now } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(
          "Stock transfer state changed concurrently. Refresh and retry.",
        );
      }

      const receivedTransfer = await tx.stockTransfer.findFirstOrThrow({
        where: { id: transferId, organizationId },
        include: this.transferInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "inventory.transfer.received",
          resourceType: "StockTransfer",
          resourceId: existing.id,
          metadata: {
            transferNumber: existing.transferNumber,
            toLocationCode: existing.toLocation.code,
            status: nextStatus,
            closeWithVariance: Boolean(input.closeWithVariance),
            lines: varianceLogLines,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { receivedTransfer, receivedItemIds, kraReceivedStockItems };
    });

    if (received.receivedItemIds.length > 0) {
      void this.temporalService
        ?.notifyInventoryRestocked({
          organizationId,
          itemIds: Array.from(new Set(received.receivedItemIds)),
          locationId: received.receivedTransfer.toLocationId,
          actorUserId: tenant.userId,
          restockSource: "STOCK_TRANSFER",
          notes: `Transfer ${received.receivedTransfer.transferNumber} received`,
        })
        .catch(() => undefined);
    }

    for (const item of received.kraReceivedStockItems) {
      void this.kraCompliance?.recordStockMovementCompliance(organizationId, {
        movementId: `transfer-in:${received.receivedTransfer.id}:${item.itemId}:${Date.now()}`,
        movementType: "TRANSFER_IN",
        locationId: received.receivedTransfer.toLocationId,
        itemId: item.itemId,
        quantityDelta: item.quantityDelta,
        resultingOnHandQty: item.resultingOnHandQty,
        referenceNumber: received.receivedTransfer.transferNumber,
        remark: `Transfer receipt ${received.receivedTransfer.transferNumber}`,
        actorUserId: tenant.userId,
      });
    }

    return received.receivedTransfer;
  }

  async cancelTransfer(
    tenant: AuthenticatedOrganization,
    transferId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = this.auditActorUserId(tenant);
    const now = new Date();

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.stockTransfer.findFirst({
        where: { id: transferId, organizationId },
        include: {
          fromLocation: true,
          toLocation: true,
          lines: { include: { item: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException("Stock transfer was not found.");
      }

      if (
        existing.status !== StockTransferStatus.DRAFT &&
        existing.status !== StockTransferStatus.PARTIALLY_DISPATCHED &&
        existing.status !== StockTransferStatus.IN_TRANSIT &&
        existing.status !== StockTransferStatus.PARTIALLY_RECEIVED
      ) {
        throw new BadRequestException(
          `Transfers in status "${existing.status}" cannot be cancelled.`,
        );
      }

      const claimed = await tx.stockTransfer.updateMany({
        where: {
          id: transferId,
          organizationId,
          status: existing.status,
          updatedAt: existing.updatedAt,
        },
        data: {
          status: StockTransferStatus.CANCELLED,
          cancelledByUserId: actorUserId,
          cancelledAt: now,
          closedAt: now,
          cancellationReason: reason ?? null,
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(
          "Stock transfer state changed concurrently. Refresh and retry.",
        );
      }

      let anyAlreadyReceived = false;

      for (const line of existing.lines) {
        if (line.receivedQty > 0) {
          anyAlreadyReceived = true;
        }

        // Release any remaining source reservation
        if (line.reservedQty > 0) {
          await this.releaseSourceReservationInTx(tx, {
            organizationId,
            itemId: line.itemId,
            locationId: existing.fromLocationId,
            qtyToRelease: line.reservedQty,
          });
          await tx.stockTransferLine.update({
            where: { id: line.id },
            data: { reservedQty: 0 },
          });
        }

        // Restore unreceived in-transit stock back to source location + lots
        const inTransitQty = Math.max(
          0,
          line.dispatchedQty - line.receivedQty - line.damagedOrLostQty,
        );
        if (inTransitQty > 0) {
          const prevBal = await tx.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.fromLocationId,
              },
            },
          });
          let runningBal = prevBal?.onHandQty ?? 0;

          await tx.stockBalance.upsert({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.fromLocationId,
              },
            },
            create: {
              organizationId,
              itemId: line.itemId,
              locationId: existing.fromLocationId,
              onHandQty: inTransitQty,
              reservedQty: 0,
            },
            update: {
              onHandQty: { increment: inTransitQty },
            },
          });

          const remainingSlices =
            await this.getRemainingInTransitLotsForLineTx(tx, {
              organizationId,
              transferId: existing.id,
              fromLocationId: existing.fromLocationId,
              toLocationId: existing.toLocationId,
              itemId: line.itemId,
            });

          let leftToRestore = inTransitQty;
          for (const slice of remainingSlices) {
            if (leftToRestore <= 0) break;
            const restoreQty = Math.min(slice.remainingQty, leftToRestore);
            if (restoreQty <= 0) continue;

            leftToRestore -= restoreQty;
            runningBal += restoreQty;

            const nextConsumed = Math.max(
              0,
              Number(slice.srcLot.consumedQty) - restoreQty,
            );
            await tx.stockLot.update({
              where: { id: slice.srcLot.id },
              data: {
                onHandQty: { increment: restoreQty },
                consumedQty: nextConsumed,
              },
            });

            await tx.stockMovement.create({
              data: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.fromLocationId,
                type: StockMovementType.ADJUSTMENT,
                quantityDelta: restoreQty,
                balanceAfter: runningBal,
                stockLotId: slice.srcLot.id,
                referenceType: "StockTransfer",
                referenceId: existing.id,
                reason: reason
                  ? `Cancelled in-transit transfer ${existing.transferNumber}: ${reason} [Lot ${slice.srcLot.lotNumber}]`
                  : `Cancelled in-transit transfer ${existing.transferNumber} [Lot ${slice.srcLot.lotNumber}]`,
                actorUserId: actorUserId ?? tenant.userId,
              },
            });
          }

          if (leftToRestore > 0) {
            runningBal += leftToRestore;
            await tx.stockMovement.create({
              data: {
                organizationId,
                itemId: line.itemId,
                locationId: existing.fromLocationId,
                type: StockMovementType.ADJUSTMENT,
                quantityDelta: leftToRestore,
                balanceAfter: runningBal,
                referenceType: "StockTransfer",
                referenceId: existing.id,
                reason: reason
                  ? `Cancelled in-transit transfer ${existing.transferNumber}: ${reason}`
                  : `Cancelled in-transit transfer ${existing.transferNumber}`,
                actorUserId: actorUserId ?? tenant.userId,
              },
            });
          }
        }
      }

      if (existing.transferRequestId && !anyAlreadyReceived) {
        await tx.stockTransferRequest.updateMany({
          where: {
            id: existing.transferRequestId,
            organizationId,
            convertedTransferId: existing.id,
            status: StockTransferRequestStatus.CONVERTED,
          },
          data: {
            status: StockTransferRequestStatus.CANCELLED,
            cancelledByUserId: actorUserId,
            cancelledAt: now,
            cancellationReason:
              reason ?? `Linked transfer ${existing.transferNumber} was cancelled.`,
          },
        });
      }

      const cancelled = await tx.stockTransfer.findFirstOrThrow({
        where: { id: transferId, organizationId },
        include: this.transferInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "inventory.transfer.cancelled",
          resourceType: "StockTransfer",
          resourceId: existing.id,
          metadata: {
            transferNumber: existing.transferNumber,
            previousStatus: existing.status,
            ...(reason ? { reason } : {}),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return cancelled;
    });
  }

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }
}
