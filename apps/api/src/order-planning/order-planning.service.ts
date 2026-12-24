import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  type OnModuleInit,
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
  NotificationEventType,
  OrderChannel,
  OrderPlanningStatus,
  OrderStatus,
  OrderType,
  PreorderDepositStatus,
  PreorderProductionRouting,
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
  StockMovementType,
  SubAssemblyStrategy,
  TimeOffStatus,
  WorkItemPriority,
  WorkItemSourceType,
  WorkItemStatus,
  OrganizationContext,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { BillingEnforcementService } from "../billing/billing-enforcement.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { generateTrackingCode } from "../fulfillments/delivery-security.utils.js";
import { FulfillmentNotificationsService } from "../fulfillments/fulfillment-notifications.service.js";
import { FulfillmentsService } from "../fulfillments/fulfillments.service.js";
import { StaffJobsService } from "../fulfillments/staff-jobs.service.js";
import { MpesaSettlementService } from "../payments/mpesa-settlement.service.js";
import { computeReservableAvailableQtyInTx } from "../locations/lot-allocation.utils.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import {
  releaseOrderCapacityReservationsInTx,
  releaseOrderStockInTransaction,
  reserveAvailableOrderStockInTransaction,
} from "../orders/order-stock.utils.js";
import { AddonChargeScope } from "@scace/db";
import { AddonsService } from "../addons/addons.service.js";
import { PricingEngineService } from "../pricing/pricing-engine.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { computeTimeLogCosts } from "../production/production-costing.utils.js";
import { ProductionExecutionService } from "../production/production-execution.service.js";
import {
  resolveBomWithTemplateFallbackInTx,
  resolveRoutingWithTemplateFallbackInTx,
} from "../production/variant-engineering.utils.js";
import {
  TemporalService,
  type PreorderInventoryRestockEvent,
} from "../temporal/temporal.service.js";
import { buildOrgWorkflowId } from "../temporal/temporal.types.js";
import type {
  AssignBalancedLoadInput,
  CompletePreorderProductionInput,
  CreatePlannedOrderInput,
  EvaluateAvailabilityInput,
  EvaluatedLineAvailability,
  LineReadinessStatus,
  ListCapacityPoliciesQuery,
  MaterialShortfallDetail,
  PlanExistingOrderInput,
  PreorderAssignedTaskSummary,
  PreorderWorkflowOverviewResponse,
  QueryAvailableSlotsInput,
  RescheduleOrderSlotInput,
  RestockAndResumePreorderInput,
  SchedulePreorderProductionInput,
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isRealActorUserId(userId?: string | null): userId is string {
  return Boolean(
    userId &&
      !userId.startsWith("service:") &&
      !userId.startsWith("device:"),
  );
}

interface StoredPreorderWorkflowMeta {
  stage?:
    | "INITIALIZING"
    | "AWAITING_DEPOSIT"
    | "MANUAL_QUEUE"
    | "AWAITING_RESTOCK"
    | "MATERIALS_READY"
    | "IN_PRODUCTION"
    | "READY"
    | "CANCELLED";
  materialsReady?: boolean;
  shortfalls?: MaterialShortfallDetail[];
  batchIds?: string[];
  workItemIds?: string[];
  assignedShiftIds?: string[];
  assignedStaffIds?: string[];
  restockCount?: number;
  placedNotifiedAt?: string | null;
  lastShortfallNotifiedAt?: string | null;
  restockNotifiedAt?: string | null;
  scheduledNotifiedAt?: string | null;
  readyNotifiedAt?: string | null;
  lastUpdatedAt?: string | null;
}

@Injectable()
export class OrderPlanningService implements OnModuleInit {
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
    @Optional()
    @Inject(EmailService)
    private readonly emailService?: EmailService,
    @Optional()
    @Inject(FulfillmentNotificationsService)
    private readonly notificationsService?: FulfillmentNotificationsService,
    @Optional()
    @Inject(TemporalService)
    private readonly temporalService?: TemporalService,
    @Optional()
    @Inject(FulfillmentsService)
    private readonly fulfillmentsService?: FulfillmentsService,
    @Optional()
    @Inject(MpesaSettlementService)
    private readonly mpesaSettlementService?: MpesaSettlementService,
  ) {}

  onModuleInit() {
    this.temporalService?.registerPreorderRestockHandler?.((event) =>
      this.handleInventoryRestockedForPreorders(event),
    );
    this.fulfillmentsService?.registerOrderPaymentSettledHandler?.((event) =>
      this.handlePreorderDepositSatisfied(event),
    );
    this.mpesaSettlementService?.registerOrderPaymentSettledHandler?.((event) =>
      this.handlePreorderDepositSatisfied(event),
    );
  }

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

  private buildSystemTenant(
    organizationId: string,
    actorUserId?: string | null,
  ): AuthenticatedOrganization {
    return {
      organizationId,
      memberId: "system",
      role: "owner",
      userId: actorUserId ?? "service:preorder-workflow",
    };
  }

  private readPreorderWorkflowMeta(
    metadata: unknown,
  ): StoredPreorderWorkflowMeta {
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
      return {};
    }
    const raw = (metadata as Record<string, unknown>).preorderWorkflow;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return {};
    }
    return raw as StoredPreorderWorkflowMeta;
  }

  private mergeOrderWorkflowMetadata(
    existingMetadata: unknown,
    patch: StoredPreorderWorkflowMeta,
  ): Prisma.InputJsonValue {
    const base =
      existingMetadata &&
      typeof existingMetadata === "object" &&
      !Array.isArray(existingMetadata)
        ? { ...(existingMetadata as Record<string, unknown>) }
        : {};
    const prevWf = this.readPreorderWorkflowMeta(existingMetadata);
    return {
      ...base,
      preorderWorkflow: {
        ...prevWf,
        ...patch,
        lastUpdatedAt: new Date().toISOString(),
      },
    } as unknown as Prisma.InputJsonValue;
  }

  private async emitPreorderWorkflowNotification(params: {
    organizationId: string;
    orderId: string;
    orderNumber: string;
    eventType: string;
    subject: string;
    message: string;
    targetRoles?: string[];
    payload?: Record<string, unknown>;
    actorUserId?: string | null;
  }): Promise<{ notifiedUsersCount: number; emailedCount: number }> {
    const roles =
      params.targetRoles && params.targetRoles.length > 0
        ? params.targetRoles.map((r) => r.toLowerCase())
        : ["owner", "admin", "manager"];

    try {
      await this.prismaService.raw.auditLog?.create?.({
        data: {
          organizationId: params.organizationId,
          actorUserId: isRealActorUserId(params.actorUserId)
            ? params.actorUserId
            : null,
          action: `workflow.notification.${params.eventType.toLowerCase()}`,
          resourceType: "Order",
          resourceId: params.orderId,
          metadata: {
            eventType: params.eventType,
            orderNumber: params.orderNumber,
            subject: params.subject,
            message: params.message,
            targetRoles: roles,
            ...(params.payload ?? {}),
          } as Prisma.InputJsonValue,
        },
      });
    } catch {
      // Non-blocking audit log when store lacks optional fields
    }

    let recipients: string[] = [];
    try {
      const members = await this.prismaService.raw.member?.findMany?.({
        where: {
          organizationId: params.organizationId,
          role: { in: roles },
        },
        include: {
          user: { select: { email: true } },
        },
      });
      if (Array.isArray(members)) {
        recipients = Array.from(
          new Set(
            members
              .map((m: { user?: { email?: string | null } | null }) =>
                m.user?.email?.trim().toLowerCase(),
              )
              .filter((e): e is string => Boolean(e)),
          ),
        );
      }
    } catch {
      // Non-blocking if member.findMany is omitted in mock tests
    }

    let emailedCount = 0;
    if (this.emailService && recipients.length > 0) {
      for (const to of recipients) {
        try {
          await this.emailService.sendEmail({
            to,
            subject: params.subject,
            text: params.message,
            html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;"><h2 style="margin:0 0 12px;font-size:18px;">${escapeHtml(params.subject)}</h2><p style="margin:0;line-height:1.5;color:#334155;">${escapeHtml(params.message)}</p></div>`,
          });
          emailedCount += 1;
        } catch {
          // Email transport errors must not block order workflow
        }
      }
    }

    return {
      notifiedUsersCount: recipients.length,
      emailedCount,
    };
  }

  private async computeOrderMaterialReadinessInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      locationId: string;
      lines: Array<{
        id: string;
        itemId: string;
        sku: string;
        name: string;
        isCustom: boolean;
        orderedBaseQty: number;
        reservedBaseQty: number;
        fulfilledBaseQty: number;
        productionRequiredBaseQty: number;
        customBomId?: string | null;
      }>;
    },
  ): Promise<{
    needsProduction: boolean;
    materialsReady: boolean;
    shortfalls: MaterialShortfallDetail[];
  }> {
    const componentDemand = new Map<
      string,
      { sku: string; name: string; requiredQty: number }
    >();
    let needsProduction = false;

    for (const line of params.lines) {
      const remainingQty = Math.max(
        0,
        line.orderedBaseQty - line.fulfilledBaseQty - line.reservedBaseQty,
      );
      const buildQty =
        line.productionRequiredBaseQty > 0
          ? line.productionRequiredBaseQty
          : line.isCustom
            ? Math.max(remainingQty, line.orderedBaseQty)
            : remainingQty;

      if (buildQty <= 0 && !line.isCustom) {
        continue;
      }
      needsProduction = true;

      if (!tx.billOfMaterial) continue;
      const bom = await tx.billOfMaterial.findFirst({
        where: {
          organizationId: params.organizationId,
          ...(line.customBomId
            ? { id: line.customBomId }
            : { itemId: line.itemId, status: BomStatus.ACTIVE }),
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
      });

      if (!bom || bom.lines.length === 0) continue;
      const yieldQty = Math.max(1, bom.yieldQty || 1);

      for (const bl of bom.lines) {
        if (bl.isOptional) continue;
        if (
          !bl.componentItem?.trackInventory ||
          bl.componentItem?.allowNegativeStock
        ) {
          continue;
        }
        const scrapFactor = 1 + Math.max(0, bl.scrapBps) / 10_000;
        const reqQty = Math.ceil(
          ((bl.baseQuantity * Math.max(1, buildQty)) / yieldQty) * scrapFactor,
        );
        const prev = componentDemand.get(bl.componentItemId);
        if (prev) {
          prev.requiredQty += reqQty;
        } else {
          componentDemand.set(bl.componentItemId, {
            sku: bl.componentItem.sku,
            name: bl.componentItem.name,
            requiredQty: reqQty,
          });
        }
      }
    }

    const shortfalls: MaterialShortfallDetail[] = [];
    for (const [componentItemId, demand] of componentDemand.entries()) {
      const bal = await tx.stockBalance.findUnique({
        where: {
          organizationId_itemId_locationId: {
            organizationId: params.organizationId,
            itemId: componentItemId,
            locationId: params.locationId,
          },
        },
      });
      const availableQty = Math.max(
        0,
        (bal?.onHandQty ?? 0) - (bal?.reservedQty ?? 0),
      );
      if (availableQty < demand.requiredQty) {
        shortfalls.push({
          componentItemId,
          sku: demand.sku,
          name: demand.name,
          requiredQty: demand.requiredQty,
          availableQty,
          shortfallQty: demand.requiredQty - availableQty,
        });
      }
    }

    return {
      needsProduction,
      materialsReady: shortfalls.length === 0,
      shortfalls,
    };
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
        addonSelections: l.addonSelections ?? null,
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

          // Resolve BOM & Routing (with variant -> parent TEMPLATE fallback) when production is needed
          let bomId: string | null = rawLine.customBomId ?? null;
          let bomInheritedFromTemplate = false;
          let routingId: string | null = rawLine.customRoutingId ?? null;
          let routingInheritedFromTemplate = false;
          let estimatedProductionMinutes = 0;
          let materialReady = true;
          const materialShortfalls: MaterialShortfallDetail[] = [];

          if (productionRequiredQty > 0) {
            const bomRes = tx.billOfMaterial
              ? await resolveBomWithTemplateFallbackInTx(tx, {
                  organizationId,
                  itemId: item.id,
                  bomId,
                  useDefaultIfUnset: true,
                })
              : { bom: null, sourceItemId: null, inheritedFromTemplate: false };

            const bom = bomRes.bom;
            bomId = bom?.id ?? bomId;
            bomInheritedFromTemplate = bomRes.inheritedFromTemplate;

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

            const routingRes = tx.routing
              ? await resolveRoutingWithTemplateFallbackInTx(tx, {
                  organizationId,
                  itemId: item.id,
                  routingId,
                  useDefaultIfUnset: true,
                })
              : {
                  routing: null,
                  sourceItemId: null,
                  inheritedFromTemplate: false,
                };

            const routing = routingRes.routing;
            routingId = routing?.id ?? routingId;
            routingInheritedFromTemplate = routingRes.inheritedFromTemplate;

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

          // Check inventory availability for inventory-linked product addons (toppings/customizations)
          const selectedAddons = ql.selectedAddons ?? [];
          if (selectedAddons.length > 0) {
            const addonReqByItem = new Map<
              string,
              { sku: string; name: string; reqQty: number }
            >();
            for (const sa of selectedAddons) {
              if (!sa.componentItemId || sa.totalRequiredBaseQty <= 0) continue;
              const prev = addonReqByItem.get(sa.componentItemId);
              if (prev) {
                prev.reqQty += sa.totalRequiredBaseQty;
              } else {
                addonReqByItem.set(sa.componentItemId, {
                  sku: sa.componentItemSku ?? sa.optionCode,
                  name: sa.componentItemName ?? sa.optionName,
                  reqQty: sa.totalRequiredBaseQty,
                });
              }
            }

            if (addonReqByItem.size > 0) {
              const compItems = await tx.item.findMany({
                where: {
                  organizationId,
                  id: { in: Array.from(addonReqByItem.keys()) },
                },
                select: {
                  id: true,
                  sku: true,
                  name: true,
                  trackInventory: true,
                  allowNegativeStock: true,
                },
              });
              const compItemMap = new Map(compItems.map((ci) => [ci.id, ci]));

              for (const [compItemId, info] of addonReqByItem) {
                const compItem = compItemMap.get(compItemId);
                if (
                  !compItem ||
                  !compItem.trackInventory ||
                  compItem.allowNegativeStock
                ) {
                  continue;
                }
                const compBal = await tx.stockBalance.findUnique({
                  where: {
                    organizationId_itemId_locationId: {
                      organizationId,
                      itemId: compItemId,
                      locationId: location.id,
                    },
                  },
                });
                const compAvailable = Math.max(
                  0,
                  (compBal?.onHandQty ?? 0) - (compBal?.reservedQty ?? 0),
                );
                if (compAvailable < info.reqQty) {
                  materialReady = false;
                  materialShortfalls.push({
                    componentItemId: compItemId,
                    sku: compItem.sku,
                    name: compItem.name,
                    requiredQty: info.reqQty,
                    availableQty: compAvailable,
                    shortfallQty: info.reqQty - compAvailable,
                  });
                }
              }
            }
          }

          let readinessStatus: LineReadinessStatus;
          if (productionRequiredQty === 0) {
            readinessStatus = materialReady
              ? "READY_FROM_STOCK"
              : "MATERIAL_CONSTRAINED";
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
            bomInheritedFromTemplate,
            routingId,
            routingInheritedFromTemplate,
            addonsTotalCents: ql.addonsTotalCents ?? 0,
            selectedAddons,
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
        addonsTotalCents: quote.addonsTotalCents ?? 0,
        totalDiscountCents: quote.totalDiscountCents,
        totalCents: quote.totalCents,
        lines: quote.lines.map((ql) => ({
          itemId: ql.itemId,
          sku: ql.sku,
          name: ql.name,
          quantity: ql.quantity,
          unitPriceCents: ql.effectiveUnitPriceCents,
          addonsTotalCents: ql.addonsTotalCents ?? 0,
          selectedAddons: ql.selectedAddons ?? [],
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
      addons?: Array<{
        id?: string;
        addonGroupId?: string | null;
        addonOptionId?: string | null;
        groupCode: string;
        groupName: string;
        optionCode: string;
        optionName: string;
        quantity: number;
        componentItemId?: string | null;
        componentPackId?: string | null;
        componentBaseQtyPerUnit?: number;
        scrapBps?: number;
        operationSequence?: number | null;
        productionInstructions?: string | null;
      }>;
      isPortalCaller?: boolean;
    },
  ) {
    const organizationId = tenant.organizationId;

    const bomRes = tx.billOfMaterial
      ? await resolveBomWithTemplateFallbackInTx(tx, {
          organizationId,
          itemId: params.outputItemId,
          bomId: params.bomId,
          useDefaultIfUnset: true,
        })
      : { bom: null, sourceItemId: null, inheritedFromTemplate: false };
    const bom = bomRes.bom;

    const routingRes = tx.routing
      ? await resolveRoutingWithTemplateFallbackInTx(tx, {
          organizationId,
          itemId: params.outputItemId,
          routingId: params.routingId,
          useDefaultIfUnset: true,
        })
      : { routing: null, sourceItemId: null, inheritedFromTemplate: false };
    const routing = routingRes.routing;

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

    let standardLaborCostCents = 0;
    let standardMachineCostCents = 0;
    let standardOverheadCostCents = bom?.standardOverheadCents ?? 0;

    const operationsCreate =
      routing?.operations.map((ro) => {
        const plannedRunMinutes = Math.ceil(
          ro.runMinutesPerUnit * params.plannedOutputQty,
        );
        if (ro.workCenter) {
          const costs = computeTimeLogCosts({
            durationMinutes: ro.setupMinutes + plannedRunMinutes,
            hourlyLaborRateCents: ro.workCenter.hourlyLaborRateCents ?? 0,
            hourlyMachineRateCents: ro.workCenter.hourlyMachineRateCents ?? 0,
            overheadRateCents: ro.workCenter.overheadRateCents ?? 0,
            overheadType: ro.workCenter.overheadType,
            units: Math.max(1, params.plannedOutputQty),
          });
          standardLaborCostCents += costs.laborCostCents;
          standardMachineCostCents += costs.machineCostCents;
          standardOverheadCostCents += costs.overheadCostCents;
        }
        return {
          organizationId,
          routingOperationId: ro.id,
          workCenterId: ro.workCenterId,
          sequence: ro.sequence,
          operationCode: ro.operationCode,
          name: ro.name,
          status: ProductionOperationStatus.PENDING,
          plannedSetupMinutes: ro.setupMinutes,
          plannedRunMinutes,
          plannedQty: params.plannedOutputQty,
          requiresQcGate: ro.requiresQcGate,
          instructions: ro.instructions ?? null,
        };
      }) ?? [];

    const orderAddons = params.addons ?? [];
    const preparedAddons = orderAddons.map((a) => {
      const netBaseQty = Math.max(
        0,
        (a.componentBaseQtyPerUnit ?? 0) * params.plannedOutputQty,
      );
      const scrapBps = Math.max(0, a.scrapBps ?? 0);
      const scrapAllowanceQty =
        scrapBps > 0 && netBaseQty > 0
          ? Math.ceil((netBaseQty * scrapBps) / 10_000)
          : 0;
      const totalRequiredBaseQty = netBaseQty + scrapAllowanceQty;
      return {
        ...a,
        totalRequiredBaseQty,
        scrapAllowanceQty,
      };
    });

    const addonInstructionLines: string[] = [];
    if (preparedAddons.length > 0) {
      const knownSeqs = new Set(operationsCreate.map((o) => o.sequence));
      const perSeqNotes = new Map<number, string[]>();
      const fallbackNotes: string[] = [];

      for (const a of preparedAddons) {
        const noteText = a.productionInstructions
          ? `[Addon: ${a.optionName} x${a.quantity}] ${a.productionInstructions}`
          : a.componentItemId && a.totalRequiredBaseQty > 0
            ? `[Addon: ${a.optionName} x${a.quantity}] Add linked component (${a.totalRequiredBaseQty} base)`
            : null;
        if (!noteText) continue;
        addonInstructionLines.push(noteText);

        if (a.operationSequence && knownSeqs.has(a.operationSequence)) {
          const arr = perSeqNotes.get(a.operationSequence) ?? [];
          arr.push(noteText);
          perSeqNotes.set(a.operationSequence, arr);
        } else {
          fallbackNotes.push(noteText);
        }
      }

      for (const op of operationsCreate) {
        const notesForOp = perSeqNotes.get(op.sequence) ?? [];
        if (op === operationsCreate[0] && fallbackNotes.length > 0) {
          notesForOp.push(...fallbackNotes);
        }
        if (notesForOp.length > 0) {
          op.instructions = [op.instructions, ...notesForOp]
            .filter(Boolean)
            .join("\n");
        }
      }
    }

    const combinedNotes =
      [
        params.notes?.trim() || null,
        addonInstructionLines.length > 0
          ? `Addon Instructions:\n${addonInstructionLines.join("\n")}`
          : null,
      ]
        .filter(Boolean)
        .join("\n\n") || null;

    const batchMetadata: Record<string, unknown> = {
      ...(params.customizationSpecs
        ? { customizationSpecs: params.customizationSpecs }
        : {}),
      ...(bomRes.inheritedFromTemplate
        ? { bomInheritedFromTemplate: true }
        : {}),
      ...(routingRes.inheritedFromTemplate
        ? { routingInheritedFromTemplate: true }
        : {}),
      ...(addonInstructionLines.length > 0
        ? { addonProductionInstructions: addonInstructionLines.join("\n") }
        : {}),
    };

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
        standardLaborCostCents,
        standardMachineCostCents,
        standardOverheadCostCents,
        standardTotalCostCents:
          standardLaborCostCents +
          standardMachineCostCents +
          standardOverheadCostCents,
        notes: combinedNotes,
        metadata:
          Object.keys(batchMetadata).length > 0
            ? (batchMetadata as Prisma.InputJsonValue)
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

    if (preparedAddons.length > 0 && tx.productionBatchAddon) {
      const packIds = [
        ...new Set(
          preparedAddons
            .map((a) => a.componentPackId)
            .filter((p): p is string => Boolean(p)),
        ),
      ];
      const packUnitsMap = new Map<string, number>();
      if (packIds.length > 0 && tx.itemPack) {
        const packs = await tx.itemPack.findMany({
          where: { organizationId, id: { in: packIds } },
          select: { id: true, unitsPerPack: true },
        });
        for (const p of packs) {
          packUnitsMap.set(p.id, p.unitsPerPack);
        }
      }

      for (const a of preparedAddons) {
        const batchAddon = await tx.productionBatchAddon.create({
          data: {
            organizationId,
            productionBatchId: batch.id,
            orderLineAddonId: a.id ?? null,
            addonGroupId: a.addonGroupId ?? null,
            addonOptionId: a.addonOptionId ?? null,
            groupCode: a.groupCode,
            groupName: a.groupName,
            optionCode: a.optionCode,
            optionName: a.optionName,
            quantity: a.quantity,
            componentItemId: a.componentItemId ?? null,
            componentPackId: a.componentPackId ?? null,
            totalRequiredBaseQty: a.totalRequiredBaseQty,
            scrapAllowanceQty: a.scrapAllowanceQty,
            operationSequence: a.operationSequence ?? null,
            productionInstructions: a.productionInstructions ?? null,
          },
        });

        if (a.componentItemId && a.totalRequiredBaseQty > 0) {
          await tx.productionMaterialReservation.create({
            data: {
              organizationId,
              productionBatchId: batch.id,
              productionBatchAddonId: batchAddon.id,
              bomLineId: null,
              itemId: a.componentItemId,
              locationId: params.locationId,
              packId: a.componentPackId ?? null,
              unitsPerPack: a.componentPackId
                ? (packUnitsMap.get(a.componentPackId) ?? 1)
                : 1,
              requiredBaseQty: a.totalRequiredBaseQty,
              scrapAllowanceQty: a.scrapAllowanceQty,
              reservedBaseQty: 0,
              issuedBaseQty: 0,
              issueMethod: BomIssueMethod.MANUAL,
              allocationStrategy: LotAllocationStrategy.FEFO,
              operationSequence: a.operationSequence ?? null,
            },
          });
        }
      }
    }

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
        addonSelections: l.addonSelections ?? null,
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
    const routingPolicy: PreorderProductionRouting =
      fulSettings?.preorderProductionRouting ??
      PreorderProductionRouting.AUTO_ON_SUBMIT;
    const depositSatisfied =
      depositRequiredCents > 0
        ? cashPaymentCents >= depositRequiredCents
        : cashPaymentCents > 0;
    const autoPlanProduction =
      input.autoPlanProduction === false
        ? false
        : routingPolicy === PreorderProductionRouting.MANUAL_PUSH
          ? false
          : routingPolicy === PreorderProductionRouting.AUTO_AFTER_DEPOSIT
            ? depositSatisfied
            : true;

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
                addonsTotalCents: ql.addonsTotalCents ?? 0,
                discountCents: ql.lineDiscountCents,
                lineTotalCents: ql.finalLineTotalCents,
                pricingSnapshot: {
                  baseSubtotalCents: ql.baseSubtotalCents,
                  tierSubtotalCents: ql.tierSubtotalCents,
                  addonsTotalCents: ql.addonsTotalCents ?? 0,
                  selectedAddons: ql.selectedAddons ?? [],
                  pricingModel: ql.pricingModel,
                } as unknown as Prisma.InputJsonValue,
                ...(ql.selectedAddons?.length
                  ? {
                      addons: {
                        create: ql.selectedAddons.map((sel) => ({
                          organizationId,
                          addonGroupId: sel.addonGroupId,
                          addonOptionId: sel.addonOptionId,
                          groupCode: sel.groupCode,
                          groupName: sel.groupName,
                          optionCode: sel.optionCode,
                          optionName: sel.optionName,
                          quantity: sel.quantity,
                          chargeScope: sel.chargeScope,
                          unitPriceDeltaCents: sel.unitPriceDeltaCents,
                          totalPriceDeltaCents: sel.totalPriceDeltaCents,
                          componentItemId: sel.componentItemId,
                          componentPackId: sel.componentPackId,
                          componentBaseQtyPerUnit: sel.componentBaseQtyPerUnit,
                          scrapBps: sel.scrapBps,
                          operationSequence: sel.operationSequence,
                          productionInstructions: sel.productionInstructions,
                        })),
                      },
                    }
                  : {}),
              };
            }),
          },
        },
        include: {
          lines: {
            include: {
              addons: { orderBy: { createdAt: "asc" } },
            },
          },
        },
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

      // Spawn linked Make-to-Order ProductionBatches when production is needed & materials are ready;
      // otherwise pause in AWAITING_RESTOCK until raw materials are restocked.
      const createdBatches: Array<{
        id: string;
        batchNumber: string;
        hasOperations: boolean;
        requiredSkills: string[];
      }> = [];

      const shouldPauseForRestock =
        autoPlanProduction &&
        evaluation.summary.hasProductionNeeded &&
        !evaluation.summary.allMaterialsReady;

      const shortfallMap = new Map<string, MaterialShortfallDetail>();
      if (shouldPauseForRestock) {
        for (const el of evaluation.lines) {
          for (const sf of el.materialShortfalls) {
            const prev = shortfallMap.get(sf.componentItemId);
            if (prev) {
              prev.requiredQty += sf.requiredQty;
              prev.shortfallQty = Math.max(
                0,
                prev.requiredQty - prev.availableQty,
              );
            } else {
              shortfallMap.set(sf.componentItemId, { ...sf });
            }
          }
        }
      }
      const pausedShortfalls = Array.from(shortfallMap.values());

      if (autoPlanProduction && !shouldPauseForRestock) {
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
            addons: (orderLine as any).addons ?? [],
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

      const nextPlanningStatus = shouldPauseForRestock
        ? OrderPlanningStatus.AWAITING_RESTOCK
        : createdBatches.length > 0
          ? OrderPlanningStatus.IN_PRODUCTION
          : stockAlloc.fullyReserved
            ? OrderPlanningStatus.READY
            : !autoPlanProduction
              ? OrderPlanningStatus.UNPLANNED
              : OrderPlanningStatus.PENDING_REVIEW;

      const isPreorderFlow =
        input.orderType === OrderType.PREORDER ||
        input.orderType === OrderType.CUSTOM;

      const workflowMeta = isPreorderFlow
        ? this.mergeOrderWorkflowMetadata(undefined, {
            stage: shouldPauseForRestock
              ? "AWAITING_RESTOCK"
              : createdBatches.length > 0
                ? "IN_PRODUCTION"
                : stockAlloc.fullyReserved
                  ? "READY"
                  : !autoPlanProduction
                    ? routingPolicy ===
                      PreorderProductionRouting.AUTO_AFTER_DEPOSIT
                      ? "AWAITING_DEPOSIT"
                      : "MANUAL_QUEUE"
                    : "INITIALIZING",
            materialsReady: !shouldPauseForRestock,
            shortfalls: pausedShortfalls,
            batchIds: createdBatches.map((b) => b.id),
            workItemIds: [],
            assignedShiftIds: [],
            assignedStaffIds: [],
            placedNotifiedAt: now.toISOString(),
            ...(shouldPauseForRestock
              ? { lastShortfallNotifiedAt: now.toISOString() }
              : {}),
            ...(nextPlanningStatus === OrderPlanningStatus.READY
              ? { readyNotifiedAt: now.toISOString() }
              : {}),
          })
        : undefined;

      await tx.order.update({
        where: { id: order.id },
        data: {
          planningStatus: nextPlanningStatus,
          ...(workflowMeta !== undefined ? { metadata: workflowMeta } : {}),
        },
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
            pausedForRestock: shouldPauseForRestock,
            shortfalls: pausedShortfalls,
            channel: options?.isPortalCaller ? "PORTAL" : "B2B",
            ...(options?.isPortalCaller
              ? {
                  customerId: customer?.id ?? null,
                  customerAccountId: options.customerAccountId ?? tenant.userId,
                }
              : {}),
          } as unknown as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderType: order.orderType,
        planningStatus: nextPlanningStatus,
        locationId: location.id,
        locationName: location.name,
        slotStart,
        slotEnd,
        scheduledTargetAt,
        fulfillmentId: fulfillment.id,
        createdBatches,
        pausedShortfalls,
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

    const isPreorderFlow =
      created.orderType === OrderType.PREORDER ||
      created.orderType === OrderType.CUSTOM;

    if (isPreorderFlow) {
      await this.emitPreorderWorkflowNotification({
        organizationId,
        orderId: created.orderId,
        orderNumber: created.orderNumber,
        eventType: "PREORDER_PLACED",
        subject: `New ${created.orderType.toLowerCase()} ${created.orderNumber} placed at ${created.locationName}`,
        message: `Order ${created.orderNumber} (${created.orderType}) has been placed at ${created.locationName}. Planning status: ${created.planningStatus}.`,
        targetRoles: ["owner", "admin", "manager"],
        payload: {
          orderType: created.orderType,
          planningStatus: created.planningStatus,
          locationId: created.locationId,
        },
        actorUserId: postTxActorTenant.userId,
      });
    }

    if (created.planningStatus === OrderPlanningStatus.AWAITING_RESTOCK) {
      const shortfallSummary = created.pausedShortfalls
        .map((s) => `${s.sku} (short ${s.shortfallQty} of ${s.requiredQty})`)
        .join(", ");
      await this.emitPreorderWorkflowNotification({
        organizationId,
        orderId: created.orderId,
        orderNumber: created.orderNumber,
        eventType: "PREORDER_RESTOCK_REQUIRED",
        subject: `Restock required for pre-order ${created.orderNumber}`,
        message: `Pre-order ${created.orderNumber} is paused awaiting raw material restock at ${created.locationName}: ${shortfallSummary || "Check BOM component stock"}.`,
        targetRoles: ["owner", "admin", "manager"],
        payload: {
          locationId: created.locationId,
          shortfalls: created.pausedShortfalls,
        },
        actorUserId: postTxActorTenant.userId,
      });
    } else if (created.createdBatches.length > 0) {
      try {
        await this.schedulePreorderProductionAndShifts(
          postTxActorTenant,
          created.orderId,
          {
            startAt: created.slotStart.toISOString(),
            autoAssignOperators: input.autoAssignOperators ?? true,
            autoCreateShifts: true,
            createPrepJob: false,
            requiredSkills: Array.from(
              new Set(created.createdBatches.flatMap((b) => b.requiredSkills)),
            ),
          },
          ipAddress,
        );
      } catch {
        // Fallback: preserve best-effort operation scheduling without failing order confirmation
        for (const cb of created.createdBatches) {
          if (cb.hasOperations) {
            try {
              await this.executionService.scheduleBatch(
                postTxActorTenant,
                cb.id,
                {
                  startAt: created.slotStart.toISOString(),
                  autoAssignOperators: input.autoAssignOperators ?? true,
                  createWorkItems: true,
                  requiredSkills: cb.requiredSkills,
                },
                ipAddress,
              );
            } catch {
              // Batch remains PLANNED for manual scheduling
            }
          }
        }
      }
    } else if (
      isPreorderFlow &&
      created.planningStatus === OrderPlanningStatus.READY
    ) {
      await this.emitPreorderWorkflowNotification({
        organizationId,
        orderId: created.orderId,
        orderNumber: created.orderNumber,
        eventType: "PREORDER_READY",
        subject: `Pre-order ${created.orderNumber} is ready for fulfillment`,
        message: `All stock for ${created.orderType.toLowerCase()} ${created.orderNumber} is reserved and ready at ${created.locationName}.`,
        targetRoles: ["owner", "admin", "manager"],
        payload: {
          locationId: created.locationId,
          fulfillmentId: created.fulfillmentId,
        },
        actorUserId: postTxActorTenant.userId,
      });
    }

    if (isPreorderFlow) {
      void this.temporalService
        ?.startPreorderProductionWorkflow({
          organizationId,
          orderId: created.orderId,
          orderNumber: created.orderNumber,
          locationId: created.locationId,
          autoAssignOperators: input.autoAssignOperators ?? true,
          createPrepJob: input.createPrepJob ?? false,
          triggeredByUserId: isRealActorUserId(postTxActorTenant.userId)
            ? postTxActorTenant.userId
            : null,
          triggerSource: options?.isPortalCaller
            ? "PORTAL_PREORDER"
            : "B2B_PREORDER",
        })
        .catch(() => undefined);
    }

    const shouldCreateJob =
      input.createPrepJob ??
      Boolean(fulSettings?.autoConvertPreordersToJobs) ??
      false;
    if (shouldCreateJob) {
      const leadMinutes = fulSettings?.defaultJobLeadMinutes ?? 120;
      const targetDueAt = new Date(
        created.scheduledTargetAt.getTime() - leadMinutes * 60_000,
      );
      let assigneeStaffId = fulSettings?.defaultJobAssigneeStaffId ?? null;
      if (!assigneeStaffId && (input.autoAssignOperators ?? true)) {
        const overview = await this.getWorkloadOverview(tenant, {
          locationId: created.locationId,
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
        planning_status: created.planningStatus,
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
          lines: { include: { item: true, addons: { orderBy: { createdAt: "asc" } } } },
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

      const readiness =
        order.productionBatches.length === 0
          ? await this.computeOrderMaterialReadinessInTx(tx, {
              organizationId,
              locationId: order.locationId,
              lines: order.lines.map((l) => ({
                id: l.id,
                itemId: l.itemId,
                sku: l.sku,
                name: l.name,
                isCustom: l.isCustom,
                orderedBaseQty: l.orderedBaseQty,
                reservedBaseQty: l.reservedBaseQty,
                fulfilledBaseQty: l.fulfilledBaseQty,
                productionRequiredBaseQty: l.productionRequiredBaseQty,
                customBomId: l.customBomId,
              })),
            })
          : { needsProduction: true, materialsReady: true, shortfalls: [] };

      const shouldPauseForRestock =
        order.productionBatches.length === 0 &&
        readiness.needsProduction &&
        !readiness.materialsReady;

      const createdBatches: Array<{
        id: string;
        hasOperations: boolean;
        requiredSkills: string[];
      }> = [];

      if (!shouldPauseForRestock) {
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
            addons: line.addons ?? [],
          });
          createdBatches.push({
            id: batch.id,
            hasOperations: batch.operations.length > 0,
            requiredSkills: line.requiredSkills,
          });
        }
      }

      const hasAnyBatches =
        order.productionBatches.length + createdBatches.length > 0;
      const nextPlanningStatus = shouldPauseForRestock
        ? OrderPlanningStatus.AWAITING_RESTOCK
        : hasAnyBatches
          ? OrderPlanningStatus.IN_PRODUCTION
          : alloc.fullyReserved
            ? OrderPlanningStatus.READY
            : OrderPlanningStatus.SCHEDULED;

      const nextMetadata = this.mergeOrderWorkflowMetadata(order.metadata, {
        stage: shouldPauseForRestock
          ? "AWAITING_RESTOCK"
          : hasAnyBatches
            ? "IN_PRODUCTION"
            : alloc.fullyReserved
              ? "READY"
              : "INITIALIZING",
        materialsReady: !shouldPauseForRestock,
        shortfalls: readiness.shortfalls,
        ...(createdBatches.length > 0
          ? {
              batchIds: [
                ...order.productionBatches.map((b) => b.id),
                ...createdBatches.map((b) => b.id),
              ],
            }
          : {}),
        ...(shouldPauseForRestock
          ? { lastShortfallNotifiedAt: now.toISOString() }
          : {}),
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          planningStatus: nextPlanningStatus,
          scheduledTargetAt,
          slotWindowStart: slotStart,
          slotWindowEnd: slotEnd,
          autoPlanProduction: true,
          metadata: nextMetadata,
          updatedByUserId: tenant.userId,
        },
      });

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderType: order.orderType,
        locationId: order.locationId,
        locationName: order.location.name,
        planningStatus: nextPlanningStatus,
        shortfalls: readiness.shortfalls,
        fulfillmentId: fulfillment.id,
        slotStart,
        createdBatches,
      };
    });

    if (planned.planningStatus === OrderPlanningStatus.AWAITING_RESTOCK) {
      const shortfallSummary = planned.shortfalls
        .map((s) => `${s.sku} (short ${s.shortfallQty} of ${s.requiredQty})`)
        .join(", ");
      await this.emitPreorderWorkflowNotification({
        organizationId,
        orderId: planned.orderId,
        orderNumber: planned.orderNumber,
        eventType: "PREORDER_RESTOCK_REQUIRED",
        subject: `Restock required for planned order ${planned.orderNumber}`,
        message: `Order ${planned.orderNumber} is paused awaiting raw material restock at ${planned.locationName}: ${shortfallSummary || "Check BOM component stock"}.`,
        targetRoles: ["owner", "admin", "manager"],
        payload: {
          locationId: planned.locationId,
          shortfalls: planned.shortfalls,
        },
        actorUserId: tenant.userId,
      });
    } else if (planned.createdBatches.length > 0) {
      try {
        await this.schedulePreorderProductionAndShifts(
          tenant,
          planned.orderId,
          {
            startAt: planned.slotStart.toISOString(),
            autoAssignOperators: input.autoAssignOperators ?? true,
            autoCreateShifts: true,
            createPrepJob: false,
            requiredSkills: Array.from(
              new Set(planned.createdBatches.flatMap((b) => b.requiredSkills)),
            ),
          },
          ipAddress,
        );
      } catch {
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
      }
    }

    if (
      planned.orderType === OrderType.PREORDER ||
      planned.orderType === OrderType.CUSTOM
    ) {
      void this.temporalService
        ?.startPreorderProductionWorkflow({
          organizationId,
          orderId: planned.orderId,
          orderNumber: planned.orderNumber,
          locationId: planned.locationId,
          autoAssignOperators: input.autoAssignOperators ?? true,
          createPrepJob: input.createPrepJob ?? false,
          triggeredByUserId: isRealActorUserId(tenant.userId)
            ? tenant.userId
            : null,
          triggerSource: "PLAN_EXISTING_ORDER",
        })
        .catch(() => undefined);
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

      if (tx.workItem) {
        const activeItems = await tx.workItem.findMany({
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
        });
        for (const wi of activeItems) {
          const durationMs = Math.max(15, wi.estimatedMinutes || 60) * 60_000;
          await tx.workItem.update({
            where: { id: wi.id },
            data: {
              scheduledStartAt: slotStart,
              scheduledEndAt: new Date(slotStart.getTime() + durationMs),
              dueAt: scheduledTargetAt,
            },
          });
        }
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

    void this.temporalService
      ?.signalPreorderScheduleUpdated(organizationId, orderId, {})
      .catch(() => undefined);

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
          metadata: this.mergeOrderWorkflowMetadata(order.metadata, {
            stage: "CANCELLED",
          }),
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

    void this.temporalService
      ?.cancelPreorderProductionWorkflow?.(organizationId, orderId, reason)
      ?.catch?.(() => undefined);
    void this.temporalService
      ?.cancelOrderFulfillmentWorkflow?.(organizationId, orderId, reason)
      ?.catch?.(() => undefined);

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
        lines: {
          include: { addons: { orderBy: { createdAt: "asc" } } },
          orderBy: { createdAt: "asc" },
        },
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
        addonsTotalCents: (l as any).addonsTotalCents ?? 0,
        addons: ((l as any).addons ?? []).map((a: any) => ({
          id: a.id,
          groupCode: a.groupCode,
          groupName: a.groupName,
          optionCode: a.optionCode,
          optionName: a.optionName,
          quantity: a.quantity,
          chargeScope: a.chargeScope as AddonChargeScope,
          unitPriceDeltaCents: a.unitPriceDeltaCents,
          totalPriceDeltaCents: a.totalPriceDeltaCents,
          productionInstructions: a.productionInstructions ?? null,
        })),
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

  // ==========================================
  // Pre-Order Production Workflow, Restock Gate & Balanced Shift Scheduling
  // ==========================================

  private mapPriorityToWorkItem(
    priority: ProductionPriority | string,
  ): WorkItemPriority {
    switch (priority) {
      case ProductionPriority.URGENT:
        return WorkItemPriority.URGENT;
      case ProductionPriority.HIGH:
        return WorkItemPriority.HIGH;
      case ProductionPriority.LOW:
        return WorkItemPriority.LOW;
      default:
        return WorkItemPriority.NORMAL;
    }
  }

  private async ensureCoveringShiftInTx(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      locationId: string;
      workCenterId: string | null;
      staffId: string;
      taskStart: Date;
      taskEnd: Date;
      requiredSkills: string[];
      orderNumber: string;
      actorUserId: string | null;
    },
  ): Promise<{
    shiftId: string | null;
    shiftNumber: string | null;
    autoCreated: boolean;
  }> {
    if (!tx.staffShift) {
      return { shiftId: null, shiftNumber: null, autoCreated: false };
    }

    const existingShifts = await tx.staffShift.findMany({
      where: {
        organizationId: params.organizationId,
        staffId: params.staffId,
        status: {
          in: [
            StaffShiftStatus.PUBLISHED,
            StaffShiftStatus.CLAIMED,
            StaffShiftStatus.IN_PROGRESS,
          ],
        },
        endAt: { gte: params.taskStart },
        startAt: { lte: params.taskEnd },
      },
      orderBy: { startAt: "asc" },
    });

    const exactCover = existingShifts.find(
      (sh) => sh.startAt <= params.taskStart && sh.endAt >= params.taskEnd,
    );
    if (exactCover) {
      return {
        shiftId: exactCover.id,
        shiftNumber: exactCover.shiftNumber,
        autoCreated: false,
      };
    }

    // Check open shifts overlapping window that can be claimed
    const openShifts = await tx.staffShift.findMany({
      where: {
        organizationId: params.organizationId,
        staffId: null,
        status: StaffShiftStatus.OPEN,
        startAt: { lte: params.taskStart },
        endAt: { gte: params.taskEnd },
        ...(params.locationId
          ? { OR: [{ locationId: params.locationId }, { locationId: null }] }
          : {}),
      },
      orderBy: { startAt: "asc" },
    });

    const openMatch = openShifts[0];
    if (openMatch && tx.staffShift.update) {
      const now = new Date();
      const claimed = await tx.staffShift.update({
        where: { id: openMatch.id },
        data: {
          staffId: params.staffId,
          status: StaffShiftStatus.CLAIMED,
          claimedAt: now,
          claimedByStaffId: params.staffId,
          updatedByUserId: params.actorUserId,
        },
      });
      return {
        shiftId: claimed.id,
        shiftNumber: claimed.shiftNumber,
        autoCreated: false,
      };
    }

    if (!tx.staffShift.create) {
      return {
        shiftId: existingShifts[0]?.id ?? null,
        shiftNumber: existingShifts[0]?.shiftNumber ?? null,
        autoCreated: false,
      };
    }

    const now = new Date();
    const minShiftEnd = new Date(
      Math.max(params.taskEnd.getTime(), params.taskStart.getTime() + 60 * 60_000),
    );
    const shiftMinutes = Math.max(
      60,
      Math.round((minShiftEnd.getTime() - params.taskStart.getTime()) / 60_000),
    );
    const shiftDate = new Date(
      Date.UTC(
        params.taskStart.getUTCFullYear(),
        params.taskStart.getUTCMonth(),
        params.taskStart.getUTCDate(),
      ),
    );

    const created = await tx.staffShift.create({
      data: {
        organizationId: params.organizationId,
        shiftNumber: generateDocNumber("SHF"),
        staffId: params.staffId,
        locationId: params.locationId,
        workCenterId: params.workCenterId,
        title: `Pre-Order Production Shift — ${params.orderNumber}`,
        shiftDate,
        startAt: params.taskStart,
        endAt: minShiftEnd,
        plannedBreakMinutes: 0,
        plannedWorkMinutes: shiftMinutes,
        status: StaffShiftStatus.PUBLISHED,
        requiredSkills: params.requiredSkills,
        publishedAt: now,
        publishedByUserId: params.actorUserId,
        createdByUserId: params.actorUserId,
        updatedByUserId: params.actorUserId,
      },
    });

    return {
      shiftId: created.id,
      shiftNumber: created.shiftNumber,
      autoCreated: true,
    };
  }

  async schedulePreorderProductionAndShifts(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: SchedulePreorderProductionInput = {},
    ipAddress?: string,
  ): Promise<{
    overview: PreorderWorkflowOverviewResponse;
    assignedTasks: PreorderAssignedTaskSummary[];
  }> {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const orderSnapshot = await this.prismaService.raw.order.findFirst({
      where: { id: orderId, organizationId },
      include: {
        location: { select: { id: true, code: true, name: true } },
        lines: true,
        fulfillment: true,
        productionBatches: {
          where: { status: { not: ProductionBatchStatus.CANCELLED } },
          include: {
            operations: { orderBy: { sequence: "asc" } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!orderSnapshot) {
      throw new NotFoundException("Order was not found.");
    }
    if (orderSnapshot.status === OrderStatus.CANCELLED) {
      throw new BadRequestException(
        "Cannot schedule production for a cancelled order.",
      );
    }

    const baseStart = input.startAt
      ? new Date(input.startAt)
      : (orderSnapshot.slotWindowStart ?? new Date());
    const policy = await this.resolveEffectivePolicy(this.prismaService.raw, {
      organizationId,
      locationId: orderSnapshot.locationId,
      orderType: orderSnapshot.orderType,
    });
    const maxUtil = Math.min(
      200,
      Math.max(10, input.maxUtilizationPct ?? policy.maxStaffUtilizationPct),
    );
    const reqSkills = Array.from(
      new Set([
        ...(input.requiredSkills ?? []),
        ...orderSnapshot.lines.flatMap((l) => l.requiredSkills ?? []),
      ]),
    );

    // Ensure batches exist if production is needed and materials are ready
    const ensuredBatches = await this.prismaService.raw.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          lines: {
            include: {
              addons: { orderBy: { createdAt: "asc" } },
            },
          },
          fulfillment: true,
          productionBatches: {
            where: { status: { not: ProductionBatchStatus.CANCELLED } },
            include: { operations: { orderBy: { sequence: "asc" } } },
            orderBy: { createdAt: "asc" },
          },
        },
      });
      if (!order) {
        throw new NotFoundException("Order was not found.");
      }

      if (order.productionBatches.length > 0) {
        return {
          materialsReady: true,
          shortfalls: [] as MaterialShortfallDetail[],
          batches: order.productionBatches,
          fulfillmentId: order.fulfillment?.id ?? null,
        };
      }

      const readiness = await this.computeOrderMaterialReadinessInTx(tx, {
        organizationId,
        locationId: order.locationId,
        lines: order.lines.map((l) => ({
          id: l.id,
          itemId: l.itemId,
          sku: l.sku,
          name: l.name,
          isCustom: l.isCustom,
          orderedBaseQty: l.orderedBaseQty,
          reservedBaseQty: l.reservedBaseQty,
          fulfilledBaseQty: l.fulfilledBaseQty,
          productionRequiredBaseQty: l.productionRequiredBaseQty,
          customBomId: l.customBomId,
        })),
      });

      if (readiness.needsProduction && !readiness.materialsReady) {
        await tx.order.update({
          where: { id: order.id },
          data: {
            planningStatus: OrderPlanningStatus.AWAITING_RESTOCK,
            metadata: this.mergeOrderWorkflowMetadata(order.metadata, {
              stage: "AWAITING_RESTOCK",
              materialsReady: false,
              shortfalls: readiness.shortfalls,
            }),
          },
        });
        throw new ConflictException({
          message:
            "Cannot schedule production because raw materials are still short.",
          shortfalls: readiness.shortfalls,
        });
      }

      const alloc = await reserveAvailableOrderStockInTransaction(tx, {
        organizationId,
        orderId: order.id,
      });

      const createdBatches: typeof order.productionBatches = [];
      for (const a of alloc.lineAllocations) {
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
          orderFulfillmentId: order.fulfillment?.id ?? null,
          locationId: order.locationId,
          outputItemId: line.itemId,
          sku: line.sku,
          name: line.name,
          plannedOutputQty: qty,
          bomId: line.customBomId,
          routingId: line.customRoutingId,
          priority: ProductionPriority.NORMAL,
          scheduledStartAt: baseStart,
          notes: line.customNotes,
          customizationSpecs: line.customizationSpecs,
          addons: (line as any).addons ?? [],
        });
        createdBatches.push(batch as (typeof order.productionBatches)[number]);
      }

      return {
        materialsReady: true,
        shortfalls: [] as MaterialShortfallDetail[],
        batches: createdBatches,
        fulfillmentId: order.fulfillment?.id ?? null,
      };
    });

    const autoAssign = input.autoAssignOperators !== false;
    const autoCreateShifts = input.autoCreateShifts !== false;
    const actorUserId = isRealActorUserId(tenant.userId) ? tenant.userId : null;

    // Load workforce overview and approved time-offs for balanced assignment
    const workload = await this.getWorkloadOverview(tenant, {
      locationId: orderSnapshot.locationId,
      requiredSkills: reqSkills,
      from: new Date(baseStart.getTime() - 12 * 3_600_000).toISOString(),
      to: new Date(baseStart.getTime() + 14 * 86_400_000).toISOString(),
    });

    const timeOffs = this.prismaService.raw.timeOffRequest
      ? await this.prismaService.raw.timeOffRequest.findMany({
          where: {
            organizationId,
            status: TimeOffStatus.APPROVED,
            endAt: { gte: baseStart },
          },
          select: { staffId: true, startAt: true, endAt: true },
        })
      : [];

    const qualifiedCandidates = workload.staff.filter(
      (s) => s.matchesRequiredSkills,
    );
    const simulatedMins = new Map<string, number>(
      qualifiedCandidates.map((c) => [c.staffId, c.totalAssignedMinutes]),
    );
    const capByStaff = new Map<string, number>(
      qualifiedCandidates.map((c) => [
        c.staffId,
        c.netShiftMinutes > 0 ? c.netShiftMinutes : 480,
      ]),
    );

    const pickBalancedStaffForWindow = (
      taskMinutes: number,
      winStart: Date,
      winEnd: Date,
    ) => {
      if (!autoAssign || qualifiedCandidates.length === 0) {
        return null;
      }
      const available = qualifiedCandidates.filter((c) => {
        const hasLeave = timeOffs.some(
          (to) =>
            to.staffId === c.staffId &&
            computeOverlapMinutes(winStart, winEnd, to.startAt, to.endAt) > 0,
        );
        return !hasLeave;
      });
      if (available.length === 0) {
        return null;
      }

      const sorted = [...available].sort((a, b) => {
        const minsA = simulatedMins.get(a.staffId) ?? 0;
        const minsB = simulatedMins.get(b.staffId) ?? 0;
        const pctA =
          (minsA + taskMinutes) / Math.max(1, capByStaff.get(a.staffId) ?? 480);
        const pctB =
          (minsB + taskMinutes) / Math.max(1, capByStaff.get(b.staffId) ?? 480);
        if (pctA !== pctB) return pctA - pctB;
        if (minsA !== minsB) return minsA - minsB;
        return a.staffId.localeCompare(b.staffId);
      });

      const best = sorted[0]!;
      const curMins = simulatedMins.get(best.staffId) ?? 0;
      const capMins = Math.max(1, capByStaff.get(best.staffId) ?? 480);
      const projectedPct = Math.round(((curMins + taskMinutes) / capMins) * 100);

      if (projectedPct > maxUtil) {
        if (!input.overrideCapacity) {
          throw new ConflictException(
            `All qualified staff exceed ${maxUtil}% utilization (lowest candidate "${best.displayName}" at ${projectedPct}%).`,
          );
        }
        this.assertCanOverrideCapacity(tenant);
        if (!input.overrideReason || input.overrideReason.trim().length < 3) {
          throw new BadRequestException(
            "overrideReason is required when overriding staff utilization limit.",
          );
        }
      }

      simulatedMins.set(best.staffId, curMins + taskMinutes);
      return {
        staffId: best.staffId,
        displayName: best.displayName,
        projectedUtilizationPct: projectedPct,
      };
    };

    const assignedTasks = await this.prismaService.raw.$transaction(async (tx) => {
      const results: PreorderAssignedTaskSummary[] = [];
      const workItemIds: string[] = [];
      const shiftIds = new Set<string>();
      const staffIds = new Set<string>();
      const batchIds = ensuredBatches.batches.map((b) => b.id);
      const now = new Date();

      for (const batch of ensuredBatches.batches) {
        let cursorTime = new Date(
          batch.scheduledStartAt?.getTime() ?? baseStart.getTime(),
        );

        if (batch.operations.length > 0) {
          for (const op of batch.operations) {
            const taskMinutes = Math.max(
              15,
              op.plannedSetupMinutes + op.plannedRunMinutes,
            );
            const taskStart = op.scheduledStartAt ?? cursorTime;
            const taskEnd =
              op.scheduledEndAt ??
              new Date(taskStart.getTime() + taskMinutes * 60_000);
            cursorTime = taskEnd;

            const existingWi = tx.workItem
              ? await tx.workItem.findFirst({
                  where: {
                    organizationId,
                    productionOperationId: op.id,
                  },
                })
              : null;

            let chosenStaffId =
              !input.rebalance && (op.assignedStaffId ?? existingWi?.assignedStaffId)
                ? (op.assignedStaffId ?? existingWi?.assignedStaffId ?? null)
                : null;
            let chosenStaffName: string | null = null;
            let projectedUtil: number | null = null;

            if (!chosenStaffId) {
              const picked = pickBalancedStaffForWindow(
                taskMinutes,
                taskStart,
                taskEnd,
              );
              if (picked) {
                chosenStaffId = picked.staffId;
                chosenStaffName = picked.displayName;
                projectedUtil = picked.projectedUtilizationPct;
              }
            } else {
              const found = qualifiedCandidates.find(
                (c) => c.staffId === chosenStaffId,
              );
              chosenStaffName = found?.displayName ?? null;
              projectedUtil = found?.utilizationPct ?? null;
            }

            if (tx.productionOperation?.update) {
              await tx.productionOperation.update({
                where: { id: op.id },
                data: {
                  assignedStaffId: chosenStaffId,
                  scheduledStartAt: taskStart,
                  scheduledEndAt: taskEnd,
                },
              });
            }

            let shiftInfo: {
              shiftId: string | null;
              shiftNumber: string | null;
              autoCreated: boolean;
            } = { shiftId: null, shiftNumber: null, autoCreated: false };

            if (chosenStaffId && autoCreateShifts) {
              shiftInfo = await this.ensureCoveringShiftInTx(tx, {
                organizationId,
                locationId: orderSnapshot.locationId,
                workCenterId: op.workCenterId ?? null,
                staffId: chosenStaffId,
                taskStart,
                taskEnd,
                requiredSkills: reqSkills,
                orderNumber: orderSnapshot.orderNumber,
                actorUserId,
              });
            }

            const finalShiftId =
              shiftInfo.shiftId ?? existingWi?.staffShiftId ?? null;

            let wiRecord: {
              id: string;
              itemNumber: string;
              title: string;
              status: string;
            } | null = null;

            if (tx.workItem) {
              if (existingWi) {
                wiRecord = await tx.workItem.update({
                  where: { id: existingWi.id },
                  data: {
                    orderId: orderSnapshot.id,
                    fulfillmentId: ensuredBatches.fulfillmentId,
                    productionBatchId: batch.id,
                    productionOperationId: op.id,
                    assignedStaffId: chosenStaffId,
                    assignedByUserId: chosenStaffId ? actorUserId : null,
                    staffShiftId: finalShiftId,
                    estimatedMinutes: taskMinutes,
                    scheduledStartAt: taskStart,
                    scheduledEndAt: taskEnd,
                    dueAt: orderSnapshot.scheduledTargetAt ?? taskEnd,
                    ...(chosenStaffId &&
                    existingWi.status === WorkItemStatus.BACKLOG
                      ? { status: WorkItemStatus.TODO }
                      : {}),
                  },
                });
              } else {
                wiRecord = await tx.workItem.create({
                  data: {
                    organizationId,
                    itemNumber: generateDocNumber("WI"),
                    title: `${orderSnapshot.orderNumber} / ${op.operationCode}: ${op.name}`,
                    description:
                      op.instructions ??
                      `Production task for pre-order ${orderSnapshot.orderNumber}`,
                    sourceType: WorkItemSourceType.PRODUCTION_OPERATION,
                    status: chosenStaffId
                      ? WorkItemStatus.TODO
                      : WorkItemStatus.BACKLOG,
                    priority: this.mapPriorityToWorkItem(batch.priority),
                    locationId: orderSnapshot.locationId,
                    assignedStaffId: chosenStaffId,
                    assignedByUserId: chosenStaffId ? actorUserId : null,
                    createdByUserId: actorUserId,
                    staffShiftId: finalShiftId,
                    workCenterId: op.workCenterId ?? null,
                    productionBatchId: batch.id,
                    productionOperationId: op.id,
                    fulfillmentId: ensuredBatches.fulfillmentId,
                    orderId: orderSnapshot.id,
                    requiredSkills: reqSkills,
                    estimatedMinutes: taskMinutes,
                    scheduledStartAt: taskStart,
                    scheduledEndAt: taskEnd,
                    dueAt: orderSnapshot.scheduledTargetAt ?? taskEnd,
                  },
                });
              }
            }

            if (wiRecord) {
              workItemIds.push(wiRecord.id);
            }
            if (finalShiftId) {
              shiftIds.add(finalShiftId);
            }
            if (chosenStaffId) {
              staffIds.add(chosenStaffId);
            }

            if (wiRecord) {
              results.push({
                workItemId: wiRecord.id,
                itemNumber: wiRecord.itemNumber,
                title: wiRecord.title,
                status: wiRecord.status,
                estimatedMinutes: taskMinutes,
                scheduledStartAt: taskStart.toISOString(),
                scheduledEndAt: taskEnd.toISOString(),
                productionBatchId: batch.id,
                productionOperationId: op.id,
                assignedStaffId: chosenStaffId,
                assignedStaffName: chosenStaffName,
                staffShiftId: finalShiftId,
                staffShiftNumber: shiftInfo.shiftNumber,
                shiftAutoCreated: shiftInfo.autoCreated,
                projectedUtilizationPct: projectedUtil,
              });
            }
          }
        } else {
          // Batch has no routing operations: create/assign a single batch-level production WorkItem
          const matchingLine = orderSnapshot.lines.find(
            (l) => l.id === batch.orderLineId,
          );
          const taskMinutes = Math.max(
            30,
            matchingLine?.estimatedProductionMinutes || 60,
          );
          const taskStart = cursorTime;
          const taskEnd = new Date(taskStart.getTime() + taskMinutes * 60_000);

          const existingWi = tx.workItem
            ? await tx.workItem.findFirst({
                where: {
                  organizationId,
                  productionBatchId: batch.id,
                  productionOperationId: null,
                },
              })
            : null;

          let chosenStaffId =
            !input.rebalance && existingWi?.assignedStaffId
              ? existingWi.assignedStaffId
              : null;
          let chosenStaffName: string | null = null;
          let projectedUtil: number | null = null;

          if (!chosenStaffId) {
            const picked = pickBalancedStaffForWindow(
              taskMinutes,
              taskStart,
              taskEnd,
            );
            if (picked) {
              chosenStaffId = picked.staffId;
              chosenStaffName = picked.displayName;
              projectedUtil = picked.projectedUtilizationPct;
            }
          } else {
            const found = qualifiedCandidates.find(
              (c) => c.staffId === chosenStaffId,
            );
            chosenStaffName = found?.displayName ?? null;
            projectedUtil = found?.utilizationPct ?? null;
          }

          let shiftInfo: {
            shiftId: string | null;
            shiftNumber: string | null;
            autoCreated: boolean;
          } = { shiftId: null, shiftNumber: null, autoCreated: false };

          if (chosenStaffId && autoCreateShifts) {
            shiftInfo = await this.ensureCoveringShiftInTx(tx, {
              organizationId,
              locationId: orderSnapshot.locationId,
              workCenterId: null,
              staffId: chosenStaffId,
              taskStart,
              taskEnd,
              requiredSkills: reqSkills,
              orderNumber: orderSnapshot.orderNumber,
              actorUserId,
            });
          }

          const finalShiftId =
            shiftInfo.shiftId ?? existingWi?.staffShiftId ?? null;

          let wiRecord: {
            id: string;
            itemNumber: string;
            title: string;
            status: string;
          } | null = null;

          if (tx.workItem) {
            if (existingWi) {
              wiRecord = await tx.workItem.update({
                where: { id: existingWi.id },
                data: {
                  orderId: orderSnapshot.id,
                  fulfillmentId: ensuredBatches.fulfillmentId,
                  assignedStaffId: chosenStaffId,
                  assignedByUserId: chosenStaffId ? actorUserId : null,
                  staffShiftId: finalShiftId,
                  estimatedMinutes: taskMinutes,
                  scheduledStartAt: taskStart,
                  scheduledEndAt: taskEnd,
                  dueAt: orderSnapshot.scheduledTargetAt ?? taskEnd,
                  ...(chosenStaffId &&
                  existingWi.status === WorkItemStatus.BACKLOG
                    ? { status: WorkItemStatus.TODO }
                    : {}),
                },
              });
            } else {
              wiRecord = await tx.workItem.create({
                data: {
                  organizationId,
                  itemNumber: generateDocNumber("WI"),
                  title: `Produce ${orderSnapshot.orderNumber} — ${batch.name}`,
                  description: `Pre-order batch ${batch.batchNumber} production task`,
                  sourceType: WorkItemSourceType.PRODUCTION_OPERATION,
                  status: chosenStaffId
                    ? WorkItemStatus.TODO
                    : WorkItemStatus.BACKLOG,
                  priority: this.mapPriorityToWorkItem(batch.priority),
                  locationId: orderSnapshot.locationId,
                  assignedStaffId: chosenStaffId,
                  assignedByUserId: chosenStaffId ? actorUserId : null,
                  createdByUserId: actorUserId,
                  staffShiftId: finalShiftId,
                  productionBatchId: batch.id,
                  fulfillmentId: ensuredBatches.fulfillmentId,
                  orderId: orderSnapshot.id,
                  requiredSkills: reqSkills,
                  estimatedMinutes: taskMinutes,
                  scheduledStartAt: taskStart,
                  scheduledEndAt: taskEnd,
                  dueAt: orderSnapshot.scheduledTargetAt ?? taskEnd,
                },
              });
            }
          }

          if (wiRecord) {
            workItemIds.push(wiRecord.id);
            results.push({
              workItemId: wiRecord.id,
              itemNumber: wiRecord.itemNumber,
              title: wiRecord.title,
              status: wiRecord.status,
              estimatedMinutes: taskMinutes,
              scheduledStartAt: taskStart.toISOString(),
              scheduledEndAt: taskEnd.toISOString(),
              productionBatchId: batch.id,
              productionOperationId: null,
              assignedStaffId: chosenStaffId,
              assignedStaffName: chosenStaffName,
              staffShiftId: finalShiftId,
              staffShiftNumber: shiftInfo.shiftNumber,
              shiftAutoCreated: shiftInfo.autoCreated,
              projectedUtilizationPct: projectedUtil,
            });
          }
          if (finalShiftId) {
            shiftIds.add(finalShiftId);
          }
          if (chosenStaffId) {
            staffIds.add(chosenStaffId);
          }
        }

        if (tx.productionBatch?.update) {
          await tx.productionBatch.update({
            where: { id: batch.id },
            data: {
              scheduledStartAt: baseStart,
              scheduledEndAt: cursorTime,
              updatedByUserId: actorUserId,
            },
          });
        }
      }

      await tx.order.update({
        where: { id: orderSnapshot.id },
        data: {
          planningStatus:
            batchIds.length > 0
              ? OrderPlanningStatus.IN_PRODUCTION
              : orderSnapshot.planningStatus,
          metadata: this.mergeOrderWorkflowMetadata(orderSnapshot.metadata, {
            stage: batchIds.length > 0 ? "IN_PRODUCTION" : "READY",
            materialsReady: true,
            shortfalls: [],
            batchIds,
            workItemIds,
            assignedShiftIds: Array.from(shiftIds),
            assignedStaffIds: Array.from(staffIds),
            scheduledNotifiedAt: now.toISOString(),
          }),
          updatedByUserId: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "order_planning.preorder_production_scheduled",
          resourceType: "Order",
          resourceId: orderSnapshot.id,
          metadata: {
            orderNumber: orderSnapshot.orderNumber,
            batchIds,
            workItemIds,
            assignedShiftIds: Array.from(shiftIds),
            assignedStaffIds: Array.from(staffIds),
            rebalance: Boolean(input.rebalance),
            notes: input.notes ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        results,
        batchIds,
        workItemIds,
        assignedShiftIds: Array.from(shiftIds),
        assignedStaffIds: Array.from(staffIds),
      };
    });

    const prevMeta = this.readPreorderWorkflowMeta(orderSnapshot.metadata);
    const shouldNotify = Boolean(input.rebalance) || !prevMeta.scheduledNotifiedAt;

    if (shouldNotify && assignedTasks.results.length > 0) {
      const staffCount = assignedTasks.assignedStaffIds.length;
      const shiftCount = assignedTasks.assignedShiftIds.length;
      await this.emitPreorderWorkflowNotification({
        organizationId,
        orderId: orderSnapshot.id,
        orderNumber: orderSnapshot.orderNumber,
        eventType: "PREORDER_PRODUCTION_SCHEDULED",
        subject: `Production tasks & shifts scheduled for ${orderSnapshot.orderNumber}`,
        message: `Scheduled ${assignedTasks.results.length} production task(s) across ${staffCount} staff member(s) and ${shiftCount} shift(s) for pre-order ${orderSnapshot.orderNumber}.`,
        targetRoles: ["owner", "admin", "manager", "staff"],
        payload: {
          batchIds: assignedTasks.batchIds,
          workItemIds: assignedTasks.workItemIds,
          assignedShiftIds: assignedTasks.assignedShiftIds,
          assignedStaffIds: assignedTasks.assignedStaffIds,
        },
        actorUserId,
      });
    }

    void this.temporalService
      ?.signalPreorderScheduleUpdated(organizationId, orderSnapshot.id, {
        batchIds: assignedTasks.batchIds,
        workItemIds: assignedTasks.workItemIds,
        assignedShiftIds: assignedTasks.assignedShiftIds,
        assignedStaffIds: assignedTasks.assignedStaffIds,
      })
      .catch(() => undefined);

    if (input.createPrepJob && ensuredBatches.fulfillmentId) {
      try {
        await this.staffJobsService.convertFulfillmentToJob(
          tenant,
          ensuredBatches.fulfillmentId,
          {},
          ipAddress,
        );
      } catch {
        // Non-blocking if job exists
      }
    }

    const overview = await this.getPreorderWorkflowStatus(tenant, orderId);
    return {
      overview,
      assignedTasks: assignedTasks.results,
    };
  }

  async restockAndResumePreorder(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: RestockAndResumePreorderInput = {},
    ipAddress?: string,
  ): Promise<{
    resumed: boolean;
    materialsReady: boolean;
    shortfalls: MaterialShortfallDetail[];
    overview: PreorderWorkflowOverviewResponse;
  }> {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = isRealActorUserId(tenant.userId) ? tenant.userId : null;

    if (input.adjustments && input.adjustments.length > 0) {
      const canAdjust = hasOrganizationPermission(
        tenant.role,
        { inventory: ["adjust"] },
        tenant.grantedScopes,
      );
      if (!canAdjust) {
        throw new ForbiddenException(
          "Insufficient permissions to adjust inventory stock levels.",
        );
      }
    }

    const checkResult = await this.prismaService.raw.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          location: { select: { id: true, name: true } },
          lines: true,
        },
      });
      if (!order) {
        throw new NotFoundException("Order was not found.");
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException("Cannot restock a cancelled order.");
      }

      const targetLocationId = input.locationId ?? order.locationId;
      const now = new Date();

      if (input.adjustments && input.adjustments.length > 0) {
        for (const adj of input.adjustments) {
          if (adj.quantityDelta <= 0) {
            throw new BadRequestException(
              "Restock adjustment quantityDelta must be positive.",
            );
          }

          const existingBal = await tx.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: adj.itemId,
                locationId: targetLocationId,
              },
            },
          });

          const nextOnHand = (existingBal?.onHandQty ?? 0) + adj.quantityDelta;
          await tx.stockBalance.upsert({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: adj.itemId,
                locationId: targetLocationId,
              },
            },
            update: {
              onHandQty: nextOnHand,
            },
            create: {
              organizationId,
              itemId: adj.itemId,
              locationId: targetLocationId,
              onHandQty: nextOnHand,
              reservedQty: 0,
            },
          });

          if (tx.stockMovement?.create) {
            await tx.stockMovement.create({
              data: {
                organizationId,
                itemId: adj.itemId,
                locationId: targetLocationId,
                type: StockMovementType.ADJUSTMENT,
                quantityDelta: adj.quantityDelta,
                balanceAfter: nextOnHand,
                referenceType: "Order",
                referenceId: order.id,
                reason:
                  adj.reason?.trim() ||
                  input.notes?.trim() ||
                  `Pre-order restock for ${order.orderNumber}`,
                actorUserId,
              },
            });
          }
        }
      }

      const readiness = await this.computeOrderMaterialReadinessInTx(tx, {
        organizationId,
        locationId: order.locationId,
        lines: order.lines.map((l) => ({
          id: l.id,
          itemId: l.itemId,
          sku: l.sku,
          name: l.name,
          isCustom: l.isCustom,
          orderedBaseQty: l.orderedBaseQty,
          reservedBaseQty: l.reservedBaseQty,
          fulfilledBaseQty: l.fulfilledBaseQty,
          productionRequiredBaseQty: l.productionRequiredBaseQty,
          customBomId: l.customBomId,
        })),
      });

      const prevMeta = this.readPreorderWorkflowMeta(order.metadata);
      await tx.order.update({
        where: { id: order.id },
        data: {
          planningStatus: readiness.materialsReady
            ? order.planningStatus
            : OrderPlanningStatus.AWAITING_RESTOCK,
          metadata: this.mergeOrderWorkflowMetadata(order.metadata, {
            stage: readiness.materialsReady
              ? "MATERIALS_READY"
              : "AWAITING_RESTOCK",
            materialsReady: readiness.materialsReady,
            shortfalls: readiness.shortfalls,
            restockCount: (prevMeta.restockCount ?? 0) + 1,
            ...(readiness.materialsReady
              ? { restockNotifiedAt: now.toISOString() }
              : { lastShortfallNotifiedAt: now.toISOString() }),
          }),
          updatedByUserId: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "order_planning.preorder_restock_checked",
          resourceType: "Order",
          resourceId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            materialsReady: readiness.materialsReady,
            shortfalls: readiness.shortfalls,
            adjustmentsCount: input.adjustments?.length ?? 0,
            notes: input.notes ?? null,
          } as unknown as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        locationId: order.locationId,
        locationName: order.location.name,
        needsProduction: readiness.needsProduction,
        materialsReady: readiness.materialsReady,
        shortfalls: readiness.shortfalls,
      };
    });

    const restockedItemIds = input.adjustments?.map((a) => a.itemId);

    if (!checkResult.materialsReady) {
      const shortfallSummary = checkResult.shortfalls
        .map((s) => `${s.sku} (short ${s.shortfallQty} of ${s.requiredQty})`)
        .join(", ");
      await this.emitPreorderWorkflowNotification({
        organizationId,
        orderId: checkResult.orderId,
        orderNumber: checkResult.orderNumber,
        eventType: "PREORDER_RESTOCK_REQUIRED",
        subject: `Pre-order ${checkResult.orderNumber} still needs materials`,
        message: `After restock check, pre-order ${checkResult.orderNumber} still has raw material shortfalls at ${checkResult.locationName}: ${shortfallSummary}.`,
        targetRoles: ["owner", "admin", "manager"],
        payload: { shortfalls: checkResult.shortfalls },
        actorUserId,
      });

      void this.temporalService
        ?.signalPreorderMaterialsRestocked(organizationId, orderId, {
          restockedItemIds,
          notes: input.notes ?? undefined,
        })
        .catch(() => undefined);

      const overview = await this.getPreorderWorkflowStatus(tenant, orderId);
      return {
        resumed: false,
        materialsReady: false,
        shortfalls: checkResult.shortfalls,
        overview,
      };
    }

    await this.emitPreorderWorkflowNotification({
      organizationId,
      orderId: checkResult.orderId,
      orderNumber: checkResult.orderNumber,
      eventType: "PREORDER_MATERIALS_RESTOCKED",
      subject: `Materials restocked for pre-order ${checkResult.orderNumber}`,
      message: `All required components for pre-order ${checkResult.orderNumber} are now in stock at ${checkResult.locationName}. Scheduling production and staff shifts.`,
      targetRoles: ["owner", "admin", "manager"],
      payload: {
        locationId: checkResult.locationId,
        restockedItemIds,
      },
      actorUserId,
    });

    if (checkResult.needsProduction) {
      await this.schedulePreorderProductionAndShifts(
        tenant,
        orderId,
        {
          autoAssignOperators: input.autoAssignOperators ?? true,
          autoCreateShifts: input.autoCreateShifts ?? true,
          maxUtilizationPct: input.maxUtilizationPct,
          overrideCapacity: input.overrideCapacity,
          overrideReason: input.overrideReason,
          notes: input.notes,
        },
        ipAddress,
      );
    } else {
      await this.finalizePreorderReadyFromWorkflow(organizationId, orderId);
    }

    void this.temporalService
      ?.signalPreorderMaterialsRestocked(organizationId, orderId, {
        restockedItemIds,
        notes: input.notes ?? undefined,
      })
      .catch(() => undefined);

    const overview = await this.getPreorderWorkflowStatus(tenant, orderId);
    return {
      resumed: true,
      materialsReady: true,
      shortfalls: [],
      overview,
    };
  }

  async completePreorderProduction(
    tenant: AuthenticatedOrganization,
    orderId: string,
    input: CompletePreorderProductionInput = {},
    ipAddress?: string,
  ): Promise<PreorderWorkflowOverviewResponse> {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const actorUserId = isRealActorUserId(tenant.userId) ? tenant.userId : null;

    const completed = await this.prismaService.raw.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          location: { select: { id: true, name: true } },
          lines: true,
          fulfillment: true,
          productionBatches: {
            where: { status: { not: ProductionBatchStatus.CANCELLED } },
            include: { operations: true },
          },
        },
      });
      if (!order) {
        throw new NotFoundException("Order was not found.");
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException(
          "Cannot complete production for a cancelled order.",
        );
      }

      const now = new Date();
      for (const batch of order.productionBatches) {
        for (const op of batch.operations) {
          if (
            op.status !== ProductionOperationStatus.COMPLETED &&
            op.status !== ProductionOperationStatus.CANCELLED &&
            tx.productionOperation?.update
          ) {
            await tx.productionOperation.update({
              where: { id: op.id },
              data: {
                status: ProductionOperationStatus.COMPLETED,
                completedQty: op.plannedQty,
                completedAt: now,
              },
            });
          }
        }

        if (
          batch.status !== ProductionBatchStatus.COMPLETED &&
          batch.status !== ProductionBatchStatus.CLOSED &&
          tx.productionBatch?.update
        ) {
          const outputQty = input.actualOutputQty ?? batch.plannedOutputQty;
          await tx.productionBatch.update({
            where: { id: batch.id },
            data: {
              status: ProductionBatchStatus.COMPLETED,
              actualOutputQty: outputQty,
              completedAt: now,
              ...(input.waivePendingQcCheckpoints
                ? {
                    qcStatus: ProductionQcStatus.PASSED,
                    qcReleasedAt: now,
                    qcReleasedByUserId: actorUserId,
                  }
                : {}),
              updatedByUserId: actorUserId,
            },
          });
        }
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
                WorkItemStatus.IN_REVIEW,
              ],
            },
          },
          data: {
            status: WorkItemStatus.DONE,
            completedAt: now,
            ...(input.notes ? { completionNotes: input.notes } : {}),
          },
        });
      }

      // Reserve produced units onto order lines if needed
      for (const line of order.lines) {
        const needed = Math.max(0, line.orderedBaseQty - line.fulfilledBaseQty);
        if (line.reservedBaseQty < needed && tx.orderLine?.update) {
          await tx.orderLine.update({
            where: { id: line.id },
            data: { reservedBaseQty: needed },
          });
        }
      }

      if (tx.orderCapacityReservation?.updateMany) {
        await tx.orderCapacityReservation.updateMany({
          where: {
            organizationId,
            orderId: order.id,
            status: CapacityReservationStatus.ACTIVE,
          },
          data: {
            status: CapacityReservationStatus.CONSUMED,
            consumedAt: now,
          },
        });
      }

      let fulfillmentId: string | null = order.fulfillment?.id ?? null;
      if (
        order.fulfillment &&
        order.fulfillment.status !== FulfillmentStatus.COMPLETED &&
        order.fulfillment.status !== FulfillmentStatus.CANCELLED
      ) {
        await tx.orderFulfillment.update({
          where: { id: order.fulfillment.id },
          data: {
            status: FulfillmentStatus.READY,
            stockReserved: true,
            readyAt: order.fulfillment.readyAt ?? now,
            updatedByUserId: actorUserId,
          },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          planningStatus: OrderPlanningStatus.READY,
          metadata: this.mergeOrderWorkflowMetadata(order.metadata, {
            stage: "READY",
            materialsReady: true,
            shortfalls: [],
            readyNotifiedAt: now.toISOString(),
          }),
          updatedByUserId: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: "order_planning.preorder_production_completed",
          resourceType: "Order",
          resourceId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            batchIds: order.productionBatches.map((b) => b.id),
            fulfillmentId,
            notes: input.notes ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        locationName: order.location.name,
        fulfillmentId,
      };
    });

    await this.emitPreorderWorkflowNotification({
      organizationId,
      orderId: completed.orderId,
      orderNumber: completed.orderNumber,
      eventType: "PREORDER_READY",
      subject: `Pre-order ${completed.orderNumber} production complete & ready`,
      message: `Production for pre-order ${completed.orderNumber} at ${completed.locationName} is complete. The order is now marked READY for customer pickup or delivery.`,
      targetRoles: ["owner", "admin", "manager", "staff"],
      payload: {
        fulfillmentId: completed.fulfillmentId,
      },
      actorUserId,
    });

    if (
      completed.fulfillmentId &&
      this.notificationsService?.dispatchFulfillmentNotification
    ) {
      try {
        await this.notificationsService.dispatchFulfillmentNotification(
          tenant,
          {
            fulfillmentId: completed.fulfillmentId,
            eventType: NotificationEventType.PREORDER_READY,
            triggerSource: "AUTO",
          },
          ipAddress,
        );
      } catch {
        // Non-blocking customer notification
      }
    }

    void this.temporalService
      ?.signalPreorderProductionCompleted(organizationId, orderId, {})
      .catch(() => undefined);

    return this.getPreorderWorkflowStatus(tenant, orderId);
  }

  async getPreorderWorkflowStatus(
    tenant: AuthenticatedOrganization,
    orderId: string,
  ): Promise<PreorderWorkflowOverviewResponse> {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const order = await this.prismaService.raw.order.findFirst({
      where: { id: orderId, organizationId },
      include: {
        productionBatches: {
          where: { status: { not: ProductionBatchStatus.CANCELLED } },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!order) {
      throw new NotFoundException("Order was not found.");
    }

    const workItems = this.prismaService.raw.workItem
      ? await this.prismaService.raw.workItem.findMany({
          where: {
            organizationId,
            orderId: order.id,
            status: { not: WorkItemStatus.CANCELLED },
          },
          include: {
            assignedStaff: { select: { id: true, displayName: true } },
            staffShift: {
              select: {
                id: true,
                shiftNumber: true,
                staffId: true,
                status: true,
                startAt: true,
                endAt: true,
                plannedWorkMinutes: true,
                staff: { select: { displayName: true } },
              },
            },
          },
          orderBy: { createdAt: "asc" },
        })
      : [];

    const workflowMeta = this.readPreorderWorkflowMeta(order.metadata);
    const workflowId = buildOrgWorkflowId(
      organizationId,
      "PREORDER_PRODUCTION",
      order.id,
    );

    const [workflowRun, temporalState] = await Promise.all([
      this.prismaService.raw.organizationWorkflowRun
        ? this.prismaService.raw.organizationWorkflowRun.findFirst({
            where: { organizationId, workflowId },
            orderBy: { startedAt: "desc" },
            select: {
              workflowId: true,
              status: true,
              startedAt: true,
              completedAt: true,
            },
          })
        : Promise.resolve(null),
      this.temporalService
        ? this.temporalService
            .queryPreorderWorkflowState(organizationId, order.id)
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const shiftMap = new Map<
      string,
      PreorderWorkflowOverviewResponse["assignedShifts"][number]
    >();
    for (const wi of workItems) {
      const sh = (
        wi as {
          staffShift?: {
            id: string;
            shiftNumber: string;
            staffId: string | null;
            status: string;
            startAt: Date;
            endAt: Date;
            plannedWorkMinutes: number;
            staff?: { displayName: string } | null;
          } | null;
        }
      ).staffShift;
      if (sh && !shiftMap.has(sh.id)) {
        shiftMap.set(sh.id, {
          id: sh.id,
          shiftNumber: sh.shiftNumber,
          staffId: sh.staffId,
          staffName: sh.staff?.displayName ?? null,
          status: sh.status,
          startAt: sh.startAt,
          endAt: sh.endAt,
          plannedWorkMinutes: sh.plannedWorkMinutes,
        });
      }
    }

    if (
      shiftMap.size === 0 &&
      workflowMeta.assignedShiftIds &&
      workflowMeta.assignedShiftIds.length > 0 &&
      this.prismaService.raw.staffShift
    ) {
      const extraShifts = await this.prismaService.raw.staffShift.findMany({
        where: {
          organizationId,
          id: { in: workflowMeta.assignedShiftIds },
        },
        include: { staff: { select: { displayName: true } } },
      });
      for (const sh of extraShifts) {
        if (!shiftMap.has(sh.id)) {
          shiftMap.set(sh.id, {
            id: sh.id,
            shiftNumber: sh.shiftNumber,
            staffId: sh.staffId,
            staffName:
              (sh as { staff?: { displayName?: string } | null }).staff
                ?.displayName ?? null,
            status: sh.status,
            startAt: sh.startAt,
            endAt: sh.endAt,
            plannedWorkMinutes: sh.plannedWorkMinutes,
          });
        }
      }
    }

    const derivedStage: PreorderWorkflowOverviewResponse["stage"] =
      order.planningStatus === OrderPlanningStatus.CANCELLED
        ? "CANCELLED"
        : order.planningStatus === OrderPlanningStatus.READY
          ? "READY"
          : order.planningStatus === OrderPlanningStatus.AWAITING_RESTOCK
            ? "AWAITING_RESTOCK"
            : order.planningStatus === OrderPlanningStatus.IN_PRODUCTION
              ? "IN_PRODUCTION"
              : (workflowMeta.stage ?? "INITIALIZING");

    return {
      organizationId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      planningStatus: order.planningStatus,
      workflowId,
      stage: derivedStage,
      materialsReady:
        workflowMeta.materialsReady ??
        order.planningStatus !== OrderPlanningStatus.AWAITING_RESTOCK,
      shortfalls: workflowMeta.shortfalls ?? [],
      batches: order.productionBatches.map((b) => ({
        id: b.id,
        batchNumber: b.batchNumber,
        status: b.status,
        qcStatus: b.qcStatus,
        plannedOutputQty: b.plannedOutputQty,
        actualOutputQty: b.actualOutputQty,
      })),
      workItems: workItems.map((wi) => {
        const typedWi = wi as typeof wi & {
          assignedStaff?: { displayName?: string } | null;
          staffShift?: { shiftNumber?: string } | null;
        };
        return {
          id: wi.id,
          itemNumber: wi.itemNumber,
          title: wi.title,
          status: wi.status,
          assignedStaffId: wi.assignedStaffId,
          assignedStaffName: typedWi.assignedStaff?.displayName ?? null,
          staffShiftId: wi.staffShiftId,
          staffShiftNumber: typedWi.staffShift?.shiftNumber ?? null,
          estimatedMinutes: wi.estimatedMinutes,
          scheduledStartAt: wi.scheduledStartAt,
          scheduledEndAt: wi.scheduledEndAt,
        };
      }),
      assignedShifts: Array.from(shiftMap.values()),
      temporalState,
      workflowRun,
    };
  }

  async handleInventoryRestockedForPreorders(
    event: PreorderInventoryRestockEvent,
  ): Promise<{ checkedCount: number; resumedOrderIds: string[] }> {
    if (!this.prismaService.raw.order?.findMany) {
      return { checkedCount: 0, resumedOrderIds: [] };
    }

    const pausedOrders = await this.prismaService.raw.order.findMany({
      where: {
        organizationId: event.organizationId,
        planningStatus: OrderPlanningStatus.AWAITING_RESTOCK,
        status: { not: OrderStatus.CANCELLED },
        ...(event.locationId ? { locationId: event.locationId } : {}),
      },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    const systemTenant = this.buildSystemTenant(
      event.organizationId,
      event.actorUserId,
    );
    const resumedOrderIds: string[] = [];

    for (const ord of pausedOrders) {
      try {
        const res = await this.restockAndResumePreorder(systemTenant, ord.id, {
          autoAssignOperators: true,
          autoCreateShifts: true,
          notes: event.notes ?? event.restockSource ?? "Inventory restocked",
        });
        if (res.resumed) {
          resumedOrderIds.push(ord.id);
        }
      } catch {
        // Non-blocking across multiple waiting pre-orders
      }
    }

    return {
      checkedCount: pausedOrders.length,
      resumedOrderIds,
    };
  }

  async evaluatePreorderStockForWorkflow(
    organizationId: string,
    orderId: string,
    options: { notifyOnPlaced?: boolean; notifyOnShortfall?: boolean } = {},
  ) {
    const order = await this.prismaService.raw.order.findFirst({
      where: { id: orderId, organizationId },
      include: {
        location: { select: { id: true, name: true } },
        lines: true,
      },
    });

    if (!order) {
      return {
        exists: false,
        cancelled: false,
        alreadyReady: false,
        materialsReady: false,
        orderNumber: null,
        planningStatus: "NOT_FOUND",
        shortfalls: [],
      };
    }

    if (order.status === OrderStatus.CANCELLED) {
      return {
        exists: true,
        cancelled: true,
        alreadyReady: false,
        materialsReady: false,
        orderNumber: order.orderNumber,
        planningStatus: order.planningStatus,
        shortfalls: [],
      };
    }

    if (
      order.planningStatus === OrderPlanningStatus.READY ||
      order.status === OrderStatus.FULFILLED ||
      order.status === OrderStatus.COMPLETED
    ) {
      return {
        exists: true,
        cancelled: false,
        alreadyReady: true,
        materialsReady: true,
        orderNumber: order.orderNumber,
        planningStatus: order.planningStatus,
        shortfalls: [],
      };
    }

    const readiness = await this.prismaService.raw.$transaction(async (tx) => {
      const check = await this.computeOrderMaterialReadinessInTx(tx, {
        organizationId,
        locationId: order.locationId,
        lines: order.lines.map((l) => ({
          id: l.id,
          itemId: l.itemId,
          sku: l.sku,
          name: l.name,
          isCustom: l.isCustom,
          orderedBaseQty: l.orderedBaseQty,
          reservedBaseQty: l.reservedBaseQty,
          fulfilledBaseQty: l.fulfilledBaseQty,
          productionRequiredBaseQty: l.productionRequiredBaseQty,
          customBomId: l.customBomId,
        })),
      });

      const prevMeta = this.readPreorderWorkflowMeta(order.metadata);
      const nextStatus =
        !check.materialsReady && check.needsProduction
          ? OrderPlanningStatus.AWAITING_RESTOCK
          : order.planningStatus;

      const nowIso = new Date().toISOString();
      const shouldRecordPlaced =
        Boolean(options.notifyOnPlaced) && !prevMeta.placedNotifiedAt;
      const shouldRecordShortfall =
        !check.materialsReady &&
        Boolean(options.notifyOnShortfall) &&
        !prevMeta.lastShortfallNotifiedAt;

      await tx.order.update({
        where: { id: order.id },
        data: {
          planningStatus: nextStatus,
          metadata: this.mergeOrderWorkflowMetadata(order.metadata, {
            stage:
              !check.materialsReady && check.needsProduction
                ? "AWAITING_RESTOCK"
                : order.planningStatus === OrderPlanningStatus.IN_PRODUCTION
                  ? "IN_PRODUCTION"
                  : "MATERIALS_READY",
            materialsReady: check.materialsReady,
            shortfalls: check.shortfalls,
            ...(shouldRecordPlaced ? { placedNotifiedAt: nowIso } : {}),
            ...(shouldRecordShortfall
              ? { lastShortfallNotifiedAt: nowIso }
              : {}),
          }),
        },
      });

      return {
        ...check,
        nextStatus,
        shouldNotifyPlaced: shouldRecordPlaced,
        shouldNotifyShortfall: shouldRecordShortfall,
      };
    });

    if (readiness.shouldNotifyPlaced) {
      await this.emitPreorderWorkflowNotification({
        organizationId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        eventType: "PREORDER_PLACED",
        subject: `Pre-order ${order.orderNumber} placed at ${order.location.name}`,
        message: `Pre-order ${order.orderNumber} requires production/fulfillment processing at ${order.location.name}.`,
        targetRoles: ["owner", "admin", "manager"],
      });
    }

    if (readiness.shouldNotifyShortfall) {
      const shortfallSummary = readiness.shortfalls
        .map((s) => `${s.sku} (short ${s.shortfallQty} of ${s.requiredQty})`)
        .join(", ");
      await this.emitPreorderWorkflowNotification({
        organizationId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        eventType: "PREORDER_RESTOCK_REQUIRED",
        subject: `Restock required for pre-order ${order.orderNumber}`,
        message: `Pre-order ${order.orderNumber} is paused awaiting raw material restock at ${order.location.name}: ${shortfallSummary}.`,
        targetRoles: ["owner", "admin", "manager"],
        payload: { shortfalls: readiness.shortfalls },
      });
    }

    return {
      exists: true,
      cancelled: false,
      alreadyReady: !readiness.needsProduction && readiness.materialsReady,
      materialsReady: readiness.materialsReady,
      orderNumber: order.orderNumber,
      planningStatus: readiness.nextStatus,
      shortfalls: readiness.shortfalls,
    };
  }

  async prepareAndSchedulePreorderFromWorkflow(
    organizationId: string,
    orderId: string,
    options: {
      autoAssignOperators?: boolean;
      maxStaffUtilizationPct?: number;
    } = {},
  ) {
    const evalCheck = await this.evaluatePreorderStockForWorkflow(
      organizationId,
      orderId,
      { notifyOnPlaced: false, notifyOnShortfall: false },
    );

    if (!evalCheck.materialsReady) {
      return {
        ok: false,
        materialsReady: false,
        planningStatus: evalCheck.planningStatus,
        batchIds: [],
        workItemIds: [],
        assignedShiftIds: [],
        assignedStaffIds: [],
        shortfalls: evalCheck.shortfalls,
      };
    }

    const systemTenant = this.buildSystemTenant(organizationId);
    const { overview } = await this.schedulePreorderProductionAndShifts(
      systemTenant,
      orderId,
      {
        autoAssignOperators: options.autoAssignOperators ?? true,
        autoCreateShifts: true,
        maxUtilizationPct: options.maxStaffUtilizationPct,
      },
    );

    return {
      ok: true,
      materialsReady: true,
      planningStatus: overview.planningStatus,
      batchIds: overview.batches.map((b) => b.id),
      workItemIds: overview.workItems.map((w) => w.id),
      assignedShiftIds: overview.assignedShifts.map((s) => s.id),
      assignedStaffIds: Array.from(
        new Set(
          overview.workItems
            .map((w) => w.assignedStaffId)
            .filter((id): id is string => Boolean(id)),
        ),
      ),
      shortfalls: [],
    };
  }

  async finalizePreorderReadyFromWorkflow(
    organizationId: string,
    orderId: string,
  ) {
    const systemTenant = this.buildSystemTenant(organizationId);
    const order = await this.prismaService.raw.order.findFirst({
      where: { id: orderId, organizationId },
      select: { id: true, metadata: true, planningStatus: true },
    });
    if (!order) {
      return {
        ok: false,
        orderId,
        planningStatus: "NOT_FOUND",
        fulfillmentStatus: "NOT_FOUND",
        readyNotified: false,
      };
    }

    const prevMeta = this.readPreorderWorkflowMeta(order.metadata);
    const overview = await this.completePreorderProduction(
      systemTenant,
      orderId,
      { waivePendingQcCheckpoints: false },
    );
    const timeline = await this.getOrderTrackingTimeline(systemTenant, orderId);

    return {
      ok: true,
      orderId: overview.orderId,
      planningStatus: overview.planningStatus,
      fulfillmentStatus: timeline.fulfillment?.status ?? "READY",
      readyNotified: !prevMeta.readyNotifiedAt,
    };
  }

  async handlePreorderDepositSatisfied(event: {
    organizationId: string;
    orderId: string;
    actorUserId?: string | null;
    ipAddress?: string | null;
  }) {
    const { organizationId, orderId } = event;
    const [settings, order] = await Promise.all([
      this.prismaService.raw.fulfillmentSettings?.findUnique({
        where: { organizationId },
        select: { preorderProductionRouting: true },
      }),
      this.prismaService.raw.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          fulfillment: {
            select: {
              id: true,
              depositRequiredCents: true,
              status: true,
            },
          },
          productionBatches: {
            where: { status: { not: ProductionBatchStatus.CANCELLED } },
            select: { id: true },
          },
        },
      }),
    ]);

    if (
      !settings ||
      settings.preorderProductionRouting !==
        PreorderProductionRouting.AUTO_AFTER_DEPOSIT
    ) {
      return { triggered: false, reason: "ROUTING_NOT_DEPOSIT_GATED" };
    }
    if (
      !order ||
      (order.orderType !== OrderType.PREORDER &&
        order.orderType !== OrderType.CUSTOM)
    ) {
      return { triggered: false, reason: "NOT_PREORDER" };
    }
    if (order.status === OrderStatus.CANCELLED) {
      return { triggered: false, reason: "CANCELLED" };
    }
    if (order.productionBatches.length > 0) {
      return { triggered: false, reason: "ALREADY_BATCHED" };
    }
    if (
      order.planningStatus !== OrderPlanningStatus.UNPLANNED &&
      order.planningStatus !== OrderPlanningStatus.PENDING_REVIEW
    ) {
      return { triggered: false, reason: "ALREADY_PLANNED" };
    }

    const depositRequired =
      order.fulfillment?.depositRequiredCents ??
      order.depositRequiredCents ??
      0;
    const depositMet =
      depositRequired > 0
        ? order.paidAmountCents >= depositRequired
        : order.paidAmountCents > 0;
    if (!depositMet) {
      return { triggered: false, reason: "DEPOSIT_NOT_MET" };
    }

    await this.prismaService.raw.order.update({
      where: { id: order.id },
      data: { autoPlanProduction: true },
    });

    const systemTenant = this.buildSystemTenant(organizationId);
    const actorTenant: AuthenticatedOrganization = event.actorUserId
      ? { ...systemTenant, userId: event.actorUserId }
      : systemTenant;

    try {
      await this.schedulePreorderProductionAndShifts(
        actorTenant,
        order.id,
        {
          autoAssignOperators: true,
          autoCreateShifts: true,
          createPrepJob: false,
        },
        event.ipAddress ?? undefined,
      );
      return { triggered: true, reason: "SCHEDULED" };
    } catch {
      return { triggered: false, reason: "SCHEDULE_DEFERRED" };
    }
  }
}
