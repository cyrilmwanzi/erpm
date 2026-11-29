import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  CodStatus,
  DeliveryMode,
  DeliveryRunStatus,
  DeliveryStage,
  DeliveryStopStatus,
  FulfillmentStatus,
  FulfillmentType,
  LocationStatus,
  NotificationEventType,
  Prisma,
  StaffStatus,
  VehicleStatus,
  OrganizationContext,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import { OrdersService } from "../orders/orders.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { MpesaPaymentService } from "../payments/mpesa-payment.service.js";
import {
  generateTrackingCode,
  generateTrackingToken,
  hashTrackingToken,
} from "./delivery-security.utils.js";
import { FulfillmentNotificationsService } from "./fulfillment-notifications.service.js";
import { FulfillmentsService } from "./fulfillments.service.js";

export interface CreateDeliveryRunInput {
  locationId: string;
  driverStaffId?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  vehicleId?: string | null;
  plannedDepartureAt?: string | null;
  notes?: string | null;
  fulfillmentIds?: string[];
}

export interface UpdateDeliveryRunInput {
  driverStaffId?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  vehicleId?: string | null;
  plannedDepartureAt?: string | null;
  notes?: string | null;
  status?: DeliveryRunStatus;
}

export interface AddRunStopsInput {
  stops: Array<{
    fulfillmentId: string;
    etaAt?: string | null;
    notes?: string | null;
  }>;
}

export interface ReorderRunStopsInput {
  orderedStopIds: string[];
}

export interface DispatchRunInput {
  issueOtp?: boolean;
  notes?: string | null;
}

export interface RecordStopCodInput {
  method: "CASH" | "MPESA";
  amountCents: number;
  cashTenderedCents?: number;
  phoneNumber?: string;
  reference?: string | null;
  notes?: string | null;
}

export interface ReconcileRunCodInput {
  reconciledCents: number;
  notes?: string | null;
}

