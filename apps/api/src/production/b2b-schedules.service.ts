import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  B2BScheduleRunStatus,
  B2BScheduleStatus,
  BomStatus,
  LocationStatus,
  OrderChannel,
  OrderPlanningStatus,
  OrderStatus,
  OrderType,
  Prisma,
  ProductionPriority,
} from "@scace/db";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { PrismaService } from "../database/prisma.service.js";
import {
  SCALE_FACTOR,
  microToDecimalString,
  mulMicro,
  parseDecimalToMicro,
} from "../units/units.math.js";
import {
  type MaterialShortageItem,
  decimalLikeToMicro,
  evaluateBomAvailabilityTx,
  microToIntCeil,
  microToIntRound,
  resolveUnitFactorMicroForItemTx,
  serializeAvailabilityReport,
} from "./production-material.utils.js";
import { ProductionService } from "./production.service.js";

export interface B2BScheduleLineInput {
  itemId: string;
  bomId?: string | null;
  unitId?: string | null;
  quantityDecimal: number | string;
  unitPriceCentsOverride?: number | null;
  notes?: string | null;
  sortOrder?: number;
}

export interface CreateB2BScheduleInput {
  code?: string;
  name: string;
  customerId: string;
  locationId: string;
  workflowProfileId?: string | null;
  daysOfWeek: number[];
  intervalWeeks?: number;
  timezone?: string;
  cutoffTime?: string;
  targetReadyTime?: string;
  leadHours?: number;
  autoCreateBatches?: boolean;
  autoRetryOnRestock?: boolean;
  priority?: ProductionPriority;
  startsOn?: string | null;
  endsOn?: string | null;
  notes?: string | null;
  lines: B2BScheduleLineInput[];
}

