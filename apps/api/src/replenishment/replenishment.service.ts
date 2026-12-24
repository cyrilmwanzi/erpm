import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  ItemStatus,
  ItemType,
  LocationStatus,
  LowStockAlertSeverity,
  LowStockAlertStatus,
  NotificationSeverity,
  Prisma,
  PurchaseOrderStatus,
  ReplenishmentDraftScope,
  ReplenishmentDraftStatus,
  StaffNotificationCategory,
  SupplierStatus,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import { StaffNotificationsService } from "../notifications/staff-notifications.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { resolveEffectiveLowStockThreshold } from "./low-stock.utils.js";

export interface UpdateLowStockPolicyInput {
  defaultReorderPoint?: number;
  defaultTargetStockQty?: number | null;
  scanIntervalMinutes?: number;
  isScannerActive?: boolean;
}

export interface UpsertLocationThresholdOverrideInput {
  itemId: string;
  locationId: string;
  reorderPointOverride?: number | null;
  targetStockQtyOverride?: number | null;
  lowStockAlertsEnabled?: boolean;
}

export interface ListLowStockAlertsQuery {
  status?: LowStockAlertStatus;
  severity?: LowStockAlertSeverity;
  locationId?: string;
  itemId?: string;
  itemType?: ItemType;
  limit: number;
  cursor?: string;
}

export interface CreateReplenishmentDraftInput {
  title?: string;
  scope: ReplenishmentDraftScope;
  locationId?: string | null;
  notes?: string | null;
  populateFromLowStock?: boolean;
  lines?: Array<{
    itemId: string;
    locationId: string;
    orderQty: number;
    supplierId?: string | null;
    sourceAlertId?: string | null;
    notes?: string | null;
  }>;
}

export interface UpdateReplenishmentDraftInput {
  title?: string;
  locationId?: string | null;
  notes?: string | null;
  status?: ReplenishmentDraftStatus;
}

export interface AddReplenishmentDraftLineInput {
  itemId: string;
  locationId: string;
  orderQty?: number;
  supplierId?: string | null;
  sourceAlertId?: string | null;
  notes?: string | null;
}

export interface UpdateReplenishmentDraftLineInput {
  orderQty?: number;
  supplierId?: string | null;
  unitCostCents?: number;
  notes?: string | null;
}

export interface GeneratePosFromDraftInput {
  defaultLocationId?: string | null;
  notes?: string | null;
  expectedAt?: string | null;
}

export interface SupplierPoPreviewGroup {
  supplierId: string;
  supplierName: string;
  supplierCode: string;
  currency: string;
  destinationLocationId: string;
  destinationLocationName: string;
  itemCount: number;
  totalUnits: number;
  estimatedSubtotalCents: number;
  items: Array<{
    itemId: string;
    sku: string;
    name: string;
    unitOfMeasure: string;
    totalOrderQty: number;
    unitCostCents: number;
    lineTotalCents: number;
    locationBreakdown: Array<{
      locationId: string;
      locationName: string;
      orderQty: number;
      draftLineId: string;
    }>;
  }>;
}

export interface LowStockScanSummary {
  organizationId: string;
  trigger: "MANUAL" | "SCHEDULED";
  scannedAt: string;
  pairsScanned: number;
  lowStockCount: number;
  criticalCount: number;
  warningCount: number;
  alertsCreated: number;
  alertsUpdated: number;
  alertsAutoResolved: number;
}

function generateDraftNumber(now = new Date()): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  return `REP-${datePart}-${suffix}`;
}

function generatePoNumber(now = new Date()): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  return `PO-REP-${datePart}-${suffix}`;
}

