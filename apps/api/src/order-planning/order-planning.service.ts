import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  BomIssueMethod,
  BomStatus,
  CapacityReservationStatus,
  CustomerStatus,
  DeliveryMode,
  DeliveryStage,
  FulfillmentStatus,
  FulfillmentType,
  ItemStatus,
  ItemVariantKind,
  LocationStatus,
  LotAllocationStrategy,
  OrderChannel,
  OrderPlanningStatus,
  OrderStatus,
  OrderType,
  PreorderDepositStatus,
  PriceBookDirection,
  Prisma,
  ProductionBatchStatus,
  ProductionOperationStatus,
  ProductionPriority,
  ProductionQcCheckpointStatus,
  ProductionQcCheckpointType,
  ProductionQcStatus,
  RoutingStatus,
  StaffJobStatus,
  StaffShiftStatus,
  StaffStatus,
  SubAssemblyStrategy,
  TimeOffStatus,
  WorkItemStatus,
  OrganizationContext,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { BillingEnforcementService } from "../billing/billing-enforcement.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { generateTrackingCode } from "../fulfillments/delivery-security.utils.js";
import { StaffJobsService } from "../fulfillments/staff-jobs.service.js";
import { computeReservableAvailableQtyInTx } from "../locations/lot-allocation.utils.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import {
  releaseOrderCapacityReservationsInTx,
  releaseOrderStockInTransaction,
  reserveAvailableOrderStockInTransaction,
} from "../orders/order-stock.utils.js";
import { PricingEngineService } from "../pricing/pricing-engine.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { ProductionExecutionService } from "../production/production-execution.service.js";
import type {
  AssignBalancedLoadInput,
  CreatePlannedOrderInput,
  EvaluateAvailabilityInput,
  EvaluatedLineAvailability,
  LineReadinessStatus,
  ListCapacityPoliciesQuery,
  MaterialShortfallDetail,
  PlanExistingOrderInput,
  QueryAvailableSlotsInput,
  RescheduleOrderSlotInput,
  SlotAvailabilityState,
  SlotAvailabilitySummary,
  StaffWorkloadSummary,
  UnifiedOrderTrackingResponse,
  UpsertCapacityPolicyInput,
  WorkloadOverviewQuery,
} from "./order-planning.types.js";

const DEFAULT_POLICY_SPEC = {
  id: null as string | null,
  code: "DEFAULT",
  name: "Default Organization Capacity Policy",
  slotIntervalMinutes: 60,
  maxOrdersPerSlot: 20,
  maxUnitsPerSlot: 500,
  maxProductionMinutesPerSlot: 480,
  dailyProductionCapMinutes: null as number | null,
  minLeadTimeMinutes: 60,
  cutoffLeadMinutes: 30,
  maxStaffUtilizationPct: 90,
  operatingHours: null as Record<
    string,
    { enabled?: boolean; startHour?: number; endHour?: number }
  > | null,
};