export interface UpdateB2BScheduleInput {
  name?: string;
  locationId?: string;
  workflowProfileId?: string | null;
  status?: B2BScheduleStatus;
  daysOfWeek?: number[];
  intervalWeeks?: number;
  timezone?: string;
  cutoffTime?: string;
  targetReadyTime?: string;
  leadHours?: number;
  autoCreateBatches?: boolean;
  autoRetryOnRestock?: boolean;
  priority?: ProductionPriority;
  endsOn?: string | null;
  notes?: string | null;
  lines?: B2BScheduleLineInput[];
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function computeNextRunDate(params: {
  daysOfWeek: number[];
  intervalWeeks?: number;
  fromDate: Date;
  endsOn?: Date | null;
  strictlyAfter?: boolean;
}): Date | null {
  const validDays = [...new Set(params.daysOfWeek.filter((d) => d >= 0 && d <= 6))].sort(
    (a, b) => a - b,
  );
  if (validDays.length === 0) return null;

  const cursor = new Date(
    Date.UTC(
      params.fromDate.getUTCFullYear(),
      params.fromDate.getUTCMonth(),
      params.fromDate.getUTCDate(),
    ),
  );
  if (params.strictlyAfter) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const maxLookahead = Math.max(28, (params.intervalWeeks ?? 1) * 14);
  for (let i = 0; i < maxLookahead; i++) {
    if (params.endsOn && cursor.getTime() > params.endsOn.getTime()) {
      return null;
    }
    if (validDays.includes(cursor.getUTCDay())) {
      return cursor;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return null;
}

@Injectable()
export class B2BSchedulesService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(ProductionService) private readonly productionService: ProductionService,
  ) {}

  private scheduleInclude() {
    return {
      customer: { select: { id: true, code: true, name: true, companyName: true } },
      location: { select: { id: true, code: true, name: true } },
      workflowProfile: { select: { id: true, code: true, name: true } },
      lines: {
        orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }],
        include: {
          item: {
            select: {
              id: true,
              sku: true,
              name: true,
              unitOfMeasure: true,
              defaultPriceCents: true,
            },
          },
          bom: {
            select: { id: true, code: true, name: true, version: true, status: true, yieldQty: true },
          },
          unit: {
            select: { id: true, code: true, symbol: true, name: true },
          },
        },
      },
      runs: {
        orderBy: { createdAt: "desc" as const },
        take: 10,
        include: {
          order: { select: { id: true, orderNumber: true, status: true, planningStatus: true } },
          productionBatch: {
            select: { id: true, batchNumber: true, status: true, plannedOutputQtyDecimal: true },
          },
        },
      },
    };
  }

  private resolveOrgId(tenant: AuthenticatedOrganization): string {
    if (!tenant.organizationId) {
      throw new BadRequestException("Active organization context is required.");
    }
    return tenant.organizationId;
  }

  private async prepareScheduleLinesTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    lines: B2BScheduleLineInput[],
  ) {
    if (!lines.length) {
      throw new BadRequestException("At least one schedule line item is required.");
    }

    const prepared: Array<{
      itemId: string;
      bomId: string | null;
      unitId: string | null;
      conversionFactorDecimal: string;
      quantityDecimal: string;
      baseQuantityDecimal: string;
      unitPriceCentsOverride: number | null;
      notes: string | null;
      sortOrder: number;
    }> = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const item = await tx.item.findFirst({
        where: { id: line.itemId, organizationId },
        select: { id: true, sku: true, name: true, unitOfMeasure: true },
      });
      if (!item) {
        throw new NotFoundException(`Catalog item "${line.itemId}" was not found.`);
      }

      const qtyMicro = parseDecimalToMicro(line.quantityDecimal);
      if (qtyMicro <= 0n) {
        throw new BadRequestException(
          `Schedule quantity for "${item.sku}" must be greater than zero.`,
        );
      }

      const unitRes = await resolveUnitFactorMicroForItemTx(
        tx,
        organizationId,
        line.unitId,
        item.unitOfMeasure,
      );
      if (!unitRes.compatible) {
        throw new BadRequestException(
          `Selected unit is incompatible with item "${item.sku}" base unit (${item.unitOfMeasure}).`,
        );
      }

      let resolvedBomId: string | null = line.bomId ?? null;
      if (resolvedBomId) {
        const bom = await tx.billOfMaterial.findFirst({
          where: { id: resolvedBomId, organizationId },
          select: { id: true },
        });
        if (!bom) {
          throw new BadRequestException(`BOM "${resolvedBomId}" was not found.`);
        }
      } else {
        const defaultBom = await tx.billOfMaterial.findFirst({
          where: { organizationId, itemId: item.id, status: BomStatus.ACTIVE },
          orderBy: [{ isDefault: "desc" }, { version: "desc" }],
          select: { id: true },
        });
        resolvedBomId = defaultBom?.id ?? null;
      }

      const baseMicro = mulMicro(qtyMicro, unitRes.factorMicro);
      prepared.push({
        itemId: item.id,
        bomId: resolvedBomId,
        unitId: unitRes.unitId,
        conversionFactorDecimal: microToDecimalString(unitRes.factorMicro),
        quantityDecimal: microToDecimalString(qtyMicro),
        baseQuantityDecimal: microToDecimalString(baseMicro),
        unitPriceCentsOverride: line.unitPriceCentsOverride ?? null,
        notes: line.notes?.trim() || null,
        sortOrder: line.sortOrder ?? i,
      });
    }

    return prepared;
  }

  async listSchedules(
    tenant: AuthenticatedOrganization,
    query: { status?: B2BScheduleStatus; customerId?: string; locationId?: string },
  ) {
    const organizationId = this.resolveOrgId(tenant);
    return this.prismaService.raw.b2BProductionSchedule.findMany({
      where: {
        organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
      },
      include: this.scheduleInclude(),
      orderBy: [{ status: "asc" }, { nextRunDate: "asc" }, { createdAt: "desc" }],
    });
  }

  async getSchedule(tenant: AuthenticatedOrganization, scheduleId: string) {
    const organizationId = this.resolveOrgId(tenant);
    const schedule = await this.prismaService.raw.b2BProductionSchedule.findFirst({
      where: { id: scheduleId, organizationId },
      include: this.scheduleInclude(),
    });
    if (!schedule) {
      throw new NotFoundException("B2B production schedule was not found.");
    }

    const readiness = await this.evaluateScheduleReadiness(organizationId, schedule);
    return { ...schedule, readiness };
  }

  async createSchedule(
    tenant: AuthenticatedOrganization,
    input: CreateB2BScheduleInput,
  ) {
    const organizationId = this.resolveOrgId(tenant);
    const days = [...new Set(input.daysOfWeek.filter((d) => d >= 0 && d <= 6))].sort(
      (a, b) => a - b,
    );
    if (days.length === 0) {
      throw new BadRequestException("Select at least one day of the week (0=Sun..6=Sat).");
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, organizationId },
        select: { id: true, name: true },
      });
      if (!customer) {
        throw new NotFoundException("Customer was not found.");
      }

      const location = await tx.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true, status: true },
      });
      if (!location || location.status !== LocationStatus.ACTIVE) {
        throw new BadRequestException("Location must exist and be ACTIVE.");
      }

      const preparedLines = await this.prepareScheduleLinesTx(
        tx,
        organizationId,
        input.lines,
      );

      const startsOn = input.startsOn ? new Date(input.startsOn) : new Date();
      const endsOn = input.endsOn ? new Date(input.endsOn) : null;
      const nextRunDate = computeNextRunDate({
        daysOfWeek: days,
        intervalWeeks: input.intervalWeeks ?? 1,
        fromDate: startsOn,
        endsOn,
        strictlyAfter: false,
      });

      const code =
        input.code?.trim().toUpperCase() ||
        `B2B-SCH-${Date.now().toString(36).toUpperCase().slice(-6)}`;

      return tx.b2BProductionSchedule.create({
        data: {
          organizationId,
          code,
          name: input.name.trim(),
          customerId: customer.id,
          locationId: location.id,
          workflowProfileId: input.workflowProfileId ?? null,
          status: B2BScheduleStatus.ACTIVE,
          daysOfWeek: days,
          intervalWeeks: Math.max(1, input.intervalWeeks ?? 1),
          timezone: input.timezone?.trim() || "UTC",
          cutoffTime: input.cutoffTime?.trim() || "14:00",
          targetReadyTime: input.targetReadyTime?.trim() || "06:00",
          leadHours: Math.max(0, input.leadHours ?? 12),
          autoCreateBatches: input.autoCreateBatches ?? true,
          autoRetryOnRestock: input.autoRetryOnRestock ?? false,
          priority: input.priority ?? ProductionPriority.NORMAL,
          startsOn,
          endsOn,
          nextRunDate,
          notes: input.notes?.trim() || null,
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
          lines: { create: preparedLines },
        },
        include: this.scheduleInclude(),
      });
    });
  }

  async updateSchedule(
    tenant: AuthenticatedOrganization,
    scheduleId: string,
    input: UpdateB2BScheduleInput,
  ) {
    const organizationId = this.resolveOrgId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.b2BProductionSchedule.findFirst({
        where: { id: scheduleId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("B2B production schedule was not found.");
      }

      const nextDays = input.daysOfWeek
        ? [...new Set(input.daysOfWeek.filter((d) => d >= 0 && d <= 6))].sort((a, b) => a - b)
        : existing.daysOfWeek;
      if (nextDays.length === 0) {
        throw new BadRequestException("Select at least one day of the week.");
      }

      const nextEndsOn =
        input.endsOn === undefined
          ? existing.endsOn
          : input.endsOn
            ? new Date(input.endsOn)
            : null;
      const nextStatus = input.status ?? existing.status;
      const nextRunDate =
        nextStatus === B2BScheduleStatus.ACTIVE
          ? computeNextRunDate({
              daysOfWeek: nextDays,
              intervalWeeks: input.intervalWeeks ?? existing.intervalWeeks,
              fromDate: new Date(),
              endsOn: nextEndsOn,
              strictlyAfter: false,
            })
          : null;

      if (input.lines) {
        const preparedLines = await this.prepareScheduleLinesTx(
          tx,
          organizationId,
          input.lines,
        );
        await tx.b2BProductionScheduleLine.deleteMany({ where: { scheduleId } });
        await tx.b2BProductionScheduleLine.createMany({
          data: preparedLines.map((l) => ({ ...l, scheduleId })),
        });
      }

      return tx.b2BProductionSchedule.update({
        where: { id: scheduleId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
          ...(input.workflowProfileId !== undefined
            ? { workflowProfileId: input.workflowProfileId }
            : {}),
          status: nextStatus,
          daysOfWeek: nextDays,
          ...(input.intervalWeeks !== undefined
            ? { intervalWeeks: Math.max(1, input.intervalWeeks) }
            : {}),
          ...(input.timezone !== undefined ? { timezone: input.timezone.trim() || "UTC" } : {}),
          ...(input.cutoffTime !== undefined ? { cutoffTime: input.cutoffTime.trim() } : {}),
          ...(input.targetReadyTime !== undefined
            ? { targetReadyTime: input.targetReadyTime.trim() }
            : {}),
          ...(input.leadHours !== undefined ? { leadHours: Math.max(0, input.leadHours) } : {}),
          ...(input.autoCreateBatches !== undefined
            ? { autoCreateBatches: input.autoCreateBatches }
            : {}),
          ...(input.autoRetryOnRestock !== undefined
            ? { autoRetryOnRestock: input.autoRetryOnRestock }
            : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          endsOn: nextEndsOn,
          nextRunDate,
          ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
          updatedByUserId: tenant.userId,
        },
        include: this.scheduleInclude(),
      });
    });
  }

  async setScheduleStatus(
    tenant: AuthenticatedOrganization,
    scheduleId: string,
    status: B2BScheduleStatus,
  ) {
    return this.updateSchedule(tenant, scheduleId, { status });
  }

  async listRuns(
    tenant: AuthenticatedOrganization,
    query: { scheduleId?: string; status?: B2BScheduleRunStatus; limit?: number },
  ) {
    const organizationId = this.resolveOrgId(tenant);
    return this.prismaService.raw.b2BProductionScheduleRun.findMany({
      where: {
        organizationId,
        ...(query.scheduleId ? { scheduleId: query.scheduleId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        schedule: {
          select: {
            id: true,
            code: true,
            name: true,
            customer: { select: { id: true, name: true, companyName: true } },
            location: { select: { id: true, code: true, name: true } },
          },
        },
        order: { select: { id: true, orderNumber: true, status: true, planningStatus: true } },
        productionBatch: {
          select: { id: true, batchNumber: true, status: true, plannedOutputQtyDecimal: true },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      take: Math.min(100, Math.max(1, query.limit ?? 50)),
    });
  }

  private async evaluateScheduleReadiness(
    organizationId: string,
    schedule: {
      locationId: string;
      location: { code: string };
      lines: Array<{
        id: string;
        itemId: string;
        bomId: string | null;
        baseQuantityDecimal: unknown;
        item: { sku: string; name: string };
      }>;
    },
  ) {
    return this.prismaService.raw.$transaction(async (tx) => {
      const aggregatedShortages: MaterialShortageItem[] = [];
      const lineReports = [];
      for (const line of schedule.lines) {
        if (!line.bomId) {
          lineReports.push({
            lineId: line.id,
            itemId: line.itemId,
            sku: line.item.sku,
            name: line.item.name,
            ready: true,
            bomId: null,
            shortages: [],
          });
          continue;
        }
        const report = await evaluateBomAvailabilityTx(tx, {
          organizationId,
          locationId: schedule.locationId,
          locationCode: schedule.location.code,
          bomId: line.bomId,
          plannedOutputQtyDecimal: String(line.baseQuantityDecimal),
        });
        lineReports.push({
          lineId: line.id,
          itemId: line.itemId,
          sku: line.item.sku,
          name: line.item.name,
          ...serializeAvailabilityReport(report),
        });
        aggregatedShortages.push(...report.shortages);
      }

      return {
        ready: aggregatedShortages.length === 0,
        shortages: aggregatedShortages,
        lines: lineReports,
      };
    });
  }

  async runSingleScheduleForDate(
    tenant: AuthenticatedOrganization,
    scheduleId: string,
    scheduledForDate: string,
    options?: { allowExistingRetry?: boolean },
  ) {
    const organizationId = this.resolveOrgId(tenant);
    const schedule = await this.prismaService.raw.b2BProductionSchedule.findFirst({
      where: { id: scheduleId, organizationId },
      include: this.scheduleInclude(),
    });
    if (!schedule) {
      throw new NotFoundException("B2B production schedule was not found.");
    }

    const existingRun = await this.prismaService.raw.b2BProductionScheduleRun.findUnique({
      where: {
        scheduleId_scheduledForDate: { scheduleId, scheduledForDate },
      },
    });
    if (
      existingRun &&
      (existingRun.status === B2BScheduleRunStatus.GENERATED ||
        existingRun.status === B2BScheduleRunStatus.COMPLETED)
    ) {
      return { run: existingRun, skipped: true };
    }
    if (existingRun && !options?.allowExistingRetry) {
      return { run: existingRun, skipped: true };
    }

    // 1. Strict pre-batch decimal material readiness check across all schedule lines.
    const readiness = await this.evaluateScheduleReadiness(organizationId, schedule);
    const now = new Date();

    if (!readiness.ready) {
      const run = existingRun
        ? await this.prismaService.raw.b2BProductionScheduleRun.update({
            where: { id: existingRun.id },
            data: {
              status: B2BScheduleRunStatus.BLOCKED_SHORTAGE,
              shortageSnapshot: readiness.shortages as unknown as Prisma.InputJsonValue,
              errorMessage: `Blocked due to ${readiness.shortages.length} material shortage(s).`,
              attemptCount: { increment: 1 },
              lastAttemptAt: now,
              triggeredByUserId: tenant.userId,
            },
          })
        : await this.prismaService.raw.b2BProductionScheduleRun.create({
            data: {
              organizationId,
              scheduleId,
              scheduledForDate,
              status: B2BScheduleRunStatus.BLOCKED_SHORTAGE,
              shortageSnapshot: readiness.shortages as unknown as Prisma.InputJsonValue,
              errorMessage: `Blocked due to ${readiness.shortages.length} material shortage(s).`,
              attemptCount: 1,
              triggeredByUserId: tenant.userId,
              lastAttemptAt: now,
            },
          });
      return { run, skipped: false, blocked: true, shortages: readiness.shortages };
    }

    // 2. Create confirmed B2B Order + OrderLines for this schedule occurrence.
    const orgSettings = await this.prismaService.raw.organizationSettings.findUnique({
      where: { organizationId },
      select: { defaultCurrency: true },
    });
    const currency = orgSettings?.defaultCurrency || "USD";
    const orderNumber = `B2B-${schedule.code}-${scheduledForDate.replace(/-/g, "")}`.slice(0, 60);

    let subtotalCents = 0;
    const orderLinesData = schedule.lines.map((line) => {
      const qtyMicro = decimalLikeToMicro(line.quantityDecimal, 1);
      const baseMicro = decimalLikeToMicro(line.baseQuantityDecimal, 1);
      const unitPriceCents =
        line.unitPriceCentsOverride ?? line.item.defaultPriceCents ?? 0;
      const lineTotalCents = Number(
        (BigInt(Math.max(0, unitPriceCents)) * qtyMicro + SCALE_FACTOR / 2n) / SCALE_FACTOR,
      );
      subtotalCents += lineTotalCents;

      return {
        organizationId,
        itemId: line.itemId,
        sku: line.item.sku,
        name: line.item.name,
        unitOfMeasure: line.unit?.symbol ?? line.item.unitOfMeasure,
        unitId: line.unitId ?? null,
        conversionFactorDecimal: line.conversionFactorDecimal
          ? String(line.conversionFactorDecimal)
          : "1",
        quantityDecimal: String(line.quantityDecimal),
        orderedBaseQtyDecimal: String(line.baseQuantityDecimal),
        quantity: Math.max(1, microToIntRound(qtyMicro)),
        orderedBaseQty: Math.max(1, microToIntRound(baseMicro)),
        productionRequiredBaseQty: Math.max(1, microToIntCeil(baseMicro)),
        customBomId: line.bomId ?? null,
        unitPriceCents,
        lineTotalCents,
      };
    });

    const createdOrder = await this.prismaService.raw.order.upsert({
      where: {
        organizationId_orderNumber: { organizationId, orderNumber },
      },
      create: {
        organizationId,
        orderNumber,
        channel: OrderChannel.B2B,
        orderType: OrderType.PREORDER,
        planningStatus: schedule.autoCreateBatches
          ? OrderPlanningStatus.SCHEDULED
          : OrderPlanningStatus.PENDING_REVIEW,
        status: OrderStatus.CONFIRMED,
        locationId: schedule.locationId,
        customerId: schedule.customerId,
        currency,
        subtotalCents,
        totalCents: subtotalCents,
        autoPlanProduction: schedule.autoCreateBatches,
        scheduledTargetAt: new Date(`${scheduledForDate}T${schedule.targetReadyTime}:00Z`),
        confirmedAt: now,
        confirmedByUserId: tenant.userId,
        notes: `Auto-generated from B2B schedule ${schedule.code} (${schedule.name})`,
        metadata: {
          b2bScheduleId: schedule.id,
          b2bScheduleCode: schedule.code,
          scheduledForDate,
        } as Prisma.InputJsonValue,
        createdByUserId: tenant.userId,
        lines: { create: orderLinesData },
      },
      update: {
        planningStatus: schedule.autoCreateBatches
          ? OrderPlanningStatus.SCHEDULED
          : OrderPlanningStatus.PENDING_REVIEW,
      },
    });

    // 3. Auto-create primary linked production batch with atomic decimal stock reservation.
    let createdBatchId: string | null = null;
    if (schedule.autoCreateBatches) {
      const primaryLine = schedule.lines.find((l) => l.bomId) ?? schedule.lines[0];
      if (primaryLine) {
        try {
          const batch = await this.productionService.createBatch(tenant, {
            locationId: schedule.locationId,
            outputItemId: primaryLine.itemId,
            bomId: primaryLine.bomId ?? undefined,
            workflowProfileId: schedule.workflowProfileId ?? undefined,
            outputUnitId: primaryLine.unitId ?? undefined,
            plannedOutputQtyDecimal: String(primaryLine.baseQuantityDecimal),
            autoReserveMaterials: true,
            name: `${schedule.name} (${scheduledForDate})`,
            priority: schedule.priority,
            scheduledStartAt: new Date(
              `${scheduledForDate}T${schedule.cutoffTime}:00Z`,
            ).toISOString(),
            notes: `B2B schedule ${schedule.code} for order ${createdOrder.orderNumber}`,
            metadata: {
              orderId: createdOrder.id,
              b2bScheduleId: schedule.id,
              b2bScheduleCode: schedule.code,
              scheduledForDate,
            },
          });
          createdBatchId = batch.id;

          await this.prismaService.raw.productionBatch.update({
            where: { id: batch.id },
            data: { orderId: createdOrder.id },
          });
        } catch (err) {
          const response =
            err instanceof ConflictException
              ? (err.getResponse() as { shortages?: MaterialShortageItem[]; message?: string })
              : null;
          const run = existingRun
            ? await this.prismaService.raw.b2BProductionScheduleRun.update({
                where: { id: existingRun.id },
                data: {
                  status: B2BScheduleRunStatus.BLOCKED_SHORTAGE,
                  orderId: createdOrder.id,
                  shortageSnapshot: (response?.shortages ?? []) as unknown as Prisma.InputJsonValue,
                  errorMessage:
                    response?.message ??
                    (err instanceof Error ? err.message : "Batch creation failed."),
                  attemptCount: { increment: 1 },
                  lastAttemptAt: now,
                  triggeredByUserId: tenant.userId,
                },
              })
            : await this.prismaService.raw.b2BProductionScheduleRun.create({
                data: {
                  organizationId,
                  scheduleId,
                  scheduledForDate,
                  status: B2BScheduleRunStatus.BLOCKED_SHORTAGE,
                  orderId: createdOrder.id,
                  shortageSnapshot: (response?.shortages ?? []) as unknown as Prisma.InputJsonValue,
                  errorMessage:
                    response?.message ??
                    (err instanceof Error ? err.message : "Batch creation failed."),
                  attemptCount: 1,
                  triggeredByUserId: tenant.userId,
                  lastAttemptAt: now,
                },
              });
          return { run, skipped: false, blocked: true, shortages: response?.shortages ?? [] };
        }
      }
    }

    const nextRunDate = computeNextRunDate({
      daysOfWeek: schedule.daysOfWeek,
      intervalWeeks: schedule.intervalWeeks,
      fromDate: new Date(`${scheduledForDate}T00:00:00Z`),
      endsOn: schedule.endsOn,
      strictlyAfter: true,
    });

    await this.prismaService.raw.b2BProductionSchedule.update({
      where: { id: schedule.id },
      data: {
        lastGeneratedAt: now,
        nextRunDate,
      },
    });

    const run = existingRun
      ? await this.prismaService.raw.b2BProductionScheduleRun.update({
          where: { id: existingRun.id },
          data: {
            status: B2BScheduleRunStatus.GENERATED,
            orderId: createdOrder.id,
            productionBatchId: createdBatchId,
            shortageSnapshot: Prisma.DbNull,
            errorMessage: null,
            attemptCount: { increment: 1 },
            lastAttemptAt: now,
            triggeredByUserId: tenant.userId,
          },
        })
      : await this.prismaService.raw.b2BProductionScheduleRun.create({
          data: {
            organizationId,
            scheduleId,
            scheduledForDate,
            status: B2BScheduleRunStatus.GENERATED,
            orderId: createdOrder.id,
            productionBatchId: createdBatchId,
            attemptCount: 1,
            triggeredByUserId: tenant.userId,
            lastAttemptAt: now,
          },
        });

    return { run, skipped: false, blocked: false, shortages: [] };
  }

  async generateDueRuns(
    tenant: AuthenticatedOrganization,
    options?: { targetDate?: string },
  ) {
    const organizationId = this.resolveOrgId(tenant);
    const targetDate = options?.targetDate
      ? new Date(`${options.targetDate}T23:59:59Z`)
      : new Date();
    const targetIso = formatIsoDate(targetDate);

    const dueSchedules = await this.prismaService.raw.b2BProductionSchedule.findMany({
      where: {
        organizationId,
        status: B2BScheduleStatus.ACTIVE,
        nextRunDate: { lte: targetDate },
      },
      select: { id: true, code: true, name: true, nextRunDate: true },
    });

    const results = [];
    for (const sch of dueSchedules) {
      const dateStr = sch.nextRunDate ? formatIsoDate(sch.nextRunDate) : targetIso;
      const res = await this.runSingleScheduleForDate(tenant, sch.id, dateStr, {
        allowExistingRetry: false,
      });
      results.push({ scheduleId: sch.id, code: sch.code, scheduledForDate: dateStr, ...res });
    }

    return {
      evaluated: dueSchedules.length,
      generated: results.filter((r) => !r.skipped && !r.blocked).length,
      blockedShortage: results.filter((r) => r.blocked).length,
      skipped: results.filter((r) => r.skipped).length,
      results,
    };
  }

  async retryRun(tenant: AuthenticatedOrganization, runId: string) {
    const organizationId = this.resolveOrgId(tenant);
    const existing = await this.prismaService.raw.b2BProductionScheduleRun.findFirst({
      where: { id: runId, organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Schedule run was not found.");
    }
    if (
      existing.status !== B2BScheduleRunStatus.BLOCKED_SHORTAGE &&
      existing.status !== B2BScheduleRunStatus.FAILED
    ) {
      throw new BadRequestException(
        `Only BLOCKED_SHORTAGE or FAILED runs can be retried (current status: ${existing.status}).`,
      );
    }
    return this.runSingleScheduleForDate(
      tenant,
      existing.scheduleId,
      existing.scheduledForDate,
      { allowExistingRetry: true },
    );
  }
}