export interface ListDeliveryRunsQuery {
  status?: DeliveryRunStatus;
  locationId?: string;
  driverStaffId?: string;
  vehicleId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

function generateRunNumber(): string {
  return `RUN-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;
}

@Injectable()
export class DeliveryRunsService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(OrdersService) private readonly ordersService: OrdersService,
    @Inject(FulfillmentsService)
    private readonly fulfillmentsService: FulfillmentsService,
    @Inject(FulfillmentNotificationsService)
    private readonly notificationsService: FulfillmentNotificationsService,
    @Inject(MpesaPaymentService)
    private readonly mpesaPaymentService: MpesaPaymentService,
  ) {}

  async createRun(
    tenant: AuthenticatedOrganization,
    input: CreateDeliveryRunInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const location = await this.prismaService.raw.location.findFirst({
      where: { id: input.locationId, organizationId },
      select: { id: true, status: true },
    });
    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException("Location must exist and be ACTIVE.");
    }

    let resolvedDriverName = input.driverName?.trim() || null;
    let resolvedDriverPhone = input.driverPhone?.trim() || null;
    if (input.driverStaffId) {
      const driver = await this.prismaService.raw.staffProfile.findFirst({
        where: { id: input.driverStaffId, organizationId },
        select: { id: true, status: true, displayName: true, phone: true },
      });
      if (!driver || driver.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException(
          "Assigned driver staff profile must exist and not be offboarded.",
        );
      }
      resolvedDriverName = resolvedDriverName ?? driver.displayName;
      resolvedDriverPhone = resolvedDriverPhone ?? driver.phone;
    }

    if (input.vehicleId) {
      const vehicle = await this.prismaService.raw.deliveryVehicle.findFirst({
        where: { id: input.vehicleId, organizationId },
        select: { id: true, status: true },
      });
      if (!vehicle || vehicle.status !== VehicleStatus.ACTIVE) {
        throw new BadRequestException(
          "Assigned delivery vehicle must exist and be ACTIVE.",
        );
      }
    }

    const runNumber = generateRunNumber();
    const run = await this.prismaService.raw.$transaction(async (tx) => {
      const created = await tx.deliveryRun.create({
        data: {
          organizationId,
          runNumber,
          locationId: location.id,
          driverStaffId: input.driverStaffId ?? null,
          driverName: resolvedDriverName,
          driverPhone: resolvedDriverPhone,
          vehicleId: input.vehicleId ?? null,
          status: DeliveryRunStatus.PLANNED,
          plannedDepartureAt: input.plannedDepartureAt
            ? new Date(input.plannedDepartureAt)
            : null,
          notes: input.notes?.trim() || null,
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.run.created",
          resourceType: "DeliveryRun",
          resourceId: created.id,
          metadata: {
            runNumber,
            locationId: location.id,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return created;
    });

    if (input.fulfillmentIds && input.fulfillmentIds.length > 0) {
      return this.addStops(
        tenant,
        run.id,
        {
          stops: input.fulfillmentIds.map((fulfillmentId) => ({ fulfillmentId })),
        },
        ipAddress,
      );
    }

    return this.getRun(tenant, run.id);
  }

  async listRuns(
    tenant: AuthenticatedOrganization,
    query: ListDeliveryRunsQuery,
  ) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const dateFilter: Prisma.DateTimeNullableFilter | undefined =
      query.dateFrom || query.dateTo
        ? {
            ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
            ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
          }
        : undefined;

    const rows = await this.prismaService.scoped.deliveryRun.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.driverStaffId ? { driverStaffId: query.driverStaffId } : {}),
        ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
        ...(dateFilter ? { plannedDepartureAt: dateFilter } : {}),
        ...(search
          ? {
              OR: [
                { runNumber: { contains: search, mode: "insensitive" } },
                { driverName: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true } },
        driverStaff: { select: { id: true, displayName: true, phone: true } },
        vehicle: {
          select: {
            id: true,
            code: true,
            name: true,
            vehicleType: true,
            plateNumber: true,
          },
        },
        _count: { select: { stops: true } },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor,
    };
  }

  async getRun(tenant: AuthenticatedOrganization, runId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const run = await this.prismaService.scoped.deliveryRun.findUnique({
      where: { id: runId },
      include: {
        location: { select: { id: true, code: true, name: true } },
        driverStaff: {
          select: { id: true, displayName: true, phone: true, workEmail: true },
        },
        vehicle: true,
        stops: {
          orderBy: { sequence: "asc" },
          include: {
            fulfillment: {
              include: {
                customer: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    companyName: true,
                    phone: true,
                  },
                },
                order: {
                  select: {
                    id: true,
                    orderNumber: true,
                    currency: true,
                    totalCents: true,
                    paidAmountCents: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!run) {
      throw new NotFoundException("Delivery run was not found.");
    }
    return run;
  }

  async updateRun(
    tenant: AuthenticatedOrganization,
    runId: string,
    input: UpdateDeliveryRunInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    let resolvedDriverName = input.driverName;
    let resolvedDriverPhone = input.driverPhone;
    if (input.driverStaffId) {
      const driver = await this.prismaService.raw.staffProfile.findFirst({
        where: { id: input.driverStaffId, organizationId },
        select: { id: true, status: true, displayName: true, phone: true },
      });
      if (!driver || driver.status === StaffStatus.OFFBOARDED) {
        throw new BadRequestException(
          "Assigned driver staff profile must exist and not be offboarded.",
        );
      }
      resolvedDriverName = resolvedDriverName ?? driver.displayName;
      resolvedDriverPhone = resolvedDriverPhone ?? driver.phone;
    }

    if (input.vehicleId) {
      const vehicle = await this.prismaService.raw.deliveryVehicle.findFirst({
        where: { id: input.vehicleId, organizationId },
        select: { id: true, status: true },
      });
      if (!vehicle || vehicle.status !== VehicleStatus.ACTIVE) {
        throw new BadRequestException(
          "Assigned delivery vehicle must exist and be ACTIVE.",
        );
      }
    }

    await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.deliveryRun.findFirst({
        where: { id: runId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Delivery run was not found.");
      }
      if (
        existing.status === DeliveryRunStatus.COMPLETED ||
        existing.status === DeliveryRunStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot modify a ${existing.status} delivery run.`,
        );
      }

      await tx.deliveryRun.update({
        where: { id: existing.id },
        data: {
          ...(input.driverStaffId !== undefined
            ? { driverStaffId: input.driverStaffId }
            : {}),
          ...(resolvedDriverName !== undefined
            ? { driverName: resolvedDriverName?.trim() || null }
            : {}),
          ...(resolvedDriverPhone !== undefined
            ? { driverPhone: resolvedDriverPhone?.trim() || null }
            : {}),
          ...(input.vehicleId !== undefined
            ? { vehicleId: input.vehicleId }
            : {}),
          ...(input.plannedDepartureAt !== undefined
            ? {
                plannedDepartureAt: input.plannedDepartureAt
                  ? new Date(input.plannedDepartureAt)
                  : null,
              }
            : {}),
          ...(input.notes !== undefined
            ? { notes: input.notes?.trim() || null }
            : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.run.updated",
          resourceType: "DeliveryRun",
          resourceId: existing.id,
          metadata: { runNumber: existing.runNumber } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getRun(tenant, runId);
  }

  async addStops(
    tenant: AuthenticatedOrganization,
    runId: string,
    input: AddRunStopsInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const run = await tx.deliveryRun.findFirst({
        where: { id: runId, organizationId },
        include: {
          vehicle: true,
          stops: {
            include: {
              fulfillment: {
                select: { parcelCount: true, totalWeightGrams: true },
              },
            },
            orderBy: { sequence: "asc" },
          },
        },
      });
      if (!run) {
        throw new NotFoundException("Delivery run was not found.");
      }
      if (
        run.status !== DeliveryRunStatus.PLANNED &&
        run.status !== DeliveryRunStatus.LOADING
      ) {
        throw new BadRequestException(
          `Stops can only be added while a run is PLANNED or LOADING (current: ${run.status}).`,
        );
      }

      const maxSeq = run.stops.reduce(
        (acc, s) => Math.max(acc, s.sequence),
        0,
      );
      let nextSeq = maxSeq + 1;
      let totalParcels = run.stops.reduce(
        (sum, s) => sum + (s.fulfillment.parcelCount || 1),
        0,
      );
      let totalWeightGrams = run.stops.reduce(
        (sum, s) => sum + (s.fulfillment.totalWeightGrams || 0),
        0,
      );
      let addedCodExpected = 0;

      for (const item of input.stops) {
        const fulfillment = await tx.orderFulfillment.findFirst({
          where: { id: item.fulfillmentId, organizationId },
          include: {
            order: {
              select: { totalCents: true, paidAmountCents: true },
            },
          },
        });
        if (!fulfillment) {
          throw new NotFoundException(
            `Fulfillment "${item.fulfillmentId}" was not found.`,
          );
        }
        if (
          fulfillment.type !== FulfillmentType.DELIVERY &&
          fulfillment.type !== FulfillmentType.PREORDER
        ) {
          throw new BadRequestException(
            `Fulfillment "${fulfillment.fulfillmentNumber}" is type ${fulfillment.type} and cannot be added to a delivery run.`,
          );
        }
        if (
          fulfillment.status === FulfillmentStatus.COMPLETED ||
          fulfillment.status === FulfillmentStatus.CANCELLED
        ) {
          throw new BadRequestException(
            `Fulfillment "${fulfillment.fulfillmentNumber}" is already ${fulfillment.status}.`,
          );
        }
        if (run.stops.some((s) => s.fulfillmentId === fulfillment.id)) {
          throw new ConflictException(
            `Fulfillment "${fulfillment.fulfillmentNumber}" is already in this run.`,
          );
        }

        const activeOtherStop = await tx.deliveryRunStop.findFirst({
          where: {
            organizationId,
            fulfillmentId: fulfillment.id,
            status: {
              in: [
                DeliveryStopStatus.PENDING,
                DeliveryStopStatus.EN_ROUTE,
                DeliveryStopStatus.ARRIVED,
              ],
            },
            run: {
              status: {
                in: [
                  DeliveryRunStatus.PLANNED,
                  DeliveryRunStatus.LOADING,
                  DeliveryRunStatus.DISPATCHED,
                  DeliveryRunStatus.IN_PROGRESS,
                ],
              },
            },
          },
          include: { run: { select: { runNumber: true } } },
        });
        if (activeOtherStop) {
          throw new ConflictException(
            `Fulfillment "${fulfillment.fulfillmentNumber}" is already assigned to active run "${activeOtherStop.run.runNumber}".`,
          );
        }

        totalParcels += fulfillment.parcelCount || 1;
        totalWeightGrams += fulfillment.totalWeightGrams || 0;

        if (
          run.vehicle?.maxParcels &&
          totalParcels > run.vehicle.maxParcels
        ) {
          throw new BadRequestException(
            `Vehicle parcel capacity exceeded (${totalParcels}/${run.vehicle.maxParcels} parcels).`,
          );
        }
        if (
          run.vehicle?.maxWeightGrams &&
          totalWeightGrams > run.vehicle.maxWeightGrams
        ) {
          throw new BadRequestException(
            `Vehicle weight capacity exceeded (${totalWeightGrams}/${run.vehicle.maxWeightGrams} g).`,
          );
        }

        const codExpected =
          fulfillment.codExpectedCents > 0
            ? Math.max(
                0,
                fulfillment.codExpectedCents - fulfillment.codCollectedCents,
              )
            : 0;
        addedCodExpected += codExpected;

        await tx.deliveryRunStop.create({
          data: {
            organizationId,
            runId: run.id,
            fulfillmentId: fulfillment.id,
            sequence: nextSeq++,
            status: DeliveryStopStatus.PENDING,
            etaAt: item.etaAt ? new Date(item.etaAt) : null,
            codExpectedCents: codExpected,
            notes: item.notes?.trim() || null,
          },
        });

        await tx.orderFulfillment.update({
          where: { id: fulfillment.id },
          data: {
            deliveryMode: DeliveryMode.IN_HOUSE,
            deliveryStage: DeliveryStage.ASSIGNED,
            trackingCode: fulfillment.trackingCode ?? generateTrackingCode(),
            trackingTokenHash:
              fulfillment.trackingTokenHash ??
              hashTrackingToken(generateTrackingToken()),
            courierStaffId: run.driverStaffId,
            courierName: run.driverName,
            courierPhone: run.driverPhone,
            updatedByUserId: tenant.userId,
          },
        });
      }

      await tx.deliveryRun.update({
        where: { id: run.id },
        data: {
          status:
            run.status === DeliveryRunStatus.PLANNED
              ? DeliveryRunStatus.LOADING
              : run.status,
          codExpectedTotalCents: run.codExpectedTotalCents + addedCodExpected,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.run.stops_added",
          resourceType: "DeliveryRun",
          resourceId: run.id,
          metadata: {
            runNumber: run.runNumber,
            addedCount: input.stops.length,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getRun(tenant, runId);
  }

  async reorderStops(
    tenant: AuthenticatedOrganization,
    runId: string,
    input: ReorderRunStopsInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const run = await tx.deliveryRun.findFirst({
        where: { id: runId, organizationId },
        include: { stops: true },
      });
      if (!run) {
        throw new NotFoundException("Delivery run was not found.");
      }
      if (
        run.status === DeliveryRunStatus.COMPLETED ||
        run.status === DeliveryRunStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot reorder stops on a ${run.status} run.`,
        );
      }

      const existingIds = new Set(run.stops.map((s) => s.id));
      if (
        input.orderedStopIds.length !== run.stops.length ||
        input.orderedStopIds.some((id) => !existingIds.has(id)) ||
        new Set(input.orderedStopIds).size !== input.orderedStopIds.length
      ) {
        throw new BadRequestException(
          "orderedStopIds must contain every stop ID in this run exactly once.",
        );
      }

      // Temporary negative sequence to satisfy unique(runId, sequence)
      for (let i = 0; i < input.orderedStopIds.length; i++) {
        await tx.deliveryRunStop.update({
          where: { id: input.orderedStopIds[i]! },
          data: { sequence: -(i + 1) },
        });
      }
      for (let i = 0; i < input.orderedStopIds.length; i++) {
        await tx.deliveryRunStop.update({
          where: { id: input.orderedStopIds[i]! },
          data: { sequence: i + 1 },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.run.stops_reordered",
          resourceType: "DeliveryRun",
          resourceId: run.id,
          metadata: { runNumber: run.runNumber } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getRun(tenant, runId);
  }

  async removeStop(
    tenant: AuthenticatedOrganization,
    runId: string,
    stopId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const run = await tx.deliveryRun.findFirst({
        where: { id: runId, organizationId },
      });
      if (!run) {
        throw new NotFoundException("Delivery run was not found.");
      }
      if (
        run.status !== DeliveryRunStatus.PLANNED &&
        run.status !== DeliveryRunStatus.LOADING
      ) {
        throw new BadRequestException(
          "Stops can only be removed while the run is PLANNED or LOADING.",
        );
      }

      const stop = await tx.deliveryRunStop.findFirst({
        where: { id: stopId, runId: run.id, organizationId },
      });
      if (!stop) {
        throw new NotFoundException("Delivery run stop was not found.");
      }

      await tx.deliveryRunStop.delete({ where: { id: stop.id } });
      await tx.deliveryRun.update({
        where: { id: run.id },
        data: {
          codExpectedTotalCents: Math.max(
            0,
            run.codExpectedTotalCents - stop.codExpectedCents,
          ),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.orderFulfillment.update({
        where: { id: stop.fulfillmentId },
        data: {
          deliveryStage: DeliveryStage.PENDING_DISPATCH,
          courierStaffId: null,
          courierName: null,
          courierPhone: null,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.run.stop_removed",
          resourceType: "DeliveryRun",
          resourceId: run.id,
          metadata: {
            runNumber: run.runNumber,
            stopId: stop.id,
            fulfillmentId: stop.fulfillmentId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getRun(tenant, runId);
  }

  async dispatchRun(
    tenant: AuthenticatedOrganization,
    runId: string,
    input: DispatchRunInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const dispatchedFulfillmentIds = await this.prismaService.raw.$transaction(
      async (tx) => {
        const run = await tx.deliveryRun.findFirst({
          where: { id: runId, organizationId },
          include: {
            stops: {
              orderBy: { sequence: "asc" },
              include: { fulfillment: true },
            },
          },
        });
        if (!run) {
          throw new NotFoundException("Delivery run was not found.");
        }
        if (
          run.status !== DeliveryRunStatus.PLANNED &&
          run.status !== DeliveryRunStatus.LOADING
        ) {
          throw new BadRequestException(
            `Cannot dispatch a ${run.status} delivery run.`,
          );
        }
        if (run.stops.length === 0) {
          throw new BadRequestException(
            "Cannot dispatch a delivery run with zero stops.",
          );
        }
        if (!run.driverStaffId && !run.driverName) {
          throw new BadRequestException(
            "Assign a driver (driverStaffId or driverName) before dispatching the run.",
          );
        }

        const now = new Date();
        const fIds: string[] = [];

        for (const stop of run.stops) {
          const fulfillment = stop.fulfillment;
          if (!fulfillment.stockReserved && !fulfillment.stockDeducted) {
            await this.ordersService.reserveOrderStockInTx(tx, {
              organizationId,
              orderId: fulfillment.orderId,
            });
          }

          await tx.deliveryRunStop.update({
            where: { id: stop.id },
            data: { status: DeliveryStopStatus.EN_ROUTE },
          });

          await tx.orderFulfillment.update({
            where: { id: fulfillment.id },
            data: {
              status:
                fulfillment.status === FulfillmentStatus.PENDING
                  ? FulfillmentStatus.IN_PROGRESS
                  : fulfillment.status,
              deliveryMode: DeliveryMode.IN_HOUSE,
              deliveryStage: DeliveryStage.OUT_FOR_DELIVERY,
              outForDeliveryAt: fulfillment.outForDeliveryAt ?? now,
              stockReserved: true,
              confirmedAt: fulfillment.confirmedAt ?? now,
              confirmedByUserId: fulfillment.confirmedByUserId ?? tenant.userId,
              courierStaffId: run.driverStaffId,
              courierName: run.driverName,
              courierPhone: run.driverPhone,
              updatedByUserId: tenant.userId,
            },
          });

          fIds.push(fulfillment.id);
        }

        await tx.deliveryRun.update({
          where: { id: run.id },
          data: {
            status: DeliveryRunStatus.DISPATCHED,
            dispatchedAt: now,
            dispatchedByUserId: tenant.userId,
            ...(input.notes
              ? {
                  notes: run.notes
                    ? `${run.notes}\n[Dispatched]: ${input.notes.trim()}`
                    : input.notes.trim(),
                }
              : {}),
            updatedByUserId: tenant.userId,
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "delivery.run.dispatched",
            resourceType: "DeliveryRun",
            resourceId: run.id,
            metadata: {
              runNumber: run.runNumber,
              stopCount: run.stops.length,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return fIds;
      },
    );

    const notifications = [];
    for (const fId of dispatchedFulfillmentIds) {
      const notif =
        await this.notificationsService.dispatchFulfillmentNotification(
          tenant,
          {
            fulfillmentId: fId,
            eventType: NotificationEventType.DELIVERY_OUT_FOR_DELIVERY,
            triggerSource: "AUTO",
          },
          ipAddress,
        );
      notifications.push(notif);

      if (input.issueOtp) {
        await this.fulfillmentsService.issueDeliveryOtp(tenant, fId, ipAddress);
      }
    }

    return {
      run: await this.getRun(tenant, runId),
      notificationsSent: notifications.length,
    };
  }

  async arriveAtStop(
    tenant: AuthenticatedOrganization,
    runId: string,
    stopId: string,
    notes?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const run = await tx.deliveryRun.findFirst({
        where: { id: runId, organizationId },
      });
      if (!run) {
        throw new NotFoundException("Delivery run was not found.");
      }
      if (
        run.status !== DeliveryRunStatus.DISPATCHED &&
        run.status !== DeliveryRunStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          `Run must be DISPATCHED or IN_PROGRESS to mark stop arrival.`,
        );
      }

      const stop = await tx.deliveryRunStop.findFirst({
        where: { id: stopId, runId: run.id, organizationId },
      });
      if (!stop) {
        throw new NotFoundException("Delivery run stop was not found.");
      }

      const now = new Date();
      await tx.deliveryRunStop.update({
        where: { id: stop.id },
        data: {
          status: DeliveryStopStatus.ARRIVED,
          arrivedAt: stop.arrivedAt ?? now,
          ...(notes ? { notes: notes.trim() } : {}),
        },
      });

      if (run.status === DeliveryRunStatus.DISPATCHED) {
        await tx.deliveryRun.update({
          where: { id: run.id },
          data: {
            status: DeliveryRunStatus.IN_PROGRESS,
            updatedByUserId: tenant.userId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.run.stop_arrived",
          resourceType: "DeliveryRunStop",
          resourceId: stop.id,
          metadata: {
            runId: run.id,
            runNumber: run.runNumber,
            sequence: stop.sequence,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getRun(tenant, runId);
  }

  async recordStopCodCollection(
    tenant: AuthenticatedOrganization,
    runId: string,
    stopId: string,
    input: RecordStopCodInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const stop = await this.prismaService.raw.deliveryRunStop.findFirst({
      where: { id: stopId, runId, organizationId },
      include: { run: true, fulfillment: true },
    });
    if (!stop) {
      throw new NotFoundException("Delivery run stop was not found.");
    }
    if (
      stop.run.status === DeliveryRunStatus.CANCELLED ||
      stop.run.status === DeliveryRunStatus.COMPLETED
    ) {
      throw new BadRequestException(
        `Cannot collect COD on a ${stop.run.status} delivery run.`,
      );
    }

    if (input.method === "MPESA") {
      if (!input.phoneNumber) {
        throw new BadRequestException(
          "phoneNumber is required to collect COD via M-Pesa STK Push.",
        );
      }
      const stkResult =
        await this.mpesaPaymentService.initiateStkPushForFulfillment(
          tenant,
          stop.fulfillmentId,
          {
            phoneNumber: input.phoneNumber,
            amountCents: input.amountCents,
            accountReference: stop.run.runNumber.slice(0, 12),
            transactionDesc: `COD ${stop.fulfillment.fulfillmentNumber}`.slice(
              0,
              64,
            ),
          },
          ipAddress,
        );

      return {
        mode: "MPESA_STK_INITIATED" as const,
        stopId: stop.id,
        stkResult,
        run: await this.getRun(tenant, runId),
      };
    }

    const paymentResult =
      await this.fulfillmentsService.recordCashDepositPayment(
        tenant,
        stop.fulfillmentId,
        {
          method: "CASH",
          amountCents: input.amountCents,
          cashTenderedCents: input.cashTenderedCents,
          reference: input.reference ?? stop.run.runNumber,
          notes:
            input.notes ??
            `COD collected on run ${stop.run.runNumber} stop #${stop.sequence}`,
        },
        ipAddress,
      );

    await this.prismaService.raw.$transaction(async (tx) => {
      const nextStopCollected = stop.codCollectedCents + input.amountCents;
      await tx.deliveryRunStop.update({
        where: { id: stop.id },
        data: {
          codCollectedCents: nextStopCollected,
          codPaymentMethod: "CASH",
        },
      });

      const nextFulfillmentCod =
        stop.fulfillment.codCollectedCents + input.amountCents;
      const codStatus =
        stop.fulfillment.codExpectedCents <= 0
          ? CodStatus.COLLECTED
          : nextFulfillmentCod >= stop.fulfillment.codExpectedCents
            ? CodStatus.COLLECTED
            : CodStatus.PARTIAL;

      await tx.orderFulfillment.update({
        where: { id: stop.fulfillmentId },
        data: {
          codCollectedCents: nextFulfillmentCod,
          codStatus,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.deliveryRun.update({
        where: { id: stop.runId },
        data: {
          codCollectedTotalCents:
            stop.run.codCollectedTotalCents + input.amountCents,
          updatedByUserId: tenant.userId,
        },
      });
    });

    return {
      mode: "CASH_RECORDED" as const,
      stopId: stop.id,
      payment: paymentResult.payment,
      receipt: paymentResult.receipt,
      run: await this.getRun(tenant, runId),
    };
  }

  async reconcileRunCod(
    tenant: AuthenticatedOrganization,
    runId: string,
    input: ReconcileRunCodInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const run = await tx.deliveryRun.findFirst({
        where: { id: runId, organizationId },
        include: { stops: true },
      });
      if (!run) {
        throw new NotFoundException("Delivery run was not found.");
      }
      if (run.status === DeliveryRunStatus.CANCELLED) {
        throw new BadRequestException("Cannot reconcile a cancelled run.");
      }
      if (input.reconciledCents < 0) {
        throw new BadRequestException("reconciledCents cannot be negative.");
      }

      const now = new Date();
      const allStopsTerminal = run.stops.every(
        (s) =>
          s.status === DeliveryStopStatus.DELIVERED ||
          s.status === DeliveryStopStatus.FAILED ||
          s.status === DeliveryStopStatus.SKIPPED,
      );

      await tx.deliveryRun.update({
        where: { id: run.id },
        data: {
          codReconciledCents: input.reconciledCents,
          codReconciledAt: now,
          codReconciledByUserId: tenant.userId,
          codReconciliationNotes: input.notes?.trim() || null,
          ...(allStopsTerminal &&
          (run.status === DeliveryRunStatus.AWAITING_SETTLEMENT ||
            run.status === DeliveryRunStatus.IN_PROGRESS ||
            run.status === DeliveryRunStatus.DISPATCHED)
            ? { status: DeliveryRunStatus.COMPLETED, completedAt: now }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      const fulfillmentIds = run.stops
        .filter((s) => s.codCollectedCents > 0)
        .map((s) => s.fulfillmentId);

      if (fulfillmentIds.length > 0) {
        await tx.orderFulfillment.updateMany({
          where: {
            organizationId,
            id: { in: fulfillmentIds },
            codStatus: CodStatus.COLLECTED,
          },
          data: { codStatus: CodStatus.RECONCILED },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.run.cod_reconciled",
          resourceType: "DeliveryRun",
          resourceId: run.id,
          metadata: {
            runNumber: run.runNumber,
            codCollectedTotalCents: run.codCollectedTotalCents,
            reconciledCents: input.reconciledCents,
            varianceCents: input.reconciledCents - run.codCollectedTotalCents,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getRun(tenant, runId);
  }

  async cancelRun(
    tenant: AuthenticatedOrganization,
    runId: string,
    reason?: string | null,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    await this.prismaService.raw.$transaction(async (tx) => {
      const run = await tx.deliveryRun.findFirst({
        where: { id: runId, organizationId },
        include: { stops: true },
      });
      if (!run) {
        throw new NotFoundException("Delivery run was not found.");
      }
      if (
        run.status === DeliveryRunStatus.COMPLETED ||
        run.status === DeliveryRunStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Cannot cancel a ${run.status} delivery run.`,
        );
      }

      const now = new Date();
      for (const stop of run.stops) {
        if (
          stop.status === DeliveryStopStatus.PENDING ||
          stop.status === DeliveryStopStatus.EN_ROUTE ||
          stop.status === DeliveryStopStatus.ARRIVED
        ) {
          await tx.deliveryRunStop.update({
            where: { id: stop.id },
            data: {
              status: DeliveryStopStatus.SKIPPED,
              completedAt: now,
              notes: reason?.trim() || "Run cancelled",
            },
          });

          await tx.orderFulfillment.update({
            where: { id: stop.fulfillmentId },
            data: {
              deliveryStage: DeliveryStage.PENDING_DISPATCH,
              updatedByUserId: tenant.userId,
            },
          });
        }
      }

      await tx.deliveryRun.update({
        where: { id: run.id },
        data: {
          status: DeliveryRunStatus.CANCELLED,
          cancelledAt: now,
          cancelReason: reason?.trim() || null,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.run.cancelled",
          resourceType: "DeliveryRun",
          resourceId: run.id,
          metadata: {
            runNumber: run.runNumber,
            reason: reason?.trim() || null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return this.getRun(tenant, runId);
  }

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }
}