@Injectable()
export class ReplenishmentService {
  private readonly logger = new Logger(ReplenishmentService.name);

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Optional()
    @Inject(StaffNotificationsService)
    private readonly staffNotificationsService?: StaffNotificationsService,
  ) {}

  private async getOrDefaultPolicyTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ) {
    const existing = await tx.lowStockPolicy.findUnique({
      where: { organizationId },
    });
    if (existing) {
      return existing;
    }
    return {
      id: `default:${organizationId}`,
      organizationId,
      defaultReorderPoint: 10,
      defaultTargetStockQty: null,
      scanIntervalMinutes: 60,
      isScannerActive: true,
      lastScannedAt: null,
      lastScanSummary: null,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    };
  }

  async getPolicy(tenant: AuthenticatedOrganization) {
    return this.getOrDefaultPolicyTx(this.prismaService.raw, tenant.organizationId);
  }

  async updatePolicy(
    tenant: AuthenticatedOrganization,
    input: UpdateLowStockPolicyInput,
  ) {
    if (
      input.defaultTargetStockQty !== undefined &&
      input.defaultTargetStockQty !== null &&
      input.defaultReorderPoint !== undefined &&
      input.defaultTargetStockQty < input.defaultReorderPoint
    ) {
      throw new BadRequestException(
        "defaultTargetStockQty cannot be less than defaultReorderPoint.",
      );
    }

    const existing = await this.prismaService.raw.lowStockPolicy.findUnique({
      where: { organizationId: tenant.organizationId },
    });

    const nextReorder =
      input.defaultReorderPoint ?? existing?.defaultReorderPoint ?? 10;
    const nextTarget =
      input.defaultTargetStockQty !== undefined
        ? input.defaultTargetStockQty
        : (existing?.defaultTargetStockQty ?? null);

    if (nextTarget !== null && nextTarget < nextReorder) {
      throw new BadRequestException(
        "defaultTargetStockQty cannot be less than defaultReorderPoint.",
      );
    }

    return this.prismaService.raw.lowStockPolicy.upsert({
      where: { organizationId: tenant.organizationId },
      create: {
        organizationId: tenant.organizationId,
        defaultReorderPoint: nextReorder,
        defaultTargetStockQty: nextTarget,
        scanIntervalMinutes: input.scanIntervalMinutes ?? 60,
        isScannerActive: input.isScannerActive ?? true,
      },
      update: {
        ...(input.defaultReorderPoint !== undefined
          ? { defaultReorderPoint: input.defaultReorderPoint }
          : {}),
        ...(input.defaultTargetStockQty !== undefined
          ? { defaultTargetStockQty: input.defaultTargetStockQty }
          : {}),
        ...(input.scanIntervalMinutes !== undefined
          ? { scanIntervalMinutes: input.scanIntervalMinutes }
          : {}),
        ...(input.isScannerActive !== undefined
          ? { isScannerActive: input.isScannerActive }
          : {}),
      },
    });
  }

  async upsertLocationThresholdOverride(
    tenant: AuthenticatedOrganization,
    input: UpsertLocationThresholdOverrideInput,
  ) {
    const organizationId = tenant.organizationId;
    const [item, location] = await Promise.all([
      this.prismaService.raw.item.findFirst({
        where: { id: input.itemId, organizationId },
        select: {
          id: true,
          sku: true,
          name: true,
          reorderPoint: true,
          targetStockQty: true,
          trackInventory: true,
        },
      }),
      this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true, code: true, name: true },
      }),
    ]);

    if (!item) {
      throw new NotFoundException("Item not found in this organization.");
    }
    if (!location) {
      throw new NotFoundException("Location not found in this organization.");
    }

    const updated = await this.prismaService.raw.stockBalance.upsert({
      where: {
        organizationId_itemId_locationId: {
          organizationId,
          itemId: input.itemId,
          locationId: input.locationId,
        },
      },
      create: {
        organizationId,
        itemId: input.itemId,
        locationId: input.locationId,
        onHandQty: 0,
        reservedQty: 0,
        reorderPointOverride: input.reorderPointOverride ?? null,
        targetStockQtyOverride: input.targetStockQtyOverride ?? null,
        lowStockAlertsEnabled: input.lowStockAlertsEnabled ?? true,
      },
      update: {
        ...(input.reorderPointOverride !== undefined
          ? { reorderPointOverride: input.reorderPointOverride }
          : {}),
        ...(input.targetStockQtyOverride !== undefined
          ? { targetStockQtyOverride: input.targetStockQtyOverride }
          : {}),
        ...(input.lowStockAlertsEnabled !== undefined
          ? { lowStockAlertsEnabled: input.lowStockAlertsEnabled }
          : {}),
      },
    });

    const policy = await this.getOrDefaultPolicyTx(
      this.prismaService.raw,
      organizationId,
    );
    const resolved = resolveEffectiveLowStockThreshold(updated, item, policy);

    return {
      balance: updated,
      item,
      location,
      resolved,
    };
  }

  async listEffectiveThresholds(
    tenant: AuthenticatedOrganization,
    query: { locationId?: string; itemId?: string; lowStockOnly?: boolean },
  ) {
    const organizationId = tenant.organizationId;
    const [policy, items, locations, balances, supplierItems] =
      await Promise.all([
        this.getOrDefaultPolicyTx(this.prismaService.raw, organizationId),
        this.prismaService.raw.item.findMany({
          where: {
            organizationId,
            trackInventory: true,
            status: ItemStatus.ACTIVE,
            ...(query.itemId ? { id: query.itemId } : {}),
          },
          select: {
            id: true,
            sku: true,
            name: true,
            type: true,
            unitOfMeasure: true,
            costPriceCents: true,
            reorderPoint: true,
            targetStockQty: true,
          },
          orderBy: { name: "asc" },
        }),
        this.prismaService.raw.location.findMany({
          where: {
            organizationId,
            status: LocationStatus.ACTIVE,
            ...(query.locationId ? { id: query.locationId } : {}),
          },
          select: { id: true, code: true, name: true, isDefault: true },
          orderBy: [{ isDefault: "desc" }, { name: "asc" }],
        }),
        this.prismaService.raw.stockBalance.findMany({
          where: {
            organizationId,
            ...(query.locationId ? { locationId: query.locationId } : {}),
            ...(query.itemId ? { itemId: query.itemId } : {}),
          },
        }),
        this.prismaService.raw.supplierItem.findMany({
          where: { organizationId, isActive: true },
          include: {
            supplier: { select: { id: true, code: true, name: true, status: true } },
          },
          orderBy: [{ isPreferred: "desc" }, { updatedAt: "desc" }],
        }),
      ]);

    const balanceMap = new Map<string, (typeof balances)[number]>();
    for (const bal of balances) {
      balanceMap.set(`${bal.itemId}:${bal.locationId}`, bal);
    }

    const preferredSupplierByItem = new Map<
      string,
      (typeof supplierItems)[number]
    >();
    for (const si of supplierItems) {
      if (si.supplier.status !== SupplierStatus.ACTIVE) continue;
      if (!preferredSupplierByItem.has(si.itemId)) {
        preferredSupplierByItem.set(si.itemId, si);
      }
    }

    const rows = [];
    for (const item of items) {
      const pref = preferredSupplierByItem.get(item.id) ?? null;
      for (const loc of locations) {
        const bal = balanceMap.get(`${item.id}:${loc.id}`) ?? null;
        const resolved = resolveEffectiveLowStockThreshold(
          bal,
          item,
          policy,
          pref?.minOrderQty ?? null,
        );
        if (query.lowStockOnly && !resolved.isLowStock) continue;
        rows.push({
          itemId: item.id,
          sku: item.sku,
          itemName: item.name,
          itemType: item.type,
          unitOfMeasure: item.unitOfMeasure,
          itemReorderPoint: item.reorderPoint,
          itemTargetStockQty: item.targetStockQty,
          locationId: loc.id,
          locationCode: loc.code,
          locationName: loc.name,
          reorderPointOverride: bal?.reorderPointOverride ?? null,
          targetStockQtyOverride: bal?.targetStockQtyOverride ?? null,
          lowStockAlertsEnabled: bal?.lowStockAlertsEnabled ?? true,
          ...resolved,
          preferredSupplier: pref
            ? {
                id: pref.supplier.id,
                code: pref.supplier.code,
                name: pref.supplier.name,
                unitCostCents: pref.unitCostCents,
                currency: pref.currency,
                minOrderQty: pref.minOrderQty,
              }
            : null,
        });
      }
    }

    return { organizationId, policy, items: rows };
  }

  async runScanForOrganization(
    organizationId: string,
    trigger: "MANUAL" | "SCHEDULED",
    actorUserId?: string,
  ): Promise<LowStockScanSummary> {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    const { summary, pendingNotifications } =
      await this.prismaService.raw.$transaction(async (tx) => {
        const policy = await this.getOrDefaultPolicyTx(tx, organizationId);

        const [items, locations, balances, supplierItems, existingOpenAlerts] =
          await Promise.all([
            tx.item.findMany({
              where: {
                organizationId,
                trackInventory: true,
                status: ItemStatus.ACTIVE,
              },
              select: {
                id: true,
                sku: true,
                name: true,
                type: true,
                unitOfMeasure: true,
                reorderPoint: true,
                targetStockQty: true,
              },
            }),
            tx.location.findMany({
              where: { organizationId, status: LocationStatus.ACTIVE },
              select: { id: true, code: true, name: true },
            }),
            tx.stockBalance.findMany({
              where: { organizationId },
            }),
            tx.supplierItem.findMany({
              where: {
                organizationId,
                isActive: true,
                supplier: { status: SupplierStatus.ACTIVE },
              },
              orderBy: [{ isPreferred: "desc" }, { updatedAt: "desc" }],
              select: {
                itemId: true,
                supplierId: true,
                minOrderQty: true,
              },
            }),
            tx.lowStockAlert.findMany({
              where: {
                organizationId,
                status: {
                  in: [LowStockAlertStatus.OPEN, LowStockAlertStatus.ACKNOWLEDGED],
                },
              },
            }),
          ]);

        const balanceMap = new Map<string, (typeof balances)[number]>();
        for (const bal of balances) {
          balanceMap.set(`${bal.itemId}:${bal.locationId}`, bal);
        }

        const prefSupplierMap = new Map<
          string,
          { supplierId: string; minOrderQty: number }
        >();
        for (const si of supplierItems) {
          if (!prefSupplierMap.has(si.itemId)) {
            prefSupplierMap.set(si.itemId, {
              supplierId: si.supplierId,
              minOrderQty: si.minOrderQty,
            });
          }
        }

        const activeLowKeys = new Set<string>();
        let pairsScanned = 0;
        let lowStockCount = 0;
        let criticalCount = 0;
        let warningCount = 0;
        let alertsCreated = 0;
        let alertsUpdated = 0;

        const pendingNotifications: Array<{
          dedupeKey: string;
          severity: NotificationSeverity;
          title: string;
          body: string;
          referenceId: string;
          metadata: Record<string, unknown>;
        }> = [];

        for (const item of items) {
          const pref = prefSupplierMap.get(item.id) ?? null;
          for (const location of locations) {
            pairsScanned += 1;
            const bal = balanceMap.get(`${item.id}:${location.id}`) ?? null;
            const resolved = resolveEffectiveLowStockThreshold(
              bal,
              item,
              policy,
              pref?.minOrderQty ?? null,
            );

            if (!resolved.isLowStock || !resolved.severity) {
              continue;
            }

            lowStockCount += 1;
            if (resolved.severity === LowStockAlertSeverity.CRITICAL) {
              criticalCount += 1;
            } else {
              warningCount += 1;
            }

            const pairKey = `${item.id}:${location.id}`;
            activeLowKeys.add(pairKey);
            const dedupeKey = `lowstock:${item.id}:${location.id}:${resolved.severity}:${today}`;

            const existingAlert =
              existingOpenAlerts.find(
                (a) => a.itemId === item.id && a.locationId === location.id,
              ) ??
              (await tx.lowStockAlert.findFirst({
                where: { organizationId, dedupeKey },
              }));

            if (existingAlert) {
              if (
                existingAlert.status === LowStockAlertStatus.OPEN ||
                existingAlert.status === LowStockAlertStatus.ACKNOWLEDGED
              ) {
                await tx.lowStockAlert.update({
                  where: { id: existingAlert.id },
                  data: {
                    severity: resolved.severity,
                    onHandQty: resolved.onHandQty,
                    reservedQty: resolved.reservedQty,
                    availableQty: resolved.availableQty,
                    effectiveThreshold: resolved.effectiveThreshold,
                    effectiveTargetQty: resolved.effectiveTargetQty,
                    thresholdSource: resolved.thresholdSource,
                    suggestedOrderQty: resolved.suggestedOrderQty,
                    preferredSupplierId: pref?.supplierId ?? null,
                  },
                });
                alertsUpdated += 1;
              }
            } else {
              const created = await tx.lowStockAlert.create({
                data: {
                  organizationId,
                  itemId: item.id,
                  locationId: location.id,
                  severity: resolved.severity,
                  status: LowStockAlertStatus.OPEN,
                  dedupeKey,
                  onHandQty: resolved.onHandQty,
                  reservedQty: resolved.reservedQty,
                  availableQty: resolved.availableQty,
                  effectiveThreshold: resolved.effectiveThreshold,
                  effectiveTargetQty: resolved.effectiveTargetQty,
                  thresholdSource: resolved.thresholdSource,
                  suggestedOrderQty: resolved.suggestedOrderQty,
                  preferredSupplierId: pref?.supplierId ?? null,
                },
              });
              alertsCreated += 1;

              pendingNotifications.push({
                dedupeKey: `notif:${dedupeKey}`,
                severity:
                  resolved.severity === LowStockAlertSeverity.CRITICAL
                    ? NotificationSeverity.CRITICAL
                    : NotificationSeverity.WARNING,
                title:
                  resolved.severity === LowStockAlertSeverity.CRITICAL
                    ? `Out of stock: ${item.name} (${location.name})`
                    : `Low stock: ${item.name} (${location.name})`,
                body: `Available ${resolved.availableQty} ${item.unitOfMeasure} (threshold ${resolved.effectiveThreshold}, suggested order ${resolved.suggestedOrderQty}).`,
                referenceId: created.id,
                metadata: {
                  alertId: created.id,
                  itemId: item.id,
                  sku: item.sku,
                  locationId: location.id,
                  locationName: location.name,
                  availableQty: resolved.availableQty,
                  effectiveThreshold: resolved.effectiveThreshold,
                  suggestedOrderQty: resolved.suggestedOrderQty,
                  severity: resolved.severity,
                },
              });
            }
          }
        }

        let alertsAutoResolved = 0;
        for (const alert of existingOpenAlerts) {
          if (!activeLowKeys.has(`${alert.itemId}:${alert.locationId}`)) {
            await tx.lowStockAlert.update({
              where: { id: alert.id },
              data: {
                status: LowStockAlertStatus.RESOLVED,
                resolvedAt: now,
                resolvedByUserId: actorUserId ?? null,
                resolutionNotes:
                  "Auto-resolved: available stock is above threshold or alerts were disabled.",
              },
            });
            alertsAutoResolved += 1;
          }
        }

        const scanSummary: LowStockScanSummary = {
          organizationId,
          trigger,
          scannedAt: now.toISOString(),
          pairsScanned,
          lowStockCount,
          criticalCount,
          warningCount,
          alertsCreated,
          alertsUpdated,
          alertsAutoResolved,
        };

        await tx.lowStockPolicy.upsert({
          where: { organizationId },
          create: {
            organizationId,
            defaultReorderPoint: policy.defaultReorderPoint,
            defaultTargetStockQty: policy.defaultTargetStockQty,
            scanIntervalMinutes: policy.scanIntervalMinutes,
            isScannerActive: policy.isScannerActive,
            lastScannedAt: now,
            lastScanSummary: scanSummary as unknown as Prisma.InputJsonValue,
          },
          update: {
            lastScannedAt: now,
            lastScanSummary: scanSummary as unknown as Prisma.InputJsonValue,
          },
        });

        return { summary: scanSummary, pendingNotifications };
      });

    // Strictly in-app notifications only (no email or push fan-out)
    if (this.staffNotificationsService && pendingNotifications.length > 0) {
      for (const notif of pendingNotifications) {
        await this.staffNotificationsService
          .notifyUsers({
            organizationId,
            roles: ["owner", "admin", "manager"],
            category: StaffNotificationCategory.LOW_STOCK,
            severity: notif.severity,
            title: notif.title,
            body: notif.body,
            targetType: "LowStockAlert",
            referenceId: notif.referenceId,
            dedupeKey: notif.dedupeKey,
            metadata: notif.metadata,
            skipPush: true,
          })
          .catch((err) => {
            this.logger.warn(
              `Failed to send in-app low-stock notification: ${err instanceof Error ? err.message : String(err)}`,
            );
          });
      }
    }

    return summary;
  }

  async runManualScan(tenant: AuthenticatedOrganization) {
    return this.runScanForOrganization(
      tenant.organizationId,
      "MANUAL",
      tenant.userId,
    );
  }

  async getSummary(
    tenant: AuthenticatedOrganization,
    query: { locationId?: string },
  ) {
    const organizationId = tenant.organizationId;
    const [policy, openAlerts, activeDraftsCount] = await Promise.all([
      this.getOrDefaultPolicyTx(this.prismaService.raw, organizationId),
      this.prismaService.raw.lowStockAlert.findMany({
        where: {
          organizationId,
          status: {
            in: [LowStockAlertStatus.OPEN, LowStockAlertStatus.ACKNOWLEDGED],
          },
          ...(query.locationId ? { locationId: query.locationId } : {}),
        },
        select: { severity: true, status: true, locationId: true },
      }),
      this.prismaService.raw.replenishmentDraft.count({
        where: {
          organizationId,
          status: ReplenishmentDraftStatus.DRAFT,
          ...(query.locationId ? { locationId: query.locationId } : {}),
        },
      }),
    ]);

    const criticalCount = openAlerts.filter(
      (a) => a.severity === LowStockAlertSeverity.CRITICAL,
    ).length;
    const warningCount = openAlerts.filter(
      (a) => a.severity === LowStockAlertSeverity.WARNING,
    ).length;

    return {
      organizationId,
      policy,
      openAlertCount: openAlerts.length,
      criticalCount,
      warningCount,
      activeDraftsCount,
    };
  }

  async listAlerts(
    tenant: AuthenticatedOrganization,
    query: ListLowStockAlertsQuery,
  ) {
    const take = Math.min(Math.max(query.limit, 1), 100);
    const records = await this.prismaService.raw.lowStockAlert.findMany({
      where: {
        organizationId: tenant.organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.severity ? { severity: query.severity } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.itemId ? { itemId: query.itemId } : {}),
        ...(query.itemType ? { item: { type: query.itemType } } : {}),
      },
      include: {
        item: {
          select: {
            id: true,
            sku: true,
            name: true,
            type: true,
            unitOfMeasure: true,
            costPriceCents: true,
          },
        },
        location: {
          select: { id: true, code: true, name: true },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ severity: "desc" }, { availableQty: "asc" }, { createdAt: "desc" }],
    });

    const supplierIds = Array.from(
      new Set(
        records
          .map((r) => r.preferredSupplierId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const suppliers =
      supplierIds.length > 0
        ? await this.prismaService.raw.supplier.findMany({
            where: {
              organizationId: tenant.organizationId,
              id: { in: supplierIds },
            },
            select: { id: true, code: true, name: true, currency: true },
          })
        : [];
    const supplierMap = new Map(suppliers.map((s) => [s.id, s]));

    const hasMore = records.length > take;
    const sliced = hasMore ? records.slice(0, take) : records;
    const items = sliced.map((row) => ({
      ...row,
      preferredSupplier: row.preferredSupplierId
        ? (supplierMap.get(row.preferredSupplierId) ?? null)
        : null,
    }));

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor: hasMore ? (sliced[sliced.length - 1]?.id ?? null) : null,
    };
  }

  async updateAlertStatus(
    tenant: AuthenticatedOrganization,
    alertId: string,
    nextStatus: LowStockAlertStatus,
    notes?: string,
  ) {
    const existing = await this.prismaService.raw.lowStockAlert.findFirst({
      where: { id: alertId, organizationId: tenant.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Low-stock alert not found.");
    }

    const now = new Date();
    return this.prismaService.raw.lowStockAlert.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(nextStatus === LowStockAlertStatus.ACKNOWLEDGED
          ? { acknowledgedAt: now, acknowledgedByUserId: tenant.userId }
          : {}),
        ...(nextStatus === LowStockAlertStatus.RESOLVED ||
        nextStatus === LowStockAlertStatus.DISMISSED
          ? {
              resolvedAt: now,
              resolvedByUserId: tenant.userId,
              resolutionNotes: notes ?? existing.resolutionNotes ?? null,
            }
          : {}),
      },
    });
  }

  // ==========================================
  // Replenishment Drafts & Supplier-Grouped PO Generation
  // ==========================================

  private async resolvePreferredSupplierForItem(
    tx: Prisma.TransactionClient,
    organizationId: string,
    itemId: string,
    explicitSupplierId?: string | null,
  ) {
    if (explicitSupplierId) {
      const si = await tx.supplierItem.findFirst({
        where: {
          organizationId,
          itemId,
          supplierId: explicitSupplierId,
          isActive: true,
        },
        include: {
          supplier: {
            select: { id: true, name: true, code: true, currency: true, status: true },
          },
        },
      });
      if (si && si.supplier.status === SupplierStatus.ACTIVE) {
        return si;
      }
      const supplier = await tx.supplier.findFirst({
        where: {
          organizationId,
          id: explicitSupplierId,
          status: SupplierStatus.ACTIVE,
        },
        select: { id: true, name: true, code: true, currency: true },
      });
      if (supplier) {
        return {
          id: null,
          supplierId: supplier.id,
          unitCostCents: null,
          currency: supplier.currency,
          minOrderQty: 1,
          supplier,
        };
      }
      return null;
    }

    const preferred = await tx.supplierItem.findFirst({
      where: {
        organizationId,
        itemId,
        isActive: true,
        supplier: { status: SupplierStatus.ACTIVE },
      },
      orderBy: [{ isPreferred: "desc" }, { updatedAt: "desc" }],
      include: {
        supplier: {
          select: { id: true, name: true, code: true, currency: true, status: true },
        },
      },
    });
    return preferred ?? null;
  }

  async listDrafts(
    tenant: AuthenticatedOrganization,
    query: { status?: ReplenishmentDraftStatus; scope?: ReplenishmentDraftScope; locationId?: string },
  ) {
    const drafts = await this.prismaService.raw.replenishmentDraft.findMany({
      where: {
        organizationId: tenant.organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.scope ? { scope: query.scope } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true } },
        _count: { select: { lines: true } },
        lines: {
          select: {
            orderQty: true,
            unitCostCents: true,
            supplierId: true,
            generatedPurchaseOrderId: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return {
      organizationId: tenant.organizationId,
      items: drafts.map((d) => ({
        ...d,
        lineCount: d._count.lines,
        totalUnits: d.lines.reduce((sum, l) => sum + l.orderQty, 0),
        estimatedSubtotalCents: d.lines.reduce(
          (sum, l) => sum + l.orderQty * l.unitCostCents,
          0,
        ),
        unassignedSupplierCount: d.lines.filter((l) => !l.supplierId).length,
        generatedPoCount: new Set(
          d.lines
            .map((l) => l.generatedPurchaseOrderId)
            .filter((id): id is string => Boolean(id)),
        ).size,
      })),
    };
  }

  async getDraft(tenant: AuthenticatedOrganization, draftId: string) {
    const draft = await this.prismaService.raw.replenishmentDraft.findFirst({
      where: { id: draftId, organizationId: tenant.organizationId },
      include: {
        location: { select: { id: true, code: true, name: true } },
        lines: {
          include: {
            item: {
              select: {
                id: true,
                sku: true,
                name: true,
                type: true,
                unitOfMeasure: true,
                costPriceCents: true,
              },
            },
            location: { select: { id: true, code: true, name: true } },
            supplier: { select: { id: true, code: true, name: true, currency: true } },
            generatedPurchaseOrder: {
              select: { id: true, poNumber: true, status: true, totalCents: true },
            },
          },
          orderBy: [{ supplierId: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    if (!draft) {
      throw new NotFoundException("Replenishment draft not found.");
    }
    return draft;
  }

  async createDraft(
    tenant: AuthenticatedOrganization,
    input: CreateReplenishmentDraftInput,
  ) {
    const organizationId = tenant.organizationId;
    if (input.scope === ReplenishmentDraftScope.LOCATION && !input.locationId) {
      throw new BadRequestException(
        "locationId is required when scope is LOCATION.",
      );
    }

    if (input.locationId) {
      const loc = await this.prismaService.raw.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true },
      });
      if (!loc) {
        throw new NotFoundException("Location not found in this organization.");
      }
    }

    const draft = await this.prismaService.raw.$transaction(async (tx) => {
      const created = await tx.replenishmentDraft.create({
        data: {
          organizationId,
          draftNumber: generateDraftNumber(),
          title:
            input.title?.trim() ||
            (input.scope === ReplenishmentDraftScope.LOCATION
              ? `Branch Restock Draft (${new Date().toISOString().slice(0, 10)})`
              : `Org-Wide Restock Draft (${new Date().toISOString().slice(0, 10)})`),
          scope: input.scope,
          locationId: input.locationId ?? null,
          notes: input.notes ?? null,
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });

      if (input.lines && input.lines.length > 0) {
        for (const line of input.lines) {
          const item = await tx.item.findFirst({
            where: { id: line.itemId, organizationId },
            select: {
              id: true,
              costPriceCents: true,
              currency: true,
              reorderPoint: true,
              targetStockQty: true,
            },
          });
          if (!item) continue;
          const loc = await tx.location.findFirst({
            where: { id: line.locationId, organizationId },
            select: { id: true },
          });
          if (!loc) continue;

          const pref = await this.resolvePreferredSupplierForItem(
            tx,
            organizationId,
            item.id,
            line.supplierId,
          );
          const bal = await tx.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: item.id,
                locationId: loc.id,
              },
            },
          });
          const policy = await this.getOrDefaultPolicyTx(tx, organizationId);
          const resolved = resolveEffectiveLowStockThreshold(
            bal,
            item,
            policy,
            pref?.minOrderQty ?? null,
          );

          await tx.replenishmentDraftLine.upsert({
            where: {
              organizationId_draftId_itemId_locationId: {
                organizationId,
                draftId: created.id,
                itemId: item.id,
                locationId: loc.id,
              },
            },
            create: {
              organizationId,
              draftId: created.id,
              itemId: item.id,
              locationId: loc.id,
              supplierId: pref?.supplierId ?? null,
              supplierItemId: pref?.id ?? null,
              currentAvailableQty: resolved.availableQty,
              effectiveThreshold: resolved.effectiveThreshold,
              orderQty: Math.max(1, line.orderQty),
              unitCostCents: pref?.unitCostCents ?? item.costPriceCents ?? 0,
              currency: pref?.currency ?? item.currency ?? "USD",
              sourceAlertId: line.sourceAlertId ?? null,
              notes: line.notes ?? null,
            },
            update: {
              orderQty: Math.max(1, line.orderQty),
              ...(line.supplierId !== undefined
                ? {
                    supplierId: pref?.supplierId ?? null,
                    supplierItemId: pref?.id ?? null,
                  }
                : {}),
            },
          });
        }
      }

      return created;
    });

    if (input.populateFromLowStock) {
      await this.populateDraftFromLowStock(tenant, draft.id);
    }

    return this.getDraft(tenant, draft.id);
  }

  async populateDraftFromLowStock(
    tenant: AuthenticatedOrganization,
    draftId: string,
  ) {
    const organizationId = tenant.organizationId;
    const draft = await this.prismaService.raw.replenishmentDraft.findFirst({
      where: { id: draftId, organizationId },
    });
    if (!draft) {
      throw new NotFoundException("Replenishment draft not found.");
    }
    if (draft.status !== ReplenishmentDraftStatus.DRAFT) {
      throw new BadRequestException(
        "Only DRAFT replenishment lists can be populated.",
      );
    }

    const alerts = await this.prismaService.raw.lowStockAlert.findMany({
      where: {
        organizationId,
        status: {
          in: [LowStockAlertStatus.OPEN, LowStockAlertStatus.ACKNOWLEDGED],
        },
        ...(draft.scope === ReplenishmentDraftScope.LOCATION && draft.locationId
          ? { locationId: draft.locationId }
          : {}),
      },
      include: {
        item: { select: { id: true, costPriceCents: true, currency: true } },
      },
    });

    let addedCount = 0;
    await this.prismaService.raw.$transaction(async (tx) => {
      for (const alert of alerts) {
        const pref = await this.resolvePreferredSupplierForItem(
          tx,
          organizationId,
          alert.itemId,
          alert.preferredSupplierId,
        );
        await tx.replenishmentDraftLine.upsert({
          where: {
            organizationId_draftId_itemId_locationId: {
              organizationId,
              draftId: draft.id,
              itemId: alert.itemId,
              locationId: alert.locationId,
            },
          },
          create: {
            organizationId,
            draftId: draft.id,
            itemId: alert.itemId,
            locationId: alert.locationId,
            supplierId: pref?.supplierId ?? null,
            supplierItemId: pref?.id ?? null,
            currentAvailableQty: alert.availableQty,
            effectiveThreshold: alert.effectiveThreshold,
            orderQty: Math.max(1, alert.suggestedOrderQty),
            unitCostCents: pref?.unitCostCents ?? alert.item.costPriceCents ?? 0,
            currency: pref?.currency ?? alert.item.currency ?? "USD",
            sourceAlertId: alert.id,
          },
          update: {
            currentAvailableQty: alert.availableQty,
            effectiveThreshold: alert.effectiveThreshold,
            sourceAlertId: alert.id,
          },
        });
        addedCount += 1;
      }
    });

    return {
      addedOrUpdatedCount: addedCount,
      draft: await this.getDraft(tenant, draft.id),
    };
  }

  async updateDraft(
    tenant: AuthenticatedOrganization,
    draftId: string,
    input: UpdateReplenishmentDraftInput,
  ) {
    const existing = await this.prismaService.raw.replenishmentDraft.findFirst({
      where: { id: draftId, organizationId: tenant.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Replenishment draft not found.");
    }
    if (
      existing.status === ReplenishmentDraftStatus.CONVERTED &&
      input.status !== ReplenishmentDraftStatus.ARCHIVED
    ) {
      throw new BadRequestException(
        "Converted replenishment drafts cannot be modified.",
      );
    }

    await this.prismaService.raw.replenishmentDraft.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updatedByUserId: tenant.userId,
      },
    });

    return this.getDraft(tenant, draftId);
  }

  async deleteDraft(tenant: AuthenticatedOrganization, draftId: string) {
    const existing = await this.prismaService.raw.replenishmentDraft.findFirst({
      where: { id: draftId, organizationId: tenant.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Replenishment draft not found.");
    }
    if (existing.status === ReplenishmentDraftStatus.CONVERTED) {
      throw new BadRequestException(
        "Converted replenishment drafts cannot be deleted.",
      );
    }
    await this.prismaService.raw.replenishmentDraft.delete({
      where: { id: existing.id },
    });
    return { deleted: true, id: existing.id };
  }

  async addOrUpdateDraftLine(
    tenant: AuthenticatedOrganization,
    draftId: string,
    input: AddReplenishmentDraftLineInput,
  ) {
    const organizationId = tenant.organizationId;
    const draft = await this.prismaService.raw.replenishmentDraft.findFirst({
      where: { id: draftId, organizationId },
    });
    if (!draft) {
      throw new NotFoundException("Replenishment draft not found.");
    }
    if (draft.status !== ReplenishmentDraftStatus.DRAFT) {
      throw new BadRequestException(
        "Cannot modify lines on a non-DRAFT replenishment list.",
      );
    }

    await this.prismaService.raw.$transaction(async (tx) => {
      const item = await tx.item.findFirst({
        where: { id: input.itemId, organizationId },
        select: {
          id: true,
          costPriceCents: true,
          currency: true,
          reorderPoint: true,
          targetStockQty: true,
        },
      });
      if (!item) {
        throw new NotFoundException("Item not found.");
      }

      const loc = await tx.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true },
      });
      if (!loc) {
        throw new NotFoundException("Location not found.");
      }

      const pref = await this.resolvePreferredSupplierForItem(
        tx,
        organizationId,
        item.id,
        input.supplierId,
      );
      const bal = await tx.stockBalance.findUnique({
        where: {
          organizationId_itemId_locationId: {
            organizationId,
            itemId: item.id,
            locationId: loc.id,
          },
        },
      });
      const policy = await this.getOrDefaultPolicyTx(tx, organizationId);
      const resolved = resolveEffectiveLowStockThreshold(
        bal,
        item,
        policy,
        pref?.minOrderQty ?? null,
      );

      const qty = Math.max(1, input.orderQty ?? resolved.suggestedOrderQty);

      await tx.replenishmentDraftLine.upsert({
        where: {
          organizationId_draftId_itemId_locationId: {
            organizationId,
            draftId: draft.id,
            itemId: item.id,
            locationId: loc.id,
          },
        },
        create: {
          organizationId,
          draftId: draft.id,
          itemId: item.id,
          locationId: loc.id,
          supplierId: pref?.supplierId ?? null,
          supplierItemId: pref?.id ?? null,
          currentAvailableQty: resolved.availableQty,
          effectiveThreshold: resolved.effectiveThreshold,
          orderQty: qty,
          unitCostCents: pref?.unitCostCents ?? item.costPriceCents ?? 0,
          currency: pref?.currency ?? item.currency ?? "USD",
          sourceAlertId: input.sourceAlertId ?? null,
          notes: input.notes ?? null,
        },
        update: {
          orderQty: qty,
          ...(input.supplierId !== undefined
            ? {
                supplierId: pref?.supplierId ?? null,
                supplierItemId: pref?.id ?? null,
                unitCostCents: pref?.unitCostCents ?? item.costPriceCents ?? 0,
                currency: pref?.currency ?? item.currency ?? "USD",
              }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
    });

    return this.getDraft(tenant, draftId);
  }

  async updateDraftLine(
    tenant: AuthenticatedOrganization,
    draftId: string,
    lineId: string,
    input: UpdateReplenishmentDraftLineInput,
  ) {
    const organizationId = tenant.organizationId;
    const draft = await this.prismaService.raw.replenishmentDraft.findFirst({
      where: { id: draftId, organizationId },
    });
    if (!draft) {
      throw new NotFoundException("Replenishment draft not found.");
    }
    if (draft.status !== ReplenishmentDraftStatus.DRAFT) {
      throw new BadRequestException(
        "Cannot modify lines on a non-DRAFT replenishment list.",
      );
    }

    const line = await this.prismaService.raw.replenishmentDraftLine.findFirst({
      where: { id: lineId, draftId, organizationId },
      include: { item: { select: { costPriceCents: true, currency: true } } },
    });
    if (!line) {
      throw new NotFoundException("Draft line not found.");
    }

    let supplierPatch: Record<string, unknown> = {};
    if (input.supplierId !== undefined) {
      if (input.supplierId === null) {
        supplierPatch = { supplierId: null, supplierItemId: null };
      } else {
        const pref = await this.resolvePreferredSupplierForItem(
          this.prismaService.raw,
          organizationId,
          line.itemId,
          input.supplierId,
        );
        if (!pref) {
          throw new NotFoundException("Active supplier not found.");
        }
        supplierPatch = {
          supplierId: pref.supplierId,
          supplierItemId: pref.id ?? null,
          unitCostCents:
            input.unitCostCents ?? pref.unitCostCents ?? line.item.costPriceCents ?? 0,
          currency: pref.currency ?? line.item.currency ?? "USD",
        };
      }
    }

    await this.prismaService.raw.replenishmentDraftLine.update({
      where: { id: line.id },
      data: {
        ...(input.orderQty !== undefined
          ? { orderQty: Math.max(1, input.orderQty) }
          : {}),
        ...(input.unitCostCents !== undefined
          ? { unitCostCents: Math.max(0, input.unitCostCents) }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...supplierPatch,
      },
    });

    return this.getDraft(tenant, draftId);
  }

  async deleteDraftLine(
    tenant: AuthenticatedOrganization,
    draftId: string,
    lineId: string,
  ) {
    const organizationId = tenant.organizationId;
    const draft = await this.prismaService.raw.replenishmentDraft.findFirst({
      where: { id: draftId, organizationId },
    });
    if (!draft) {
      throw new NotFoundException("Replenishment draft not found.");
    }
    if (draft.status !== ReplenishmentDraftStatus.DRAFT) {
      throw new BadRequestException(
        "Cannot remove lines from a non-DRAFT replenishment list.",
      );
    }

    await this.prismaService.raw.replenishmentDraftLine.deleteMany({
      where: { id: lineId, draftId, organizationId },
    });
    return this.getDraft(tenant, draftId);
  }

  private async buildSupplierGroups(
    organizationId: string,
    draft: Awaited<ReturnType<ReplenishmentService["getDraft"]>>,
    defaultLocationId?: string | null,
  ): Promise<{
    groups: SupplierPoPreviewGroup[];
    unassignedLines: Array<{ lineId: string; itemId: string; sku: string; itemName: string; locationName: string }>;
  }> {
    const activeLocations = await this.prismaService.raw.location.findMany({
      where: { organizationId, status: LocationStatus.ACTIVE },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      select: { id: true, name: true, code: true },
    });

    const destLocation =
      (draft.scope === ReplenishmentDraftScope.LOCATION && draft.locationId
        ? activeLocations.find((l) => l.id === draft.locationId)
        : null) ??
      (defaultLocationId
        ? activeLocations.find((l) => l.id === defaultLocationId)
        : null) ??
      activeLocations[0] ??
      null;

    if (!destLocation) {
      throw new BadRequestException(
        "At least one active location is required to generate purchase orders.",
      );
    }

    const unassignedLines: Array<{
      lineId: string;
      itemId: string;
      sku: string;
      itemName: string;
      locationName: string;
    }> = [];
    const groupMap = new Map<string, SupplierPoPreviewGroup>();

    for (const line of draft.lines) {
      if (!line.supplierId || !line.supplier) {
        unassignedLines.push({
          lineId: line.id,
          itemId: line.itemId,
          sku: line.item.sku,
          itemName: line.item.name,
          locationName: line.location.name,
        });
        continue;
      }

      let group = groupMap.get(line.supplierId);
      if (!group) {
        group = {
          supplierId: line.supplierId,
          supplierName: line.supplier.name,
          supplierCode: line.supplier.code,
          currency: line.supplier.currency || line.currency || "USD",
          destinationLocationId: destLocation.id,
          destinationLocationName: destLocation.name,
          itemCount: 0,
          totalUnits: 0,
          estimatedSubtotalCents: 0,
          items: [],
        };
        groupMap.set(line.supplierId, group);
      }

      let itemEntry = group.items.find((i) => i.itemId === line.itemId);
      if (!itemEntry) {
        itemEntry = {
          itemId: line.itemId,
          sku: line.item.sku,
          name: line.item.name,
          unitOfMeasure: line.item.unitOfMeasure,
          totalOrderQty: 0,
          unitCostCents: line.unitCostCents,
          lineTotalCents: 0,
          locationBreakdown: [],
        };
        group.items.push(itemEntry);
      }

      itemEntry.totalOrderQty += line.orderQty;
      itemEntry.lineTotalCents = itemEntry.totalOrderQty * itemEntry.unitCostCents;
      itemEntry.locationBreakdown.push({
        locationId: line.locationId,
        locationName: line.location.name,
        orderQty: line.orderQty,
        draftLineId: line.id,
      });
    }

    const groups = Array.from(groupMap.values()).map((g) => ({
      ...g,
      itemCount: g.items.length,
      totalUnits: g.items.reduce((sum, i) => sum + i.totalOrderQty, 0),
      estimatedSubtotalCents: g.items.reduce((sum, i) => sum + i.lineTotalCents, 0),
    }));

    return { groups, unassignedLines };
  }

  async previewPurchaseOrders(
    tenant: AuthenticatedOrganization,
    draftId: string,
    defaultLocationId?: string | null,
  ) {
    const draft = await this.getDraft(tenant, draftId);
    const { groups, unassignedLines } = await this.buildSupplierGroups(
      tenant.organizationId,
      draft,
      defaultLocationId,
    );
    return {
      draftId: draft.id,
      draftNumber: draft.draftNumber,
      scope: draft.scope,
      canGenerate:
        draft.status === ReplenishmentDraftStatus.DRAFT &&
        groups.length > 0 &&
        unassignedLines.length === 0,
      supplierGroups: groups,
      unassignedLines,
    };
  }

  async generatePurchaseOrders(
    tenant: AuthenticatedOrganization,
    draftId: string,
    input: GeneratePosFromDraftInput = {},
  ) {
    const organizationId = tenant.organizationId;
    const draft = await this.getDraft(tenant, draftId);
    if (draft.status !== ReplenishmentDraftStatus.DRAFT) {
      throw new BadRequestException(
        `Replenishment draft "${draft.draftNumber}" is already "${draft.status}".`,
      );
    }
    if (draft.lines.length === 0) {
      throw new BadRequestException(
        "Add at least one item to the replenishment draft before generating purchase orders.",
      );
    }

    const { groups, unassignedLines } = await this.buildSupplierGroups(
      organizationId,
      draft,
      input.defaultLocationId,
    );

    if (unassignedLines.length > 0) {
      const names = unassignedLines
        .map((l) => `${l.itemName} (${l.locationName})`)
        .join(", ");
      throw new BadRequestException(
        `Assign a supplier to all items before generating purchase orders: ${names}.`,
      );
    }

    const expectedAt = input.expectedAt ? new Date(input.expectedAt) : null;
    if (expectedAt && Number.isNaN(expectedAt.getTime())) {
      throw new BadRequestException("expectedAt must be a valid ISO timestamp.");
    }

    const now = new Date();
    const createdPos = await this.prismaService.raw.$transaction(async (tx) => {
      const results = [];

      for (const group of groups) {
        const poNumber = generatePoNumber(now);
        const branchSummary =
          draft.scope === ReplenishmentDraftScope.ORGANIZATION
            ? group.items
                .map((i) => {
                  const locs = i.locationBreakdown
                    .map((b) => `${b.locationName}: ${b.orderQty}`)
                    .join(", ");
                  return `${i.sku} (${locs})`;
                })
                .join("; ")
            : "";

        const combinedNotes = [
          `Generated from replenishment draft ${draft.draftNumber} (${draft.scope}).`,
          branchSummary ? `Branch breakdown: ${branchSummary}` : null,
          input.notes?.trim() || draft.notes?.trim() || null,
        ]
          .filter(Boolean)
          .join("\n");

        const po = await tx.purchaseOrder.create({
          data: {
            organizationId,
            poNumber,
            supplierId: group.supplierId,
            locationId: group.destinationLocationId,
            status: PurchaseOrderStatus.DRAFT,
            currency: group.currency,
            subtotalCents: group.estimatedSubtotalCents,
            taxCents: 0,
            totalCents: group.estimatedSubtotalCents,
            notes: combinedNotes,
            expectedAt,
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
            lines: {
              create: group.items.map((item) => ({
                organizationId,
                itemId: item.itemId,
                orderedQty: item.totalOrderQty,
                unitCostCents: item.unitCostCents,
                lineTotalCents: item.lineTotalCents,
                description:
                  item.locationBreakdown.length > 1
                    ? item.locationBreakdown
                        .map((b) => `${b.locationName}: ${b.orderQty}`)
                        .join(", ")
                    : null,
              })),
            },
          },
          include: {
            supplier: { select: { id: true, code: true, name: true } },
            location: { select: { id: true, code: true, name: true } },
            lines: true,
          },
        });

        const draftLineIds = group.items.flatMap((i) =>
          i.locationBreakdown.map((b) => b.draftLineId),
        );
        await tx.replenishmentDraftLine.updateMany({
          where: {
            organizationId,
            draftId: draft.id,
            id: { in: draftLineIds },
          },
          data: { generatedPurchaseOrderId: po.id },
        });

        results.push(po);
      }

      await tx.replenishmentDraft.update({
        where: { id: draft.id },
        data: {
          status: ReplenishmentDraftStatus.CONVERTED,
          convertedAt: now,
          convertedByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });

      return results;
    });

    if (this.staffNotificationsService && createdPos.length > 0) {
      await this.staffNotificationsService
        .notifyUsers({
          organizationId,
          roles: ["owner", "admin", "manager"],
          category: StaffNotificationCategory.LOW_STOCK,
          severity: NotificationSeverity.SUCCESS,
          title: `Generated ${createdPos.length} draft PO${createdPos.length === 1 ? "" : "s"} from ${draft.draftNumber}`,
          body: createdPos.map((po) => `${po.poNumber} (${po.supplier.name})`).join(", "),
          targetType: "ReplenishmentDraft",
          referenceId: draft.id,
          dedupeKey: `po-gen:${draft.id}`,
          skipPush: true,
        })
        .catch(() => {});
    }

    return {
      draftId: draft.id,
      draftNumber: draft.draftNumber,
      purchaseOrdersCreated: createdPos.length,
      purchaseOrders: createdPos,
    };
  }
}