function generateDocNumber(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function computeOverlapMinutes(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): number {
  const startMs = Math.max(aStart.getTime(), bStart.getTime());
  const endMs = Math.min(aEnd.getTime(), bEnd.getTime());
  if (endMs <= startMs) return 0;
  return Math.ceil((endMs - startMs) / 60_000);
}

@Injectable()
export class OrderPlanningService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(PricingEngineService)
    private readonly pricingEngine: PricingEngineService,
    @Inject(ProductionExecutionService)
    private readonly executionService: ProductionExecutionService,
    @Inject(StaffJobsService)
    private readonly staffJobsService: StaffJobsService,
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
    @Optional()
    @Inject(BillingEnforcementService)
    private readonly billingEnforcement?: BillingEnforcementService,
  ) {}

  private resolveVerifiedOrganizationId(
    tenant: AuthenticatedOrganization,
  ): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }

  private assertCanOverrideCapacity(tenant: AuthenticatedOrganization) {
    const allowed = hasOrganizationPermission(
      tenant.role,
      { production: ["schedule"] },
      tenant.grantedScopes,
    );
    if (!allowed) {
      throw new ForbiddenException(
        "Insufficient permissions to override capacity or cutoff limits.",
      );
    }
  }

  // ==========================================
  // Capacity Policy Configuration
  // ==========================================

  async upsertCapacityPolicy(
    tenant: AuthenticatedOrganization,
    input: UpsertCapacityPolicyInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const normalizedCode = input.code.trim().toUpperCase();

    if (input.locationId) {
      const loc = await this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true, status: true },
      });
      if (!loc || loc.status === LocationStatus.ARCHIVED) {
        throw new BadRequestException("Capacity policy location was not found.");
      }
    }

    if (input.workCenterId) {
      const wc = await this.prismaService.raw.workCenter.findFirst({
        where: { id: input.workCenterId, organizationId },
        select: { id: true },
      });
      if (!wc) {
        throw new BadRequestException(
          "Capacity policy work center was not found.",
        );
      }
    }

    try {
      return await this.prismaService.raw.$transaction(async (tx) => {
        const existing = input.id
          ? await tx.capacityPolicy.findFirst({
              where: { id: input.id, organizationId },
            })
          : await tx.capacityPolicy.findFirst({
              where: { organizationId, code: normalizedCode },
            });

        const payload = {
          locationId: input.locationId ?? null,
          workCenterId: input.workCenterId ?? null,
          code: normalizedCode,
          name: input.name.trim(),
          orderType: input.orderType ?? null,
          slotIntervalMinutes: input.slotIntervalMinutes ?? 60,
          maxOrdersPerSlot: input.maxOrdersPerSlot ?? 10,
          maxUnitsPerSlot: input.maxUnitsPerSlot ?? 50,
          maxProductionMinutesPerSlot:
            input.maxProductionMinutesPerSlot ?? 240,
          dailyProductionCapMinutes:
            input.dailyProductionCapMinutes === undefined
              ? null
              : input.dailyProductionCapMinutes,
          minLeadTimeMinutes: input.minLeadTimeMinutes ?? 120,
          cutoffLeadMinutes: input.cutoffLeadMinutes ?? 60,
          maxStaffUtilizationPct: input.maxStaffUtilizationPct ?? 90,
          operatingHours:
            input.operatingHours === undefined
              ? Prisma.DbNull
              : input.operatingHours === null
                ? Prisma.DbNull
                : (input.operatingHours as Prisma.InputJsonValue),
          isActive: input.isActive ?? true,
          updatedByUserId: tenant.userId,
        };

        const saved = existing
          ? await tx.capacityPolicy.update({
              where: { id: existing.id },
              data: payload,
            })
          : await tx.capacityPolicy.create({
              data: {
                organizationId,
                ...payload,
                createdByUserId: tenant.userId,
              },
            });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: existing
              ? "order_planning.capacity_policy_updated"
              : "order_planning.capacity_policy_created",
            resourceType: "CapacityPolicy",
            resourceId: saved.id,
            metadata: {
              code: saved.code,
              locationId: saved.locationId,
              workCenterId: saved.workCenterId,
              orderType: saved.orderType,
              maxOrdersPerSlot: saved.maxOrdersPerSlot,
              maxUnitsPerSlot: saved.maxUnitsPerSlot,
              maxProductionMinutesPerSlot: saved.maxProductionMinutesPerSlot,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return saved;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Capacity policy code "${normalizedCode}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async listCapacityPolicies(
    tenant: AuthenticatedOrganization,
    query: ListCapacityPoliciesQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const items = await this.prismaService.raw.capacityPolicy.findMany({
      where: {
        organizationId,
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.workCenterId ? { workCenterId: query.workCenterId } : {}),
        ...(query.orderType ? { orderType: query.orderType } : {}),
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true } },
        workCenter: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    });

    return {
      organizationId,
      items,
    };
  }

  private async resolveEffectivePolicy(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      locationId: string;
      workCenterId?: string | null;
      orderType?: OrderType | null;
    },
  ) {
    if (!tx.capacityPolicy) {
      return DEFAULT_POLICY_SPEC;
    }

    const candidates = await tx.capacityPolicy.findMany({
      where: {
        organizationId: params.organizationId,
        isActive: true,
        AND: [
          {
            OR: [{ locationId: params.locationId }, { locationId: null }],
          },
          ...(params.workCenterId
            ? [
                {
                  OR: [
                    { workCenterId: params.workCenterId },
                    { workCenterId: null },
                  ],
                },
              ]
            : []),
          ...(params.orderType
            ? [
                {
                  OR: [{ orderType: params.orderType }, { orderType: null }],
                },
              ]
            : []),
        ],
      },
      orderBy: { updatedAt: "desc" },
    });

    if (candidates.length === 0) {
      return DEFAULT_POLICY_SPEC;
    }

    const scored = [...candidates].sort((a, b) => {
      const score = (p: (typeof candidates)[number]) =>
        (p.locationId === params.locationId ? 4 : 0) +
        (params.workCenterId && p.workCenterId === params.workCenterId ? 2 : 0) +
        (params.orderType && p.orderType === params.orderType ? 1 : 0);
      return score(b) - score(a);
    });

    const chosen = scored[0]!;
    return {
      id: chosen.id,
      code: chosen.code,
      name: chosen.name,
      slotIntervalMinutes: Math.max(15, chosen.slotIntervalMinutes),
      maxOrdersPerSlot: Math.max(1, chosen.maxOrdersPerSlot),
      maxUnitsPerSlot: Math.max(1, chosen.maxUnitsPerSlot),
      maxProductionMinutesPerSlot: Math.max(
        1,
        chosen.maxProductionMinutesPerSlot,
      ),
      dailyProductionCapMinutes: chosen.dailyProductionCapMinutes ?? null,
      minLeadTimeMinutes: Math.max(0, chosen.minLeadTimeMinutes),
      cutoffLeadMinutes: Math.max(0, chosen.cutoffLeadMinutes),
      maxStaffUtilizationPct: Math.min(
        200,
        Math.max(10, chosen.maxStaffUtilizationPct),
      ),
      operatingHours:
        (chosen.operatingHours as Record<
          string,
          { enabled?: boolean; startHour?: number; endHour?: number }
        > | null) ?? null,
    };
  }

  // ==========================================
  // Stock & BOM Material Availability Engine
  // ==========================================

  async evaluateAvailability(
    tenant: AuthenticatedOrganization,
    input: EvaluateAvailabilityInput,
    options?: { isPortalCaller?: boolean },
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (!input.lines || input.lines.length === 0) {
      throw new BadRequestException("At least one line item is required.");
    }

    const [location, customer] = await Promise.all([
      this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true, code: true, name: true, status: true },
      }),
      input.customerId
        ? this.prismaService.raw.customer.findFirst({
            where: { id: input.customerId, organizationId },
          })
        : Promise.resolve(null),
    ]);

    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Location must exist and be ACTIVE.");
    }
    if (input.customerId && !customer) {
      throw new NotFoundException("Customer was not found.");
    }

    const quote = await this.pricingEngine.calculateQuote(tenant, {
      direction: PriceBookDirection.SALES,
      currency: input.currency ?? customer?.currency ?? undefined,
      priceBookId: input.priceBookId ?? null,
      customerSegment: customer?.customerSegment ?? null,
      externalAccountId:
        customer?.externalAccountId ??
        customer?.externalCompanyId ??
        customer?.externalContactId ??
        null,
      channel: options?.isPortalCaller ? "PORTAL" : "B2B",
      promoCodes: input.promoCodes,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId ?? null,
        servicePlanId: l.servicePlanId ?? null,
        overrideUnitPriceCents: options?.isPortalCaller
          ? null
          : (l.overrideUnitPriceCents ?? null),
      })),
    });

    const templateLine = quote.lines.find(
      (ql) => ql.variantKind === ItemVariantKind.TEMPLATE,
    );
    if (templateLine) {
      throw new BadRequestException(
        `Item "${templateLine.sku}" is a product template. Select a concrete SKU instead.`,
      );
    }

    const evaluatedLines = await this.prismaService.raw.$transaction(
      async (tx) => {
        const items = await tx.item.findMany({
          where: {
            organizationId,
            id: { in: Array.from(new Set(quote.lines.map((l) => l.itemId))) },
          },
          select: {
            id: true,
            sku: true,
            name: true,
            trackInventory: true,
            trackExpiry: true,
            allowNegativeStock: true,
          },
        });
        const itemMap = new Map(items.map((it) => [it.id, it]));

        const results: EvaluatedLineAvailability[] = [];

        for (let idx = 0; idx < quote.lines.length; idx++) {
          const ql = quote.lines[idx]!;
          const rawLine = input.lines[idx]!;
          const item = itemMap.get(ql.itemId);
          if (!item) {
            throw new NotFoundException(`Item "${ql.itemId}" was not found.`);
          }

          const requestedBaseQty =
            ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack;
          const isCustom = Boolean(rawLine.isCustom);

          const bal = await tx.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: item.id,
                locationId: location.id,
              },
            },
          });

          const avail = await computeReservableAvailableQtyInTx(tx, {
            organizationId,
            itemId: item.id,
            trackInventory: item.trackInventory,
            trackExpiry: item.trackExpiry,
            allowNegativeStock: item.allowNegativeStock,
            locationId: location.id,
            stockBalanceOnHand: bal?.onHandQty ?? 0,
            alreadyReservedQty: bal?.reservedQty ?? 0,
          });

          const reservableFromStockQty = isCustom
            ? 0
            : avail.unlimitedByPolicy
              ? requestedBaseQty
              : Math.min(requestedBaseQty, avail.availableQty);

          const productionRequiredQty = Math.max(
            0,
            requestedBaseQty - reservableFromStockQty,
          );

          // Resolve BOM & Routing when production is needed
          let bomId: string | null = rawLine.customBomId ?? null;
          let routingId: string | null = rawLine.customRoutingId ?? null;
          let estimatedProductionMinutes = 0;
          let materialReady = true;
          const materialShortfalls: MaterialShortfallDetail[] = [];

          if (productionRequiredQty > 0) {
            const bom = tx.billOfMaterial
              ? await tx.billOfMaterial.findFirst({
                  where: {
                    organizationId,
                    ...(bomId
                      ? { id: bomId }
                      : {
                          itemId: item.id,
                          status: BomStatus.ACTIVE,
                        }),
                  },
                  include: {
                    lines: {
                      include: {
                        componentItem: {
                          select: {
                            id: true,
                            sku: true,
                            name: true,
                            trackInventory: true,
                            allowNegativeStock: true,
                          },
                        },
                      },
                      orderBy: { lineNumber: "asc" },
                    },
                  },
                  orderBy: [{ isDefault: "desc" }, { version: "desc" }],
                })
              : null;

            bomId = bom?.id ?? bomId;

            if (bom && bom.lines.length > 0) {
              const yieldQty = Math.max(1, bom.yieldQty || 1);
              for (const bl of bom.lines) {
                if (bl.isOptional) continue;
                const scrapFactor = 1 + Math.max(0, bl.scrapBps) / 10_000;
                const reqQty = Math.ceil(
                  ((bl.baseQuantity * productionRequiredQty) / yieldQty) *
                    scrapFactor,
                );
                if (
                  !bl.componentItem.trackInventory ||
                  bl.componentItem.allowNegativeStock
                ) {
                  continue;
                }
                const compBal = await tx.stockBalance.findUnique({
                  where: {
                    organizationId_itemId_locationId: {
                      organizationId,
                      itemId: bl.componentItemId,
                      locationId: location.id,
                    },
                  },
                });
                const compAvailable = Math.max(
                  0,
                  (compBal?.onHandQty ?? 0) - (compBal?.reservedQty ?? 0),
                );
                if (compAvailable < reqQty) {
                  materialReady = false;
                  materialShortfalls.push({
                    componentItemId: bl.componentItemId,
                    sku: bl.componentItem.sku,
                    name: bl.componentItem.name,
                    requiredQty: reqQty,
                    availableQty: compAvailable,
                    shortfallQty: reqQty - compAvailable,
                  });
                }
              }
            }

            const routing = tx.routing
              ? await tx.routing.findFirst({
                  where: {
                    organizationId,
                    ...(routingId
                      ? { id: routingId }
                      : {
                          itemId: item.id,
                          status: RoutingStatus.ACTIVE,
                        }),
                  },
                  include: {
                    operations: { orderBy: { sequence: "asc" } },
                  },
                  orderBy: [{ isDefault: "desc" }, { version: "desc" }],
                })
              : null;

            routingId = routing?.id ?? routingId;

            if (!options?.isPortalCaller && rawLine.estimatedMinutesOverride) {
              estimatedProductionMinutes = Math.max(
                1,
                rawLine.estimatedMinutesOverride,
              );
            } else if (routing && routing.operations.length > 0) {
              estimatedProductionMinutes = routing.operations.reduce(
                (sum, ro) =>
                  sum +
                  Math.max(0, ro.setupMinutes) +
                  Math.ceil(Math.max(0, ro.runMinutesPerUnit) * productionRequiredQty),
                0,
              );
            } else if (isCustom) {
              // Baseline estimate when custom line has no routing yet
              estimatedProductionMinutes = Math.max(
                30,
                productionRequiredQty * 30,
              );
            }
          }

          let readinessStatus: LineReadinessStatus;
          if (productionRequiredQty === 0) {
            readinessStatus = "READY_FROM_STOCK";
          } else if (isCustom && !bomId && !routingId && !rawLine.estimatedMinutesOverride) {
            readinessStatus = materialReady
              ? "NEEDS_ENGINEERING_REVIEW"
              : "MATERIAL_CONSTRAINED";
          } else if (!materialReady) {
            readinessStatus = "MATERIAL_CONSTRAINED";
          } else {
            readinessStatus = "MAKE_TO_ORDER_READY";
          }

          results.push({
            lineIndex: idx,
            itemId: ql.itemId,
            sku: ql.sku,
            name: ql.name,
            isCustom,
            quantity: ql.quantity,
            unitsPerPack: ql.unitsPerPack,
            requestedBaseQty,
            finishedStockAvailableQty: avail.unlimitedByPolicy
              ? requestedBaseQty
              : avail.availableQty,
            finishedStockExpiredBlockedQty: avail.expiredBlockedQty,
            reservableFromStockQty,
            productionRequiredQty,
            bomId,
            routingId,
            estimatedProductionMinutes,
            requiredSkills: rawLine.requiredSkills ?? [],
            readinessStatus,
            materialReady,
            materialShortfalls,
          });
        }

        return results;
      },
    );

    const totalUnits = evaluatedLines.reduce(
      (s, l) => s + l.requestedBaseQty,
      0,
    );
    const totalProductionMinutes = evaluatedLines.reduce(
      (s, l) => s + l.estimatedProductionMinutes,
      0,
    );

    let slotCheck: SlotAvailabilitySummary | null = null;
    if (input.targetSlotStart) {
      const targetStart = new Date(input.targetSlotStart);
      const slotsResult = await this.getAvailableSlots(tenant, {
        locationId: input.locationId,
        orderType: input.orderType,
        from: targetStart.toISOString(),
        to: new Date(targetStart.getTime() + 12 * 3_600_000).toISOString(),
        requiredUnits: totalUnits,
        requiredProductionMinutes: totalProductionMinutes,
      });
      slotCheck = slotsResult.slots[0] ?? null;
    }

    const allMaterialsReady = evaluatedLines.every((l) => l.materialReady);
    const hasProductionNeeded = evaluatedLines.some(
      (l) => l.productionRequiredQty > 0,
    );
    const slotBlocked =
      slotCheck !== null &&
      (slotCheck.state === "FULL" ||
        slotCheck.state === "CUTOFF_PASSED" ||
        slotCheck.state === "CAPACITY_CONSTRAINED");

    return {
      organizationId,
      location: {
        id: location.id,
        code: location.code,
        name: location.name,
      },
      quote: {
        currency: quote.currency,
        subtotalCents: quote.subtotalAfterTiersCents,
        totalDiscountCents: quote.totalDiscountCents,
        totalCents: quote.totalCents,
        lines: quote.lines.map((ql) => ({
          itemId: ql.itemId,
          sku: ql.sku,
          name: ql.name,
          quantity: ql.quantity,
          unitPriceCents: ql.effectiveUnitPriceCents,
          discountCents: ql.lineDiscountCents,
          finalLineTotalCents: ql.finalLineTotalCents,
        })),
      },
      summary: {
        totalRequestedBaseUnits: totalUnits,
        totalReservableFromStockUnits: evaluatedLines.reduce(
          (s, l) => s + l.reservableFromStockQty,
          0,
        ),
        totalProductionRequiredUnits: evaluatedLines.reduce(
          (s, l) => s + l.productionRequiredQty,
          0,
        ),
        totalEstimatedProductionMinutes: totalProductionMinutes,
        hasProductionNeeded,
        allMaterialsReady,
        slotBlocked,
        overallStatus: slotBlocked
          ? "CAPACITY_CONSTRAINED"
          : !allMaterialsReady
            ? "MATERIAL_CONSTRAINED"
            : hasProductionNeeded
              ? "MAKE_TO_ORDER_READY"
              : "READY_FROM_STOCK",
      },
      lines: evaluatedLines,
      targetSlot: slotCheck,
    };
  }

  // ==========================================
  // Slot Discovery & Load Management
  // ==========================================

  async getAvailableSlots(
    tenant: AuthenticatedOrganization,
    query: QueryAvailableSlotsInput,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const location = await this.prismaService.raw.location.findFirst({
      where: { id: query.locationId, organizationId },
      select: { id: true, code: true, name: true, status: true },
    });
    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Location must exist and be ACTIVE.");
    }

    const now = new Date();
    const policy = await this.resolveEffectivePolicy(this.prismaService.raw, {
      organizationId,
      locationId: location.id,
      workCenterId: query.workCenterId ?? null,
      orderType: query.orderType ?? null,
    });

    const intervalMs = policy.slotIntervalMinutes * 60_000;
    const defaultFrom = new Date(
      Math.ceil((now.getTime() + policy.minLeadTimeMinutes * 60_000) / intervalMs) *
        intervalMs,
    );
    const rangeStart = query.from ? new Date(query.from) : defaultFrom;
    const rangeEnd = query.to
      ? new Date(query.to)
      : new Date(rangeStart.getTime() + 48 * 3_600_000);

    if (rangeEnd.getTime() <= rangeStart.getTime()) {
      throw new BadRequestException("Slot query 'to' must be after 'from'.");
    }

    const [reservations, workCenters, shifts, activeWorkItems, timeOffs] =
      await Promise.all([
        this.prismaService.raw.orderCapacityReservation
          ? this.prismaService.raw.orderCapacityReservation.findMany({
              where: {
                organizationId,
                locationId: location.id,
                status: CapacityReservationStatus.ACTIVE,
                slotEnd: { gt: rangeStart },
                slotStart: { lt: rangeEnd },
              },
              select: {
                slotStart: true,
                slotEnd: true,
                reservedOrders: true,
                reservedUnits: true,
                reservedMinutes: true,
              },
            })
          : Promise.resolve([]),
        this.prismaService.raw.workCenter
          ? this.prismaService.raw.workCenter.findMany({
              where: {
                organizationId,
                locationId: location.id,
                isActive: true,
                ...(query.workCenterId ? { id: query.workCenterId } : {}),
              },
              select: { id: true, dailyCapacityMinutes: true },
            })
          : Promise.resolve([]),
        this.prismaService.raw.staffShift
          ? this.prismaService.raw.staffShift.findMany({
              where: {
                organizationId,
                status: {
                  in: [
                    StaffShiftStatus.PUBLISHED,
                    StaffShiftStatus.CLAIMED,
                    StaffShiftStatus.IN_PROGRESS,
                  ],
                },
                staffId: { not: null },
                endAt: { gt: rangeStart },
                startAt: { lt: rangeEnd },
                OR: [{ locationId: location.id }, { locationId: null }],
                ...(query.workCenterId
                  ? {
                      AND: [
                        {
                          OR: [
                            { workCenterId: query.workCenterId },
                            { workCenterId: null },
                          ],
                        },
                      ],
                    }
                  : {}),
              },
              include: {
                staff: {
                  select: { id: true, skills: true },
                },
              },
            })
          : Promise.resolve([]),
        this.prismaService.raw.workItem
          ? this.prismaService.raw.workItem.findMany({
              where: {
                organizationId,
                status: {
                  in: [
                    WorkItemStatus.BACKLOG,
                    WorkItemStatus.TODO,
                    WorkItemStatus.IN_PROGRESS,
                    WorkItemStatus.BLOCKED,
                  ],
                },
                scheduledEndAt: { gt: rangeStart },
                scheduledStartAt: { lt: rangeEnd },
              },
              select: {
                assignedStaffId: true,
                estimatedMinutes: true,
                scheduledStartAt: true,
                scheduledEndAt: true,
              },
            })
          : Promise.resolve([]),
        this.prismaService.raw.timeOffRequest
          ? this.prismaService.raw.timeOffRequest.findMany({
              where: {
                organizationId,
                status: TimeOffStatus.APPROVED,
                endAt: { gt: rangeStart },
                startAt: { lt: rangeEnd },
              },
              select: {
                staffId: true,
                startAt: true,
                endAt: true,
              },
            })
          : Promise.resolve([]),
      ]);

    const reqUnits = Math.max(0, query.requiredUnits ?? 0);
    const reqMins = Math.max(0, query.requiredProductionMinutes ?? 0);
    const reqSkills = query.requiredSkills ?? [];

    const totalWcDailyCap = workCenters.reduce(
      (sum, wc) => sum + Math.max(0, wc.dailyCapacityMinutes),
      0,
    );

    const slots: SlotAvailabilitySummary[] = [];
    const maxSlots = 96;
    let cursorMs = rangeStart.getTime();

    while (cursorMs < rangeEnd.getTime() && slots.length < maxSlots) {
      const slotStart = new Date(cursorMs);
      const slotEnd = new Date(
        Math.min(rangeEnd.getTime(), cursorMs + intervalMs),
      );
      cursorMs += intervalMs;

      if (slotEnd.getTime() <= slotStart.getTime()) break;

      // Operating hours check when configured on policy
      if (policy.operatingHours) {
        const dayKey = String(slotStart.getUTCDay());
        const cfg =
          policy.operatingHours[dayKey] ?? policy.operatingHours["ALL"];
        if (cfg) {
          if (cfg.enabled === false) {
            continue;
          }
          const h = slotStart.getUTCHours();
          if (cfg.startHour !== undefined && h < cfg.startHour) {
            continue;
          }
          if (cfg.endHour !== undefined && h >= cfg.endHour) {
            continue;
          }
        }
      }

      const overlapping = reservations.filter(
        (r) =>
          r.slotStart.getTime() < slotEnd.getTime() &&
          r.slotEnd.getTime() > slotStart.getTime(),
      );

      const usedOrders = overlapping.reduce(
        (s, r) => s + r.reservedOrders,
        0,
      );
      const usedUnits = overlapping.reduce((s, r) => s + r.reservedUnits, 0);
      const usedProductionMinutes = overlapping.reduce(
        (s, r) => s + r.reservedMinutes,
        0,
      );

      const remainingOrders = Math.max(0, policy.maxOrdersPerSlot - usedOrders);
      const remainingUnits = Math.max(0, policy.maxUnitsPerSlot - usedUnits);
      const remainingProductionMinutes = Math.max(
        0,
        policy.maxProductionMinutesPerSlot - usedProductionMinutes,
      );

      // Compute available staff shift minutes excluding approved time off
      let availableStaffMinutes = 0;
      const qualifiedStaffIds = new Set<string>();

      for (const sh of shifts) {
        if (!sh.staffId) continue;
        if (
          reqSkills.length > 0 &&
          !reqSkills.every((sk) => sh.staff?.skills.includes(sk))
        ) {
          continue;
        }
        const overlap = computeOverlapMinutes(
          sh.startAt,
          sh.endAt,
          slotStart,
          slotEnd,
        );
        if (overlap <= 0) continue;

        const leaveMins = timeOffs
          .filter((to) => to.staffId === sh.staffId)
          .reduce(
            (sum, to) =>
              sum + computeOverlapMinutes(to.startAt, to.endAt, slotStart, slotEnd),
            0,
          );
        const net = Math.max(0, overlap - leaveMins);
        if (net > 0) {
          qualifiedStaffIds.add(sh.staffId);
          availableStaffMinutes += net;
        }
      }

      const activeSlotWorkMins = activeWorkItems.reduce((s, wi) => {
        if (!wi.scheduledStartAt || !wi.scheduledEndAt) return s;
        const overlap = computeOverlapMinutes(
          wi.scheduledStartAt,
          wi.scheduledEndAt,
          slotStart,
          slotEnd,
        );
        if (overlap <= 0) return s;
        const spanMins = Math.max(
          1,
          Math.round(
            (wi.scheduledEndAt.getTime() - wi.scheduledStartAt.getTime()) /
              60_000,
          ),
        );
        const prorated = Math.round(
          Math.max(0, wi.estimatedMinutes) * Math.min(1, overlap / spanMins),
        );
        return s + prorated;
      }, 0);

      const effectiveMinuteCeiling =
        availableStaffMinutes > 0
          ? Math.min(policy.maxProductionMinutesPerSlot, availableStaffMinutes)
          : totalWcDailyCap > 0
            ? Math.min(policy.maxProductionMinutesPerSlot, totalWcDailyCap)
            : policy.maxProductionMinutesPerSlot;

      const projectedMinutes = Math.max(
        usedProductionMinutes,
        activeSlotWorkMins,
      ) + reqMins;

      const projectedUtilizationPct =
        effectiveMinuteCeiling > 0
          ? Math.round((projectedMinutes / effectiveMinuteCeiling) * 100)
          : 0;

      const cutoffMs = now.getTime() + policy.cutoffLeadMinutes * 60_000;
      let state: SlotAvailabilityState = "OPEN";

      if (slotStart.getTime() < cutoffMs) {
        state = "CUTOFF_PASSED";
      } else if (
        remainingOrders < 1 ||
        remainingUnits < reqUnits ||
        remainingProductionMinutes < reqMins
      ) {
        state = "FULL";
      } else if (
        availableStaffMinutes > 0 &&
        projectedUtilizationPct > policy.maxStaffUtilizationPct
      ) {
        state = "CAPACITY_CONSTRAINED";
      } else if (
        (usedOrders > 0 &&
          remainingOrders <= Math.max(1, Math.floor(policy.maxOrdersPerSlot * 0.25))) ||
        (usedUnits > 0 &&
          remainingUnits <= Math.max(1, Math.floor(policy.maxUnitsPerSlot * 0.25))) ||
        projectedUtilizationPct >= 75
      ) {
        state = "LIMITED";
      }

      slots.push({
        slotStart: slotStart.toISOString(),
        slotEnd: slotEnd.toISOString(),
        state,
        policyId: policy.id,
        policyCode: policy.code,
        maxOrdersPerSlot: policy.maxOrdersPerSlot,
        usedOrders,
        remainingOrders,
        maxUnitsPerSlot: policy.maxUnitsPerSlot,
        usedUnits,
        remainingUnits,
        maxProductionMinutesPerSlot: policy.maxProductionMinutesPerSlot,
        usedProductionMinutes,
        remainingProductionMinutes,
        qualifiedShiftCount: qualifiedStaffIds.size,
        availableStaffMinutes,
        projectedUtilizationPct,
      });
    }

    return {
      organizationId,
      location: { id: location.id, code: location.code, name: location.name },
      policy: {
        id: policy.id,
        code: policy.code,
        name: policy.name,
        slotIntervalMinutes: policy.slotIntervalMinutes,
        cutoffLeadMinutes: policy.cutoffLeadMinutes,
        maxStaffUtilizationPct: policy.maxStaffUtilizationPct,
      },
      slots,
    };
  }

  // ==========================================
  // Custom Order & Preorder Orchestrator
  // ==========================================

  private async validateAndClaimSlotInTx(
    tx: Prisma.TransactionClient,
    tenant: AuthenticatedOrganization,
    params: {
      orderId: string;
      orderFulfillmentId?: string | null;
      locationId: string;
      workCenterId?: string | null;
      orderType: OrderType;
      slotStart: Date;
      slotEnd: Date;
      unitsCount: number;
      productionMinutes: number;
      overrideCapacity?: boolean;
      overrideReason?: string | null;
      isPortalCaller?: boolean;
      now: Date;
    },
  ) {
    const organizationId = tenant.organizationId;
    if (params.slotEnd.getTime() <= params.slotStart.getTime()) {
      throw new BadRequestException("Slot end must be after slot start.");
    }

    const policy = await this.resolveEffectivePolicy(tx, {
      organizationId,
      locationId: params.locationId,
      workCenterId: params.workCenterId ?? null,
      orderType: params.orderType,
    });

    const cutoffDeadline = new Date(
      params.now.getTime() + policy.cutoffLeadMinutes * 60_000,
    );
    const cutoffViolated = params.slotStart.getTime() < cutoffDeadline.getTime();

    const overlapping = await tx.orderCapacityReservation.findMany({
      where: {
        organizationId,
        locationId: params.locationId,
        status: CapacityReservationStatus.ACTIVE,
        orderId: { not: params.orderId },
        slotEnd: { gt: params.slotStart },
        slotStart: { lt: params.slotEnd },
      },
      select: {
        reservedOrders: true,
        reservedUnits: true,
        reservedMinutes: true,
      },
    });

    const usedOrders = overlapping.reduce((s, r) => s + r.reservedOrders, 0);
    const usedUnits = overlapping.reduce((s, r) => s + r.reservedUnits, 0);
    const usedMinutes = overlapping.reduce((s, r) => s + r.reservedMinutes, 0);

    const ordersExceeded = usedOrders + 1 > policy.maxOrdersPerSlot;
    const unitsExceeded = usedUnits + params.unitsCount > policy.maxUnitsPerSlot;
    const minutesExceeded =
      usedMinutes + params.productionMinutes > policy.maxProductionMinutesPerSlot;

    let dailyCapExceeded = false;
    if (policy.dailyProductionCapMinutes !== null) {
      const dayStart = new Date(
        Date.UTC(
          params.slotStart.getUTCFullYear(),
          params.slotStart.getUTCMonth(),
          params.slotStart.getUTCDate(),
          0,
          0,
          0,
        ),
      );
      const dayEnd = new Date(dayStart.getTime() + 86_400_000);
      const dayReservations = await tx.orderCapacityReservation.findMany({
        where: {
          organizationId,
          locationId: params.locationId,
          status: CapacityReservationStatus.ACTIVE,
          orderId: { not: params.orderId },
          slotStart: { gte: dayStart, lt: dayEnd },
        },
        select: { reservedMinutes: true },
      });
      const dayMinutes =
        dayReservations.reduce((s, r) => s + r.reservedMinutes, 0) +
        params.productionMinutes;
      if (dayMinutes > policy.dailyProductionCapMinutes) {
        dailyCapExceeded = true;
      }
    }

    const hasViolation =
      cutoffViolated ||
      ordersExceeded ||
      unitsExceeded ||
      minutesExceeded ||
      dailyCapExceeded;

    if (hasViolation) {
      if (params.isPortalCaller || !params.overrideCapacity) {
        const reasons: string[] = [];
        if (cutoffViolated) {
          reasons.push(
            `booking cutoff (${policy.cutoffLeadMinutes} minutes lead time) has passed`,
          );
        }
        if (ordersExceeded) {
          reasons.push(
            `slot order limit (${usedOrders}/${policy.maxOrdersPerSlot}) reached`,
          );
        }
        if (unitsExceeded) {
          reasons.push(
            `slot unit limit (${usedUnits + params.unitsCount}/${policy.maxUnitsPerSlot}) exceeded`,
          );
        }
        if (minutesExceeded) {
          reasons.push(
            `slot production capacity (${usedMinutes + params.productionMinutes}/${policy.maxProductionMinutesPerSlot} min) exceeded`,
          );
        }
        if (dailyCapExceeded) {
          reasons.push(
            `daily production cap (${policy.dailyProductionCapMinutes} min) exceeded`,
          );
        }
        throw new ConflictException(
          `Selected slot cannot be reserved: ${reasons.join("; ")}.`,
        );
      }

      this.assertCanOverrideCapacity(tenant);
      if (!params.overrideReason || params.overrideReason.trim().length < 3) {
        throw new BadRequestException(
          "A clear overrideReason is required when overriding slot capacity or cutoff limits.",
        );
      }
    }

    const createdReservation = await tx.orderCapacityReservation.create({
      data: {
        organizationId,
        capacityPolicyId: policy.id,
        orderId: params.orderId,
        orderFulfillmentId: params.orderFulfillmentId ?? null,
        locationId: params.locationId,
        workCenterId: params.workCenterId ?? null,
        slotStart: params.slotStart,
        slotEnd: params.slotEnd,
        reservedOrders: 1,
        reservedUnits: params.unitsCount,
        reservedMinutes: params.productionMinutes,
        status: CapacityReservationStatus.ACTIVE,
        overriddenByUserId: hasViolation ? tenant.userId : null,
        overrideReason: hasViolation ? params.overrideReason?.trim() ?? null : null,
        createdByUserId: params.isPortalCaller ? null : tenant.userId,
      },
    });

    if (hasViolation) {
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "order_planning.capacity_override",
          resourceType: "OrderCapacityReservation",
          resourceId: createdReservation.id,
          metadata: {
            orderId: params.orderId,
            policyCode: policy.code,
            slotStart: params.slotStart.toISOString(),
            slotEnd: params.slotEnd.toISOString(),
            overrideReason: params.overrideReason?.trim(),
          } as Prisma.InputJsonValue,
        },
      });
    }

    return createdReservation;
  }

  private async createMakeToOrderBatchInTx(
    tx: Prisma.TransactionClient,
    tenant: AuthenticatedOrganization,
    params: {
      orderId: string;
      orderNumber: string;
      orderLineId: string;
      orderFulfillmentId?: string | null;
      locationId: string;
      outputItemId: string;
      sku: string;
      name: string;
      plannedOutputQty: number;
      bomId?: string | null;
      routingId?: string | null;
      priority?: ProductionPriority;
      scheduledStartAt?: Date | null;
      notes?: string | null;
      customizationSpecs?: unknown;
      isPortalCaller?: boolean;
    },
  ) {
    const organizationId = tenant.organizationId;

    const bom = tx.billOfMaterial
      ? await tx.billOfMaterial.findFirst({
          where: {
            organizationId,
            ...(params.bomId
              ? { id: params.bomId }
              : { itemId: params.outputItemId, status: BomStatus.ACTIVE }),
          },
          include: {
            lines: { orderBy: { lineNumber: "asc" } },
          },
          orderBy: [{ isDefault: "desc" }, { version: "desc" }],
        })
      : null;

    const routing = tx.routing
      ? await tx.routing.findFirst({
          where: {
            organizationId,
            ...(params.routingId
              ? { id: params.routingId }
              : { itemId: params.outputItemId, status: RoutingStatus.ACTIVE }),
          },
          include: {
            operations: { orderBy: { sequence: "asc" } },
          },
          orderBy: [{ isDefault: "desc" }, { version: "desc" }],
        })
      : null;

    const batchNumber = generateDocNumber("MTO");
    const hasQcGates = Boolean(
      routing?.operations.some((op) => op.requiresQcGate),
    );
    const yieldQty = Math.max(1, bom?.yieldQty ?? 1);

    const reservationsCreate =
      bom?.lines.map((bl) => {
        const scrapFactor = 1 + Math.max(0, bl.scrapBps) / 10_000;
        const rawReq = Math.ceil(
          ((bl.baseQuantity * params.plannedOutputQty) / yieldQty) * scrapFactor,
        );
        return {
          organizationId,
          bomLineId: bl.id,
          itemId: bl.componentItemId,
          packId: bl.packId ?? null,
          locationId: params.locationId,
          unitsPerPack: bl.unitsPerPack ?? 1,
          requiredBaseQty: rawReq,
          scrapAllowanceQty: Math.max(
            0,
            rawReq -
              Math.ceil((bl.baseQuantity * params.plannedOutputQty) / yieldQty),
          ),
          reservedBaseQty: 0,
          issuedBaseQty: 0,
          issueMethod: bl.issueMethod ?? BomIssueMethod.MANUAL,
          subAssemblyStrategy:
            bl.subAssemblyStrategy ??
            SubAssemblyStrategy.CONSUME_STOCK_OR_EXPLODE,
          allocationStrategy: LotAllocationStrategy.FEFO,
          operationSequence: bl.operationSequence ?? null,
        };
      }) ?? [];

    const operationsCreate =
      routing?.operations.map((ro) => ({
        organizationId,
        routingOperationId: ro.id,
        workCenterId: ro.workCenterId,
        sequence: ro.sequence,
        operationCode: ro.operationCode,
        name: ro.name,
        status: ProductionOperationStatus.PENDING,
        plannedSetupMinutes: ro.setupMinutes,
        plannedRunMinutes: Math.ceil(ro.runMinutesPerUnit * params.plannedOutputQty),
        plannedQty: params.plannedOutputQty,
        requiresQcGate: ro.requiresQcGate,
        instructions: ro.instructions ?? null,
      })) ?? [];

    const batch = await tx.productionBatch.create({
      data: {
        organizationId,
        batchNumber,
        name: `MTO ${params.orderNumber} — ${params.name}`,
        locationId: params.locationId,
        outputItemId: params.outputItemId,
        bomId: bom?.id ?? null,
        routingId: routing?.id ?? null,
        orderId: params.orderId,
        orderLineId: params.orderLineId,
        orderFulfillmentId: params.orderFulfillmentId ?? null,
        status: ProductionBatchStatus.PLANNED,
        priority: params.priority ?? ProductionPriority.NORMAL,
        qcStatus: hasQcGates
          ? ProductionQcStatus.PENDING
          : ProductionQcStatus.NOT_REQUIRED,
        requiresFinalQcRelease: hasQcGates,
        plannedOutputQty: params.plannedOutputQty,
        actualOutputQty: 0,
        scrapQty: 0,
        scheduledStartAt: params.scheduledStartAt ?? null,
        notes: params.notes ?? null,
        metadata: params.customizationSpecs
          ? ({
              customizationSpecs: params.customizationSpecs,
            } as Prisma.InputJsonValue)
          : undefined,
        createdByUserId: params.isPortalCaller ? null : tenant.userId,
        updatedByUserId: params.isPortalCaller ? null : tenant.userId,
        ...(reservationsCreate.length > 0
          ? { reservations: { create: reservationsCreate } }
          : {}),
        ...(operationsCreate.length > 0
          ? { operations: { create: operationsCreate } }
          : {}),
      },
      include: {
        operations: { orderBy: { sequence: "asc" } },
      },
    });

    if (hasQcGates && tx.productionQcCheckpoint) {
      await tx.productionQcCheckpoint.create({
        data: {
          organizationId,
          productionBatchId: batch.id,
          checkpointType: ProductionQcCheckpointType.FINAL_RELEASE,
          code: "FINAL-QA-RELEASE",
          name: "Final Batch Quality Release",
          status: ProductionQcCheckpointStatus.PENDING,
        },
      });
    }

    return batch;
  }

  async createOrConfirmCustomPreorder(
    tenant: AuthenticatedOrganization,
    input: CreatePlannedOrderInput,
    options?: {
      isPortalCaller?: boolean;
      channel?: OrderChannel;
      customerAccountId?: string;
    },
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (
      !options?.isPortalCaller &&
      tenant.deviceLocationId &&
      input.locationId !== tenant.deviceLocationId
    ) {
      throw new ForbiddenException(
        "Device branch restriction blocks creating orders at this location.",
      );
    }

    if (!input.lines || input.lines.length === 0) {
      throw new BadRequestException("At least one order line is required.");
    }

    await this.billingEnforcement?.assertQuotaAvailable(
      organizationId,
      "maxMonthlyOrders",
    );

    const [location, customer, orgSettings, fulSettings] = await Promise.all([
      this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
      }),
      input.customerId
        ? this.prismaService.raw.customer.findFirst({
            where: { id: input.customerId, organizationId },
          })
        : Promise.resolve(null),
      this.prismaService.raw.organizationSettings.findUnique({
        where: { organizationId },
        select: { defaultCurrency: true },
      }),
      this.prismaService.raw.fulfillmentSettings
        ? this.prismaService.raw.fulfillmentSettings.findUnique({
            where: { organizationId },
          })
        : Promise.resolve(null),
    ]);

    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Location must exist and be ACTIVE.");
    }
    if (input.customerId && !customer) {
      throw new NotFoundException("Customer was not found.");
    }
    if (customer && customer.status === CustomerStatus.ARCHIVED) {
      throw new BadRequestException("Cannot attach an archived customer.");
    }

    const evaluation = await this.evaluateAvailability(
      tenant,
      {
        locationId: input.locationId,
        customerId: input.customerId,
        orderType: input.orderType,
        priceBookId: input.priceBookId,
        promoCodes: input.promoCodes,
        currency:
          input.currency ??
          customer?.currency ??
          orgSettings?.defaultCurrency ??
          undefined,
        lines: input.lines,
      },
      { isPortalCaller: options?.isPortalCaller },
    );

    const quote = await this.pricingEngine.calculateQuote(tenant, {
      direction: PriceBookDirection.SALES,
      currency:
        input.currency ??
        customer?.currency ??
        orgSettings?.defaultCurrency ??
        undefined,
      priceBookId: input.priceBookId ?? null,
      customerSegment: customer?.customerSegment ?? null,
      externalAccountId:
        customer?.externalAccountId ??
        customer?.externalCompanyId ??
        customer?.externalContactId ??
        null,
      channel: options?.isPortalCaller ? "PORTAL" : "B2B",
      promoCodes: input.promoCodes,
      lines: input.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        packId: l.packId ?? null,
        servicePlanId: l.servicePlanId ?? null,
        overrideUnitPriceCents: options?.isPortalCaller
          ? null
          : (l.overrideUnitPriceCents ?? null),
      })),
    });

    const now = new Date();
    const policy = await this.resolveEffectivePolicy(this.prismaService.raw, {
      organizationId,
      locationId: location.id,
      orderType: input.orderType,
    });

    const slotStart = input.slotWindowStart
      ? new Date(input.slotWindowStart)
      : input.scheduledTargetAt
        ? new Date(input.scheduledTargetAt)
        : new Date(
            now.getTime() + Math.max(60, policy.minLeadTimeMinutes) * 60_000,
          );
    const slotEnd = input.slotWindowEnd
      ? new Date(input.slotWindowEnd)
      : new Date(slotStart.getTime() + policy.slotIntervalMinutes * 60_000);
    const scheduledTargetAt = input.scheduledTargetAt
      ? new Date(input.scheduledTargetAt)
      : slotEnd;

    const subtotalCents = quote.subtotalAfterTiersCents;
    const discountTotalCents = quote.totalDiscountCents;
    const taxCents = input.taxCents ?? 0;
    const totalCents = quote.totalCents + taxCents;
    const depositRequiredCents = Math.max(0, input.depositRequiredCents ?? 0);
    const cashPaymentCents = Math.max(0, input.cashPaymentCents ?? 0);

    if (
      input.requireDepositBeforeConfirm &&
      depositRequiredCents > 0 &&
      cashPaymentCents < depositRequiredCents
    ) {
      throw new BadRequestException(
        `Deposit of ${depositRequiredCents} cents is required before confirming this ${input.orderType.toLowerCase()} order.`,
      );
    }

    const depositStatus: PreorderDepositStatus =
      totalCents > 0 && cashPaymentCents >= totalCents
        ? PreorderDepositStatus.PAID
        : depositRequiredCents <= 0
          ? cashPaymentCents > 0
            ? PreorderDepositStatus.DEPOSIT_PAID
            : PreorderDepositStatus.NOT_REQUIRED
          : cashPaymentCents >= depositRequiredCents
            ? PreorderDepositStatus.DEPOSIT_PAID
            : PreorderDepositStatus.UNPAID;

    const fulfillmentType = input.fulfillmentType ?? FulfillmentType.PREORDER;
    const orderNumber =
      input.orderNumber?.trim().toUpperCase() ||
      generateDocNumber(
        input.orderType === OrderType.CUSTOM ? "CST" : "PRE",
      );
    const autoPlanProduction = input.autoPlanProduction ?? true;

    const created = await this.prismaService.raw.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          organizationId,
          orderNumber,
          channel:
            options?.channel ??
            (options?.isPortalCaller ? OrderChannel.PORTAL : OrderChannel.B2B),
          orderType: input.orderType,
          planningStatus: OrderPlanningStatus.SCHEDULED,
          status: OrderStatus.CONFIRMED,
          locationId: location.id,
          customerId: customer?.id ?? null,
          priceBookId: input.priceBookId ?? null,
          customerSegment: customer?.customerSegment ?? null,
          promoCodes: quote.promoCodes,
          currency: quote.currency,
          subtotalCents,
          discountTotalCents,
          taxCents,
          totalCents,
          paidAmountCents: Math.min(totalCents, cashPaymentCents),
          depositRequiredCents,
          scheduledTargetAt,
          slotWindowStart: slotStart,
          slotWindowEnd: slotEnd,
          autoPlanProduction,
          notes: input.notes?.trim() || null,
          confirmedAt: now,
          confirmedByUserId: options?.isPortalCaller ? null : tenant.userId,
          createdByUserId: options?.isPortalCaller ? null : tenant.userId,
          updatedByUserId: options?.isPortalCaller ? null : tenant.userId,
          lines: {
            create: quote.lines.map((ql, idx) => {
              const rawLine = input.lines[idx]!;
              const evalLine = evaluation.lines[idx]!;
              const orderedBaseQty =
                ql.totalBaseUnits + ql.bonusUnits * ql.unitsPerPack;
              return {
                organizationId,
                itemId: ql.itemId,
                packId: ql.packId,
                servicePlanId: ql.servicePlanId,
                sku: ql.sku,
                name: ql.name,
                description: rawLine.customNotes?.trim() || ql.name,
                unitOfMeasure: ql.unitOfMeasure,
                unitsPerPack: ql.unitsPerPack,
                quantity: ql.quantity,
                fulfilledQty: 0,
                orderedBaseQty,
                reservedBaseQty: 0,
                fulfilledBaseQty: 0,
                productionRequiredBaseQty: evalLine.productionRequiredQty,
                estimatedProductionMinutes: evalLine.estimatedProductionMinutes,
                bonusUnits: ql.bonusUnits,
                isCustom: Boolean(rawLine.isCustom),
                customizationSpecs:
                  rawLine.customizationSpecs === undefined ||
                  rawLine.customizationSpecs === null
                    ? undefined
                    : (rawLine.customizationSpecs as Prisma.InputJsonValue),
                customNotes: rawLine.customNotes?.trim() || null,
                customBomId: evalLine.bomId,
                customRoutingId: evalLine.routingId,
                requestedDueAt: rawLine.requestedDueAt
                  ? new Date(rawLine.requestedDueAt)
                  : scheduledTargetAt,
                requiredSkills: rawLine.requiredSkills ?? [],
                unitPriceCents: ql.effectiveUnitPriceCents,
                discountCents: ql.lineDiscountCents,
                lineTotalCents: ql.finalLineTotalCents,
              };
            }),
          },
        },
        include: { lines: true },
      });

      const stockAlloc = await reserveAvailableOrderStockInTransaction(tx, {
        organizationId,
        orderId: order.id,
      });

      const fulfillmentNumber = generateDocNumber("FUL");
      const deliveryMode =
        fulfillmentType === FulfillmentType.DELIVERY
          ? (input.deliveryMode ??
            fulSettings?.defaultDeliveryMode ??
            DeliveryMode.IN_HOUSE)
          : null;

      const fulfillment = await tx.orderFulfillment.create({
        data: {
          organizationId,
          fulfillmentNumber,
          orderId: order.id,
          locationId: location.id,
          customerId: customer?.id ?? null,
          type: fulfillmentType,
          status: stockAlloc.fullyReserved
            ? FulfillmentStatus.READY
            : FulfillmentStatus.IN_PROGRESS,
          deliveryMode,
          deliveryStage:
            fulfillmentType === FulfillmentType.DELIVERY
              ? DeliveryStage.PENDING_DISPATCH
              : DeliveryStage.NONE,
          trackingCode: generateTrackingCode(),
          stockReserved: stockAlloc.fullyReserved,
          stockDeducted: false,
          scheduledFulfillmentAt: scheduledTargetAt,
          depositRequiredCents,
          depositStatus,
          preparationNotes:
            input.preparationNotes?.trim() || input.notes?.trim() || null,
          pickupInstructions: input.pickupInstructions?.trim() || null,
          deliveryAddressLine1:
            input.deliveryAddressLine1?.trim() ||
            customer?.shippingAddressLine1 ||
            null,
          deliveryAddressLine2:
            input.deliveryAddressLine2?.trim() ||
            customer?.shippingAddressLine2 ||
            null,
          deliveryCity:
            input.deliveryCity?.trim() || customer?.shippingCity || null,
          deliveryState:
            input.deliveryState?.trim() || customer?.shippingState || null,
          deliveryPostalCode:
            input.deliveryPostalCode?.trim() ||
            customer?.shippingPostalCode ||
            null,
          deliveryCountry:
            input.deliveryCountry?.trim() || customer?.shippingCountry || null,
          deliveryInstructions: input.deliveryInstructions?.trim() || null,
          deliveryWindowStart:
            fulfillmentType === FulfillmentType.DELIVERY ? slotStart : null,
          deliveryWindowEnd:
            fulfillmentType === FulfillmentType.DELIVERY ? slotEnd : null,
          pickupWindowStart:
            fulfillmentType === FulfillmentType.PICKUP ? slotStart : null,
          pickupWindowEnd:
            fulfillmentType === FulfillmentType.PICKUP ? slotEnd : null,
          readyAt: stockAlloc.fullyReserved ? now : null,
          confirmedAt: now,
          confirmedByUserId: options?.isPortalCaller ? null : tenant.userId,
          createdByUserId: options?.isPortalCaller ? null : tenant.userId,
          updatedByUserId: options?.isPortalCaller ? null : tenant.userId,
        },
      });

      const capacityReservation = await this.validateAndClaimSlotInTx(
        tx,
        tenant,
        {
          orderId: order.id,
          orderFulfillmentId: fulfillment.id,
          locationId: location.id,
          orderType: input.orderType,
          slotStart,
          slotEnd,
          unitsCount: evaluation.summary.totalRequestedBaseUnits,
          productionMinutes:
            evaluation.summary.totalEstimatedProductionMinutes,
          overrideCapacity: input.overrideCapacity,
          overrideReason: input.overrideReason,
          isPortalCaller: options?.isPortalCaller,
          now,
        },
      );

      // Spawn linked Make-to-Order ProductionBatches for custom or shortfall lines
      const createdBatches: Array<{
        id: string;
        batchNumber: string;
        hasOperations: boolean;
        requiredSkills: string[];
      }> = [];

      if (autoPlanProduction) {
        for (const alloc of stockAlloc.lineAllocations) {
          if (alloc.shortfallBaseQty <= 0 && !alloc.isCustom) {
            continue;
          }
          const orderLine = order.lines.find((l) => l.id === alloc.orderLineId);
          if (!orderLine) continue;
          const buildQty = Math.max(
            1,
            alloc.shortfallBaseQty > 0
              ? alloc.shortfallBaseQty
              : orderLine.orderedBaseQty,
          );

          const batch = await this.createMakeToOrderBatchInTx(tx, tenant, {
            orderId: order.id,
            orderNumber: order.orderNumber,
            orderLineId: orderLine.id,
            orderFulfillmentId: fulfillment.id,
            locationId: location.id,
            outputItemId: orderLine.itemId,
            sku: orderLine.sku,
            name: orderLine.name,
            plannedOutputQty: buildQty,
            bomId: orderLine.customBomId,
            routingId: orderLine.customRoutingId,
            priority: input.priority ?? ProductionPriority.NORMAL,
            scheduledStartAt: slotStart,
            notes: orderLine.customNotes,
            customizationSpecs: orderLine.customizationSpecs,
            isPortalCaller: options?.isPortalCaller,
          });

          createdBatches.push({
            id: batch.id,
            batchNumber: batch.batchNumber,
            hasOperations: batch.operations.length > 0,
            requiredSkills: orderLine.requiredSkills,
          });
        }
      }

      const nextPlanningStatus =
        createdBatches.length > 0
          ? OrderPlanningStatus.IN_PRODUCTION
          : stockAlloc.fullyReserved
            ? OrderPlanningStatus.READY
            : OrderPlanningStatus.PENDING_REVIEW;

      await tx.order.update({
        where: { id: order.id },
        data: { planningStatus: nextPlanningStatus },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: options?.isPortalCaller ? null : tenant.userId,
          action: "order_planning.custom_preorder_created",
          resourceType: "Order",
          resourceId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            orderType: input.orderType,
            planningStatus: nextPlanningStatus,
            fulfillmentId: fulfillment.id,
            capacityReservationId: capacityReservation.id,
            createdBatchIds: createdBatches.map((b) => b.id),
            channel: options?.isPortalCaller ? "PORTAL" : "B2B",
            ...(options?.isPortalCaller
              ? {
                  customerId: customer?.id ?? null,
                  customerAccountId: options.customerAccountId ?? tenant.userId,
                }
              : {}),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        orderId: order.id,
        fulfillmentId: fulfillment.id,
        createdBatches,
      };
    });

    let postTxActorTenant = tenant;
    if (options?.isPortalCaller) {
      const ownerMember = this.prismaService.raw.member
        ? await this.prismaService.raw.member.findFirst({
            where: { organizationId },
            orderBy: { createdAt: "asc" },
            select: { userId: true },
          })
        : null;
      postTxActorTenant = {
        ...tenant,
        userId: ownerMember?.userId ?? (null as unknown as string),
      };
    }

    // Post-transaction scheduling with load-balanced operator assignment
    for (const cb of created.createdBatches) {
      if (cb.hasOperations) {
        try {
          await this.executionService.scheduleBatch(
            postTxActorTenant,
            cb.id,
            {
              startAt: slotStart.toISOString(),
              autoAssignOperators: input.autoAssignOperators ?? true,
              createWorkItems: true,
              requiredSkills: cb.requiredSkills,
            },
            ipAddress,
          );
        } catch {
          // Batch remains PLANNED for manual scheduling if routing lacks shifts
        }
      }
    }

    const shouldCreateJob =
      input.createPrepJob ??
      Boolean(fulSettings?.autoConvertPreordersToJobs) ??
      false;
    if (shouldCreateJob) {
      const leadMinutes = fulSettings?.defaultJobLeadMinutes ?? 120;
      const targetDueAt = new Date(
        scheduledTargetAt.getTime() - leadMinutes * 60_000,
      );
      let assigneeStaffId = fulSettings?.defaultJobAssigneeStaffId ?? null;
      if (!assigneeStaffId && (input.autoAssignOperators ?? true)) {
        const overview = await this.getWorkloadOverview(tenant, {
          locationId: location.id,
          requiredSkills: input.lines.flatMap((l) => l.requiredSkills ?? []),
        });
        const best = overview.staff.find(
          (s) => s.matchesRequiredSkills && !s.overloaded,
        );
        if (best) {
          assigneeStaffId = best.staffId;
        }
      }

      try {
        await this.staffJobsService.convertFulfillmentToJob(
          postTxActorTenant,
          created.fulfillmentId,
          {
            assignedStaffId: assigneeStaffId,
            targetDueAt: targetDueAt.toISOString(),
          },
          ipAddress,
        );
      } catch {
        // Non-blocking job creation when staff assignment is deferred
      }
    }

    this.analyticsService.captureDomainEvent({
      event: "order_planning.custom_preorder_created",
      distinctId: options?.isPortalCaller
        ? `customer:${customer?.id ?? tenant.userId}`
        : tenant.userId,
      organizationId,
      properties: {
        order_id: created.orderId,
        order_type: input.orderType,
        batch_count: created.createdBatches.length,
        channel: options?.isPortalCaller ? "PORTAL" : "B2B",
      },
    });

    return this.getOrderTrackingTimeline(tenant, created.orderId, {
      ...(options?.isPortalCaller && customer?.id
        ? { restrictCustomerId: customer.id }
        : {}),
    });
  }

  async planExistingOrder(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: PlanExistingOrderInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const planned = await this.prismaService.raw.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          location: true,
          lines: { include: { item: true } },
          fulfillment: true,
          productionBatches: {
            where: { status: { not: ProductionBatchStatus.CANCELLED } },
            select: { id: true, orderLineId: true },
          },
        },
      });

      if (!order) {
        throw new NotFoundException("Order was not found.");
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException("Cannot plan a cancelled order.");
      }

      const now = new Date();
      const policy = await this.resolveEffectivePolicy(tx, {
        organizationId,
        locationId: order.locationId,
        orderType: order.orderType,
      });

      const slotStart = input.slotWindowStart
        ? new Date(input.slotWindowStart)
        : (order.slotWindowStart ??
          new Date(
            now.getTime() + Math.max(60, policy.minLeadTimeMinutes) * 60_000,
          ));
      const slotEnd = input.slotWindowEnd
        ? new Date(input.slotWindowEnd)
        : (order.slotWindowEnd ??
          new Date(slotStart.getTime() + policy.slotIntervalMinutes * 60_000));
      const scheduledTargetAt = input.scheduledTargetAt
        ? new Date(input.scheduledTargetAt)
        : (order.scheduledTargetAt ?? slotEnd);

      const alloc =
        input.reserveAvailableStock !== false
          ? await reserveAvailableOrderStockInTransaction(tx, {
              organizationId,
              orderId: order.id,
            })
          : {
              fullyReserved: false,
              reservedAny: false,
              lineAllocations: order.lines.map((l) => ({
                orderLineId: l.id,
                itemId: l.itemId,
                sku: l.sku,
                isCustom: l.isCustom,
                requestedBaseQty: l.orderedBaseQty,
                reservedNowBaseQty: 0,
                totalReservedBaseQty: l.reservedBaseQty,
                shortfallBaseQty: Math.max(
                  0,
                  l.orderedBaseQty - l.fulfilledBaseQty - l.reservedBaseQty,
                ),
              })),
            };

      const fulfillment =
        order.fulfillment ??
        (await tx.orderFulfillment.create({
          data: {
            organizationId,
            fulfillmentNumber: generateDocNumber("FUL"),
            orderId: order.id,
            locationId: order.locationId,
            customerId: order.customerId,
            type: FulfillmentType.PREORDER,
            status: alloc.fullyReserved
              ? FulfillmentStatus.READY
              : FulfillmentStatus.IN_PROGRESS,
            deliveryStage: DeliveryStage.NONE,
            trackingCode: generateTrackingCode(),
            stockReserved: alloc.fullyReserved,
            scheduledFulfillmentAt: scheduledTargetAt,
            confirmedAt: now,
            confirmedByUserId: tenant.userId,
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
          },
        }));

      await releaseOrderCapacityReservationsInTx(tx, {
        organizationId,
        orderId: order.id,
        now,
      });

      const totalUnits = order.lines.reduce((s, l) => s + l.orderedBaseQty, 0);
      const totalMins = order.lines.reduce(
        (s, l) => s + l.estimatedProductionMinutes,
        0,
      );

      await this.validateAndClaimSlotInTx(tx, tenant, {
        orderId: order.id,
        orderFulfillmentId: fulfillment.id,
        locationId: order.locationId,
        orderType: order.orderType,
        slotStart,
        slotEnd,
        unitsCount: totalUnits,
        productionMinutes: totalMins,
        overrideCapacity: input.overrideCapacity,
        overrideReason: input.overrideReason,
        now,
      });

      const existingBatchLineIds = new Set(
        order.productionBatches
          .map((b) => b.orderLineId)
          .filter((id): id is string => Boolean(id)),
      );

      const createdBatches: Array<{
        id: string;
        hasOperations: boolean;
        requiredSkills: string[];
      }> = [];

      for (const a of alloc.lineAllocations) {
        if (existingBatchLineIds.has(a.orderLineId)) continue;
        if (a.shortfallBaseQty <= 0 && !a.isCustom) continue;
        const line = order.lines.find((l) => l.id === a.orderLineId);
        if (!line) continue;

        const qty = Math.max(
          1,
          a.shortfallBaseQty > 0 ? a.shortfallBaseQty : line.orderedBaseQty,
        );
        const batch = await this.createMakeToOrderBatchInTx(tx, tenant, {
          orderId: order.id,
          orderNumber: order.orderNumber,
          orderLineId: line.id,
          orderFulfillmentId: fulfillment.id,
          locationId: order.locationId,
          outputItemId: line.itemId,
          sku: line.sku,
          name: line.name,
          plannedOutputQty: qty,
          bomId: line.customBomId,
          routingId: line.customRoutingId,
          priority: input.priority ?? ProductionPriority.NORMAL,
          scheduledStartAt: slotStart,
          notes: line.customNotes,
          customizationSpecs: line.customizationSpecs,
        });
        createdBatches.push({
          id: batch.id,
          hasOperations: batch.operations.length > 0,
          requiredSkills: line.requiredSkills,
        });
      }

      const hasAnyBatches =
        order.productionBatches.length + createdBatches.length > 0;
      await tx.order.update({
        where: { id: order.id },
        data: {
          planningStatus: hasAnyBatches
            ? OrderPlanningStatus.IN_PRODUCTION
            : alloc.fullyReserved
              ? OrderPlanningStatus.READY
              : OrderPlanningStatus.SCHEDULED,
          scheduledTargetAt,
          slotWindowStart: slotStart,
          slotWindowEnd: slotEnd,
          autoPlanProduction: true,
          updatedByUserId: tenant.userId,
        },
      });

      return {
        orderId: order.id,
        fulfillmentId: fulfillment.id,
        slotStart,
        createdBatches,
      };
    });

    for (const cb of planned.createdBatches) {
      if (cb.hasOperations) {
        try {
          await this.executionService.scheduleBatch(
            tenant,
            cb.id,
            {
              startAt: planned.slotStart.toISOString(),
              autoAssignOperators: input.autoAssignOperators ?? true,
              createWorkItems: true,
              requiredSkills: cb.requiredSkills,
            },
            ipAddress,
          );
        } catch {
          // Keep batch planned
        }
      }
    }

    if (input.createPrepJob) {
      try {
        await this.staffJobsService.convertFulfillmentToJob(
          tenant,
          planned.fulfillmentId,
          {},
          ipAddress,
        );
      } catch {
        // Ignore if already has active prep job
      }
    }

    return this.getOrderTrackingTimeline(tenant, planned.orderId);
  }

  async rescheduleOrderSlot(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: RescheduleOrderSlotInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          lines: true,
          fulfillment: true,
        },
      });
      if (!order) {
        throw new NotFoundException("Order was not found.");
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException("Cannot reschedule a cancelled order.");
      }

      const now = new Date();
      const policy = await this.resolveEffectivePolicy(tx, {
        organizationId,
        locationId: order.locationId,
        orderType: order.orderType,
      });

      const slotStart = new Date(input.slotWindowStart);
      const slotEnd = input.slotWindowEnd
        ? new Date(input.slotWindowEnd)
        : new Date(slotStart.getTime() + policy.slotIntervalMinutes * 60_000);
      const scheduledTargetAt = input.scheduledTargetAt
        ? new Date(input.scheduledTargetAt)
        : slotEnd;

      await releaseOrderCapacityReservationsInTx(tx, {
        organizationId,
        orderId: order.id,
        now,
      });

      const totalUnits = order.lines.reduce((s, l) => s + l.orderedBaseQty, 0);
      const totalMins = order.lines.reduce(
        (s, l) => s + l.estimatedProductionMinutes,
        0,
      );

      await this.validateAndClaimSlotInTx(tx, tenant, {
        orderId: order.id,
        orderFulfillmentId: order.fulfillment?.id ?? null,
        locationId: order.locationId,
        orderType: order.orderType,
        slotStart,
        slotEnd,
        unitsCount: totalUnits,
        productionMinutes: totalMins,
        overrideCapacity: input.overrideCapacity,
        overrideReason: input.overrideReason,
        now,
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          slotWindowStart: slotStart,
          slotWindowEnd: slotEnd,
          scheduledTargetAt,
          updatedByUserId: tenant.userId,
        },
      });

      if (order.fulfillment) {
        await tx.orderFulfillment.update({
          where: { id: order.fulfillment.id },
          data: {
            scheduledFulfillmentAt: scheduledTargetAt,
            ...(order.fulfillment.type === FulfillmentType.DELIVERY
              ? {
                  deliveryWindowStart: slotStart,
                  deliveryWindowEnd: slotEnd,
                }
              : {}),
            ...(order.fulfillment.type === FulfillmentType.PICKUP
              ? {
                  pickupWindowStart: slotStart,
                  pickupWindowEnd: slotEnd,
                }
              : {}),
            updatedByUserId: tenant.userId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "order_planning.slot_rescheduled",
          resourceType: "Order",
          resourceId: order.id,
          metadata: {
            slotStart: slotStart.toISOString(),
            slotEnd: slotEnd.toISOString(),
            scheduledTargetAt: scheduledTargetAt.toISOString(),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getOrderTrackingTimeline(tenant, orderId);
  }

  async cancelOrderPlanning(
    tenant: AuthenticatedOrganization,
    orderId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          fulfillment: true,
          productionBatches: {
            where: {
              status: {
                in: [
                  ProductionBatchStatus.PLANNED,
                  ProductionBatchStatus.RELEASED,
                ],
              },
            },
            include: {
              _count: { select: { consumptions: true, timeLogs: true } },
            },
          },
        },
      });
      if (!order) {
        throw new NotFoundException("Order was not found.");
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException("Order is already cancelled.");
      }

      const now = new Date();
      await releaseOrderStockInTransaction(tx, { organizationId, orderId });
      await releaseOrderCapacityReservationsInTx(tx, {
        organizationId,
        orderId,
        now,
      });

      for (const batch of order.productionBatches) {
        if (batch._count.consumptions === 0 && batch._count.timeLogs === 0) {
          await tx.productionBatch.update({
            where: { id: batch.id },
            data: {
              status: ProductionBatchStatus.CANCELLED,
              cancelledAt: now,
              updatedByUserId: tenant.userId,
            },
          });
        }
      }

      if (tx.staffJob) {
        await tx.staffJob.updateMany({
          where: {
            organizationId,
            orderId: order.id,
            status: { in: [StaffJobStatus.ASSIGNED, StaffJobStatus.IN_PROGRESS] },
          },
          data: {
            status: StaffJobStatus.CANCELLED,
            cancelledAt: now,
            updatedByUserId: tenant.userId,
          },
        });
      }

      if (tx.workItem) {
        await tx.workItem.updateMany({
          where: {
            organizationId,
            orderId: order.id,
            status: {
              in: [
                WorkItemStatus.BACKLOG,
                WorkItemStatus.TODO,
                WorkItemStatus.IN_PROGRESS,
                WorkItemStatus.BLOCKED,
              ],
            },
          },
          data: {
            status: WorkItemStatus.CANCELLED,
            cancelledAt: now,
          },
        });
      }

      if (
        order.fulfillment &&
        order.fulfillment.status !== FulfillmentStatus.COMPLETED &&
        order.fulfillment.status !== FulfillmentStatus.CANCELLED
      ) {
        await tx.orderFulfillment.update({
          where: { id: order.fulfillment.id },
          data: {
            status: FulfillmentStatus.CANCELLED,
            stockReserved: false,
            cancelledAt: now,
            cancelReason: reason?.trim() || "Order planning cancelled",
            updatedByUserId: tenant.userId,
          },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          planningStatus: OrderPlanningStatus.CANCELLED,
          cancelledAt: now,
          cancelReason: reason?.trim() || null,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "order_planning.order_cancelled",
          resourceType: "Order",
          resourceId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            reason: reason?.trim() || null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getOrderTrackingTimeline(tenant, orderId);
  }

  // ==========================================
  // Workforce Load Management & Balancing
  // ==========================================

  async getWorkloadOverview(
    tenant: AuthenticatedOrganization,
    query: WorkloadOverviewQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const now = new Date();
    const from = query.from ? new Date(query.from) : new Date(now.getTime() - 3_600_000);
    const to = query.to ? new Date(query.to) : new Date(now.getTime() + 7 * 86_400_000);
    const reqSkills = query.requiredSkills ?? [];

    const policy = query.locationId
      ? await this.resolveEffectivePolicy(this.prismaService.raw, {
          organizationId,
          locationId: query.locationId,
          workCenterId: query.workCenterId ?? null,
        })
      : DEFAULT_POLICY_SPEC;

    const [staffProfiles, shifts, timeOffs, workItems, operations, staffJobs] =
      await Promise.all([
        this.prismaService.raw.staffProfile.findMany({
          where: {
            organizationId,
            status: StaffStatus.ACTIVE,
            ...(query.locationId ? { locationId: query.locationId } : {}),
          },
          select: {
            id: true,
            displayName: true,
            employeeCode: true,
            skills: true,
          },
          orderBy: { displayName: "asc" },
        }),
        this.prismaService.raw.staffShift
          ? this.prismaService.raw.staffShift.findMany({
              where: {
                organizationId,
                status: {
                  in: [
                    StaffShiftStatus.PUBLISHED,
                    StaffShiftStatus.CLAIMED,
                    StaffShiftStatus.IN_PROGRESS,
                  ],
                },
                staffId: { not: null },
                endAt: { gte: from },
                startAt: { lte: to },
                ...(query.locationId
                  ? {
                      OR: [{ locationId: query.locationId }, { locationId: null }],
                    }
                  : {}),
                ...(query.workCenterId
                  ? {
                      AND: [
                        {
                          OR: [
                            { workCenterId: query.workCenterId },
                            { workCenterId: null },
                          ],
                        },
                      ],
                    }
                  : {}),
              },
              select: {
                id: true,
                staffId: true,
                startAt: true,
                endAt: true,
                plannedWorkMinutes: true,
                plannedBreakMinutes: true,
              },
            })
          : Promise.resolve([]),
        this.prismaService.raw.timeOffRequest
          ? this.prismaService.raw.timeOffRequest.findMany({
              where: {
                organizationId,
                status: TimeOffStatus.APPROVED,
                endAt: { gte: from },
                startAt: { lte: to },
              },
              select: {
                staffId: true,
                startAt: true,
                endAt: true,
              },
            })
          : Promise.resolve([]),
        this.prismaService.raw.workItem
          ? this.prismaService.raw.workItem.findMany({
              where: {
                organizationId,
                assignedStaffId: { not: null },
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
              select: {
                id: true,
                assignedStaffId: true,
                estimatedMinutes: true,
                productionOperationId: true,
                staffJobId: true,
              },
            })
          : Promise.resolve([]),
        this.prismaService.raw.productionOperation
          ? this.prismaService.raw.productionOperation.findMany({
              where: {
                organizationId,
                assignedStaffId: { not: null },
                status: {
                  in: [
                    ProductionOperationStatus.PENDING,
                    ProductionOperationStatus.READY,
                    ProductionOperationStatus.IN_PROGRESS,
                    ProductionOperationStatus.PAUSED,
                  ],
                },
              },
              select: {
                id: true,
                assignedStaffId: true,
                plannedSetupMinutes: true,
                plannedRunMinutes: true,
              },
            })
          : Promise.resolve([]),
        this.prismaService.raw.staffJob
          ? this.prismaService.raw.staffJob.findMany({
              where: {
                organizationId,
                assignedStaffId: { not: null },
                status: {
                  in: [StaffJobStatus.ASSIGNED, StaffJobStatus.IN_PROGRESS],
                },
              },
              select: {
                id: true,
                assignedStaffId: true,
              },
            })
          : Promise.resolve([]),
      ]);

    const workItemOpIds = new Set(
      workItems
        .map((w) => w.productionOperationId)
        .filter((id): id is string => Boolean(id)),
    );
    const workItemJobIds = new Set(
      workItems
        .map((w) => w.staffJobId)
        .filter((id): id is string => Boolean(id)),
    );

    const summaries: StaffWorkloadSummary[] = staffProfiles.map((sp) => {
      const spShifts = shifts.filter((sh) => sh.staffId === sp.id);
      const spTimeOffs = timeOffs.filter((to) => to.staffId === sp.id);

      let grossShiftMinutes = 0;
      let timeOffMinutes = 0;
      for (const sh of spShifts) {
        const dur =
          sh.plannedWorkMinutes > 0
            ? sh.plannedWorkMinutes
            : Math.max(
                0,
                Math.round(
                  (sh.endAt.getTime() - sh.startAt.getTime()) / 60_000,
                ) - (sh.plannedBreakMinutes ?? 0),
              );
        grossShiftMinutes += dur;
        for (const to of spTimeOffs) {
          timeOffMinutes += computeOverlapMinutes(
            sh.startAt,
            sh.endAt,
            to.startAt,
            to.endAt,
          );
        }
      }
      const netShiftMinutes = Math.max(0, grossShiftMinutes - timeOffMinutes);

      const assignedWorkItemMinutes = workItems
        .filter((w) => w.assignedStaffId === sp.id)
        .reduce((s, w) => s + Math.max(0, w.estimatedMinutes ?? 0), 0);

      const assignedOperationMinutes = operations
        .filter(
          (op) =>
            op.assignedStaffId === sp.id && !workItemOpIds.has(op.id),
        )
        .reduce(
          (s, op) =>
            s + Math.max(0, op.plannedSetupMinutes + op.plannedRunMinutes),
          0,
        );

      const unlinkedJobs = staffJobs.filter(
        (j) => j.assignedStaffId === sp.id && !workItemJobIds.has(j.id),
      );
      const assignedJobEstimatedMinutes = unlinkedJobs.length * 60;

      const totalAssignedMinutes =
        assignedWorkItemMinutes +
        assignedOperationMinutes +
        assignedJobEstimatedMinutes;

      const utilizationPct =
        netShiftMinutes > 0
          ? Math.round((totalAssignedMinutes / netShiftMinutes) * 100)
          : totalAssignedMinutes > 0
            ? 100
            : 0;

      const maxCapMins = Math.floor(
        (netShiftMinutes * policy.maxStaffUtilizationPct) / 100,
      );
      const remainingMinutes = Math.max(0, maxCapMins - totalAssignedMinutes);
      const matchesRequiredSkills =
        reqSkills.length === 0 ||
        reqSkills.every((sk) => sp.skills.includes(sk));

      return {
        staffId: sp.id,
        displayName: sp.displayName,
        employeeCode: sp.employeeCode,
        skills: sp.skills,
        matchesRequiredSkills,
        shiftCount: spShifts.length,
        grossShiftMinutes,
        timeOffMinutes,
        netShiftMinutes,
        assignedWorkItemMinutes,
        assignedOperationMinutes,
        assignedJobCount: staffJobs.filter((j) => j.assignedStaffId === sp.id)
          .length,
        assignedJobEstimatedMinutes,
        totalAssignedMinutes,
        remainingMinutes,
        utilizationPct,
        overloaded:
          (netShiftMinutes > 0 &&
            utilizationPct >= policy.maxStaffUtilizationPct) ||
          (spShifts.length === 0 && totalAssignedMinutes > 0),
      };
    });

    summaries.sort((a, b) => {
      if (a.matchesRequiredSkills !== b.matchesRequiredSkills) {
        return a.matchesRequiredSkills ? -1 : 1;
      }
      if (a.overloaded !== b.overloaded) {
        return a.overloaded ? 1 : -1;
      }
      if (a.utilizationPct !== b.utilizationPct) {
        return a.utilizationPct - b.utilizationPct;
      }
      return b.remainingMinutes - a.remainingMinutes;
    });

    return {
      organizationId,
      window: { from: from.toISOString(), to: to.toISOString() },
      maxStaffUtilizationPct: policy.maxStaffUtilizationPct,
      staff: summaries,
    };
  }

  async suggestAndAssignStaffLoad(
    tenant: AuthenticatedOrganization,
    input: AssignBalancedLoadInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const reqSkills = input.requiredSkills ?? [];
    const maxUtil = Math.min(200, Math.max(10, input.maxUtilizationPct ?? 90));

    const overview = await this.getWorkloadOverview(tenant, {
      locationId: input.locationId,
      workCenterId: input.workCenterId,
      requiredSkills: reqSkills,
    });

    // Build candidate pool
    const candidates = overview.staff.filter((s) => s.matchesRequiredSkills);
    if (candidates.length === 0) {
      throw new BadRequestException(
        "No active staff profiles match the required skills.",
      );
    }

    const simulatedMins = new Map<string, number>(
      candidates.map((c) => [c.staffId, c.totalAssignedMinutes]),
    );
    const capByStaff = new Map<string, number>(
      candidates.map((c) => [
        c.staffId,
        c.netShiftMinutes > 0 ? c.netShiftMinutes : 480,
      ]),
    );

    const pickBestStaff = (taskMinutes: number) => {
      if (input.preferredStaffId) {
        const chosen = candidates.find(
          (c) => c.staffId === input.preferredStaffId,
        );
        if (!chosen) {
          throw new BadRequestException(
            "Preferred staff member is either inactive or lacks required skills.",
          );
        }
        const curMins = simulatedMins.get(chosen.staffId) ?? 0;
        const capMins = capByStaff.get(chosen.staffId) ?? 480;
        const nextPct = Math.round(((curMins + taskMinutes) / capMins) * 100);
        if (nextPct > maxUtil) {
          if (!input.overrideCapacity) {
            throw new ConflictException(
              `Staff member "${chosen.displayName}" would reach ${nextPct}% utilization (limit: ${maxUtil}%). Pass overrideCapacity: true to force assignment.`,
            );
          }
          this.assertCanOverrideCapacity(tenant);
          if (!input.overrideReason || input.overrideReason.trim().length < 3) {
            throw new BadRequestException(
              "overrideReason is required when overriding staff utilization limit.",
            );
          }
        }
        simulatedMins.set(chosen.staffId, curMins + taskMinutes);
        return { staff: chosen, projectedUtilizationPct: nextPct };
      }

      const sorted = [...candidates].sort((a, b) => {
        const pctA =
          ((simulatedMins.get(a.staffId) ?? 0) + taskMinutes) /
          Math.max(1, capByStaff.get(a.staffId) ?? 480);
        const pctB =
          ((simulatedMins.get(b.staffId) ?? 0) + taskMinutes) /
          Math.max(1, capByStaff.get(b.staffId) ?? 480);
        return pctA - pctB;
      });

      const best = sorted[0]!;
      const curMins = simulatedMins.get(best.staffId) ?? 0;
      const capMins = capByStaff.get(best.staffId) ?? 480;
      const nextPct = Math.round(((curMins + taskMinutes) / capMins) * 100);
      if (nextPct > maxUtil && !input.overrideCapacity) {
        throw new ConflictException(
          `All qualified staff exceed ${maxUtil}% utilization (lowest candidate "${best.displayName}" at ${nextPct}%).`,
        );
      }
      if (nextPct > maxUtil && input.overrideCapacity) {
        this.assertCanOverrideCapacity(tenant);
        if (!input.overrideReason || input.overrideReason.trim().length < 3) {
          throw new BadRequestException(
            "overrideReason is required when overriding staff utilization limit.",
          );
        }
      }
      simulatedMins.set(best.staffId, curMins + taskMinutes);
      return { staff: best, projectedUtilizationPct: nextPct };
    };

    return this.prismaService.raw.$transaction(async (tx) => {
      const assignments: Array<{
        targetType: "ProductionOperation" | "StaffJob" | "WorkItem";
        targetId: string;
        assignedStaffId: string;
        assignedStaffName: string;
        projectedUtilizationPct: number;
      }> = [];

      // Assign operations
      const targetOps =
        input.operationIds && input.operationIds.length > 0
          ? await tx.productionOperation.findMany({
              where: { id: { in: input.operationIds }, organizationId },
            })
          : input.orderId
            ? await tx.productionOperation.findMany({
                where: {
                  organizationId,
                  productionBatch: { orderId: input.orderId },
                  assignedStaffId: null,
                  status: {
                    in: [
                      ProductionOperationStatus.PENDING,
                      ProductionOperationStatus.READY,
                    ],
                  },
                },
              })
            : [];

      for (const op of targetOps) {
        const mins = Math.max(
          1,
          op.plannedSetupMinutes + op.plannedRunMinutes,
        );
        const picked = pickBestStaff(mins);
        await tx.productionOperation.update({
          where: { id: op.id },
          data: { assignedStaffId: picked.staff.staffId },
        });
        if (tx.workItem) {
          await tx.workItem.updateMany({
            where: { organizationId, productionOperationId: op.id },
            data: {
              assignedStaffId: picked.staff.staffId,
              assignedByUserId: tenant.userId,
            },
          });
        }
        assignments.push({
          targetType: "ProductionOperation",
          targetId: op.id,
          assignedStaffId: picked.staff.staffId,
          assignedStaffName: picked.staff.displayName,
          projectedUtilizationPct: picked.projectedUtilizationPct,
        });
      }

      // Assign staff jobs
      const targetJobs =
        input.staffJobIds && input.staffJobIds.length > 0
          ? await tx.staffJob.findMany({
              where: { id: { in: input.staffJobIds }, organizationId },
            })
          : input.orderId
            ? await tx.staffJob.findMany({
                where: {
                  organizationId,
                  orderId: input.orderId,
                  assignedStaffId: null,
                  status: StaffJobStatus.ASSIGNED,
                },
              })
            : [];

      for (const job of targetJobs) {
        const picked = pickBestStaff(60);
        await tx.staffJob.update({
          where: { id: job.id },
          data: {
            assignedStaffId: picked.staff.staffId,
            updatedByUserId: tenant.userId,
          },
        });
        assignments.push({
          targetType: "StaffJob",
          targetId: job.id,
          assignedStaffId: picked.staff.staffId,
          assignedStaffName: picked.staff.displayName,
          projectedUtilizationPct: picked.projectedUtilizationPct,
        });
      }

      // Assign standalone work items
      if (input.workItemIds && input.workItemIds.length > 0 && tx.workItem) {
        const targetWis = await tx.workItem.findMany({
          where: { id: { in: input.workItemIds }, organizationId },
        });
        for (const wi of targetWis) {
          const picked = pickBestStaff(Math.max(15, wi.estimatedMinutes));
          await tx.workItem.update({
            where: { id: wi.id },
            data: {
              assignedStaffId: picked.staff.staffId,
              assignedByUserId: tenant.userId,
            },
          });
          assignments.push({
            targetType: "WorkItem",
            targetId: wi.id,
            assignedStaffId: picked.staff.staffId,
            assignedStaffName: picked.staff.displayName,
            projectedUtilizationPct: picked.projectedUtilizationPct,
          });
        }
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId:
            tenant.isServicePrincipal ||
            !tenant.userId ||
            tenant.userId.startsWith("service:") ||
            tenant.userId.startsWith("device:")
              ? null
              : tenant.userId,
          action: "order_planning.workload_assigned",
          resourceType: "Order",
          resourceId: input.orderId ?? "WORKLOAD_BALANCE",
          metadata: {
            assignedCount: assignments.length,
            overrideCapacity: Boolean(input.overrideCapacity),
            ...(input.overrideReason ? { overrideReason: input.overrideReason } : {}),
            assignments,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        organizationId,
        assignedCount: assignments.length,
        assignments,
      };
    });
  }

  // ==========================================
  // Unified Tracking & Timeline
  // ==========================================

  async getOrderTrackingTimeline(
    tenant: AuthenticatedOrganization,
    orderId: string,
    options?: { restrictCustomerId?: string },
  ): Promise<UnifiedOrderTrackingResponse> {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const order = await this.prismaService.raw.order.findFirst({
      where: {
        id: orderId,
        organizationId,
        ...(options?.restrictCustomerId
          ? { customerId: options.restrictCustomerId }
          : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true } },
        customer: { select: { id: true, code: true, name: true } },
        lines: { orderBy: { createdAt: "asc" } },
        capacityReservations: {
          orderBy: { createdAt: "desc" },
        },
        productionBatches: {
          include: {
            operations: {
              select: { id: true, status: true },
            },
          },
          orderBy: { createdAt: "asc" },
        },
        fulfillment: {
          include: {
            staffJobs: {
              include: {
                assignedStaff: {
                  select: { id: true, displayName: true },
                },
              },
              orderBy: { createdAt: "asc" },
            },
            _count: {
              select: { notifications: true },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order was not found.");
    }

    const mappedBatches = order.productionBatches.map((b) => {
      const opsCount = b.operations.length;
      const doneOps = b.operations.filter(
        (op) => op.status === ProductionOperationStatus.COMPLETED,
      ).length;
      let progressPct = 0;
      if (b.status === ProductionBatchStatus.COMPLETED || b.status === ProductionBatchStatus.CLOSED) {
        progressPct = 100;
      } else if (opsCount > 0) {
        progressPct = Math.round((doneOps / opsCount) * 100);
      } else if (b.status === ProductionBatchStatus.IN_PROGRESS) {
        progressPct = 50;
      } else if (b.status === ProductionBatchStatus.RELEASED) {
        progressPct = 15;
      }

      return {
        id: b.id,
        batchNumber: b.batchNumber,
        status: b.status,
        qcStatus: b.qcStatus,
        plannedOutputQty: b.plannedOutputQty,
        actualOutputQty: b.actualOutputQty,
        scheduledStartAt: b.scheduledStartAt,
        scheduledEndAt: b.scheduledEndAt,
        completedAt: b.completedAt,
        qcReleasedAt: b.qcReleasedAt,
        progressPct,
        operationsCount: opsCount,
        completedOperationsCount: doneOps,
      };
    });

    const totalBatches = mappedBatches.length;
    const completedBatches = mappedBatches.filter(
      (b) =>
        (b.status === ProductionBatchStatus.COMPLETED ||
          b.status === ProductionBatchStatus.CLOSED) &&
        b.qcStatus !== ProductionQcStatus.PENDING &&
        b.qcStatus !== ProductionQcStatus.FAILED,
    ).length;
    const qcHoldBatches = mappedBatches.filter(
      (b) => b.status === ProductionBatchStatus.QC_HOLD,
    ).length;
    const overallProgressPct =
      totalBatches > 0
        ? Math.round(
            mappedBatches.reduce((s, b) => s + b.progressPct, 0) / totalBatches,
          )
        : order.planningStatus === OrderPlanningStatus.READY ||
            order.status === OrderStatus.FULFILLED ||
            order.status === OrderStatus.COMPLETED
          ? 100
          : 0;

    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        channel: order.channel,
        orderType: order.orderType,
        planningStatus: order.planningStatus,
        status: order.status,
        currency: order.currency,
        totalCents: order.totalCents,
        paidAmountCents: order.paidAmountCents,
        depositRequiredCents: order.depositRequiredCents,
        scheduledTargetAt: order.scheduledTargetAt,
        slotWindowStart: order.slotWindowStart,
        slotWindowEnd: order.slotWindowEnd,
        location: order.location,
        customer: order.customer,
      },
      lines: order.lines.map((l) => ({
        id: l.id,
        sku: l.sku,
        name: l.name,
        isCustom: l.isCustom,
        customizationSpecs: l.customizationSpecs,
        customNotes: l.customNotes,
        quantity: l.quantity,
        orderedBaseQty: l.orderedBaseQty,
        reservedBaseQty: l.reservedBaseQty,
        fulfilledBaseQty: l.fulfilledBaseQty,
        productionRequiredBaseQty: l.productionRequiredBaseQty,
        estimatedProductionMinutes: l.estimatedProductionMinutes,
        requestedDueAt: l.requestedDueAt,
      })),
      capacityReservations: order.capacityReservations.map((r) => ({
        id: r.id,
        status: r.status,
        slotStart: r.slotStart,
        slotEnd: r.slotEnd,
        reservedOrders: r.reservedOrders,
        reservedUnits: r.reservedUnits,
        reservedMinutes: r.reservedMinutes,
        overridden: Boolean(r.overriddenByUserId),
      })),
      production: {
        totalBatches,
        completedBatches,
        qcHoldBatches,
        overallProgressPct,
        batches: mappedBatches,
      },
      fulfillment: order.fulfillment
        ? {
            id: order.fulfillment.id,
            fulfillmentNumber: order.fulfillment.fulfillmentNumber,
            type: order.fulfillment.type,
            status: order.fulfillment.status,
            deliveryStage: order.fulfillment.deliveryStage,
            trackingCode: order.fulfillment.trackingCode,
            depositRequiredCents: order.fulfillment.depositRequiredCents,
            depositStatus: order.fulfillment.depositStatus,
            scheduledFulfillmentAt: order.fulfillment.scheduledFulfillmentAt,
            readyAt: order.fulfillment.readyAt,
            deliveredAt: order.fulfillment.deliveredAt,
            completedAt: order.fulfillment.completedAt,
            staffJobs: order.fulfillment.staffJobs.map((j) => ({
              id: j.id,
              jobNumber: j.jobNumber,
              title: j.title,
              status: j.status,
              targetDueAt: j.targetDueAt,
              assignedStaffName: options?.restrictCustomerId
                ? null
                : (j.assignedStaff?.displayName ?? null),
            })),
            notificationsCount: order.fulfillment._count.notifications,
          }
        : null,
    };
  }
}
