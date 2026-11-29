import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  DeliveryRunStatus,
  DeliveryStage,
  LocationStatus,
  Prisma,
  StaffStatus,
  VehicleStatus,
  VehicleType,
  OrganizationContext,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";

export interface CreateVehicleInput {
  code?: string;
  name: string;
  vehicleType?: VehicleType;
  plateNumber?: string | null;
  maxWeightGrams?: number | null;
  maxParcels?: number | null;
  homeLocationId?: string | null;
  status?: VehicleStatus;
  notes?: string | null;
}

export interface UpdateVehicleInput {
  name?: string;
  vehicleType?: VehicleType;
  plateNumber?: string | null;
  maxWeightGrams?: number | null;
  maxParcels?: number | null;
  homeLocationId?: string | null;
  status?: VehicleStatus;
  notes?: string | null;
}

export interface ListVehiclesQuery {
  status?: VehicleStatus;
  vehicleType?: VehicleType;
  homeLocationId?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface ListRidersQuery {
  locationId?: string;
  search?: string;
  limit: number;
}

function generateVehicleCode(): string {
  return `VEH-${Date.now().toString(36).toUpperCase().slice(-5)}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;
}

@Injectable()
export class DeliveryFleetService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  async createVehicle(
    tenant: AuthenticatedOrganization,
    input: CreateVehicleInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const code = (input.code?.trim() || generateVehicleCode()).toUpperCase();

    const duplicate = await this.prismaService.raw.deliveryVehicle.findFirst({
      where: { organizationId, code },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(`Vehicle code "${code}" already exists.`);
    }

    if (input.homeLocationId) {
      const loc = await this.prismaService.raw.location.findFirst({
        where: { id: input.homeLocationId, organizationId },
        select: { id: true, status: true },
      });
      if (!loc || loc.status !== LocationStatus.ACTIVE) {
        throw new BadRequestException(
          "Home location must exist and be ACTIVE.",
        );
      }
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const created = await tx.deliveryVehicle.create({
        data: {
          organizationId,
          code,
          name: input.name.trim(),
          vehicleType: input.vehicleType ?? VehicleType.VAN,
          plateNumber: input.plateNumber?.trim() || null,
          maxWeightGrams: input.maxWeightGrams ?? null,
          maxParcels: input.maxParcels ?? null,
          homeLocationId: input.homeLocationId ?? null,
          status: input.status ?? VehicleStatus.ACTIVE,
          notes: input.notes?.trim() || null,
          createdByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
        include: {
          homeLocation: { select: { id: true, code: true, name: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.vehicle.created",
          resourceType: "DeliveryVehicle",
          resourceId: created.id,
          metadata: {
            code: created.code,
            name: created.name,
            vehicleType: created.vehicleType,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return created;
    });
  }

  async listVehicles(
    tenant: AuthenticatedOrganization,
    query: ListVehiclesQuery,
  ) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const rows = await this.prismaService.scoped.deliveryVehicle.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.vehicleType ? { vehicleType: query.vehicleType } : {}),
        ...(query.homeLocationId
          ? { homeLocationId: query.homeLocationId }
          : {}),
        ...(search
          ? {
              OR: [
                { code: { contains: search, mode: "insensitive" } },
                { name: { contains: search, mode: "insensitive" } },
                { plateNumber: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        homeLocation: { select: { id: true, code: true, name: true } },
        _count: {
          select: {
            deliveryRuns: {
              where: {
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
          },
        },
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

  async getVehicle(tenant: AuthenticatedOrganization, vehicleId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const vehicle = await this.prismaService.scoped.deliveryVehicle.findUnique({
      where: { id: vehicleId },
      include: {
        homeLocation: { select: { id: true, code: true, name: true } },
        deliveryRuns: {
          orderBy: { createdAt: "desc" },
          take: 15,
          include: {
            driverStaff: {
              select: { id: true, displayName: true, phone: true },
            },
            _count: { select: { stops: true } },
          },
        },
      },
    });
    if (!vehicle) {
      throw new NotFoundException("Delivery vehicle was not found.");
    }
    return vehicle;
  }

  async updateVehicle(
    tenant: AuthenticatedOrganization,
    vehicleId: string,
    input: UpdateVehicleInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.homeLocationId) {
      const loc = await this.prismaService.raw.location.findFirst({
        where: { id: input.homeLocationId, organizationId },
        select: { id: true, status: true },
      });
      if (!loc || loc.status !== LocationStatus.ACTIVE) {
        throw new BadRequestException(
          "Home location must exist and be ACTIVE.",
        );
      }
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.deliveryVehicle.findFirst({
        where: { id: vehicleId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Delivery vehicle was not found.");
      }

      const updated = await tx.deliveryVehicle.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.vehicleType !== undefined
            ? { vehicleType: input.vehicleType }
            : {}),
          ...(input.plateNumber !== undefined
            ? { plateNumber: input.plateNumber?.trim() || null }
            : {}),
          ...(input.maxWeightGrams !== undefined
            ? { maxWeightGrams: input.maxWeightGrams }
            : {}),
          ...(input.maxParcels !== undefined
            ? { maxParcels: input.maxParcels }
            : {}),
          ...(input.homeLocationId !== undefined
            ? { homeLocationId: input.homeLocationId }
            : {}),
          ...(input.status !== undefined
            ? {
                status: input.status,
                archivedAt:
                  input.status === VehicleStatus.INACTIVE ? new Date() : null,
              }
            : {}),
          ...(input.notes !== undefined
            ? { notes: input.notes?.trim() || null }
            : {}),
          updatedByUserId: tenant.userId,
        },
        include: {
          homeLocation: { select: { id: true, code: true, name: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.vehicle.updated",
          resourceType: "DeliveryVehicle",
          resourceId: existing.id,
          metadata: { code: updated.code } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async archiveVehicle(
    tenant: AuthenticatedOrganization,
    vehicleId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.deliveryVehicle.findFirst({
        where: { id: vehicleId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Delivery vehicle was not found.");
      }

      const activeRun = await tx.deliveryRun.findFirst({
        where: {
          organizationId,
          vehicleId: existing.id,
          status: {
            in: [
              DeliveryRunStatus.DISPATCHED,
              DeliveryRunStatus.IN_PROGRESS,
              DeliveryRunStatus.AWAITING_SETTLEMENT,
            ],
          },
        },
        select: { id: true, runNumber: true },
      });
      if (activeRun) {
        throw new ConflictException(
          `Cannot archive vehicle while assigned to active delivery run "${activeRun.runNumber}".`,
        );
      }

      const archived = await tx.deliveryVehicle.update({
        where: { id: existing.id },
        data: {
          status: VehicleStatus.INACTIVE,
          archivedAt: new Date(),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "delivery.vehicle.archived",
          resourceType: "DeliveryVehicle",
          resourceId: existing.id,
          metadata: { code: existing.code } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return archived;
    });
  }

  async listRiders(tenant: AuthenticatedOrganization, query: ListRidersQuery) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const staffList = await this.prismaService.scoped.staffProfile.findMany({
      where: {
        status: { in: [StaffStatus.ACTIVE, StaffStatus.ON_LEAVE] },
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(search
          ? {
              OR: [
                { displayName: { contains: search, mode: "insensitive" } },
                { workEmail: { contains: search, mode: "insensitive" } },
                { employeeCode: { contains: search, mode: "insensitive" } },
                { phone: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true } },
        _count: {
          select: {
            deliveryRuns: {
              where: {
                status: {
                  in: [
                    DeliveryRunStatus.PLANNED,
                    DeliveryRunStatus.LOADING,
                    DeliveryRunStatus.DISPATCHED,
                    DeliveryRunStatus.IN_PROGRESS,
                    DeliveryRunStatus.AWAITING_SETTLEMENT,
                  ],
                },
              },
            },
            courierFulfillments: {
              where: {
                deliveryStage: {
                  in: [
                    DeliveryStage.ASSIGNED,
                    DeliveryStage.PICKED_UP,
                    DeliveryStage.IN_TRANSIT,
                    DeliveryStage.OUT_FOR_DELIVERY,
                  ],
                },
              },
            },
          },
        },
      },
      take,
      orderBy: [{ displayName: "asc" }],
    });

    return {
      organizationId: tenant.organizationId,
      items: staffList.map((s) => ({
        id: s.id,
        employeeCode: s.employeeCode,
        displayName: s.displayName,
        workEmail: s.workEmail,
        phone: s.phone,
        jobTitle: s.jobTitle,
        status: s.status,
        location: s.location,
        activeRunCount: s._count.deliveryRuns,
        activeDeliveryCount: s._count.courierFulfillments,
        isAvailable:
          s.status === StaffStatus.ACTIVE && s._count.deliveryRuns === 0,
      })),
    };
  }

  async getRiderSummary(tenant: AuthenticatedOrganization, staffId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const staff = await this.prismaService.scoped.staffProfile.findUnique({
      where: { id: staffId },
      include: {
        location: { select: { id: true, code: true, name: true } },
        deliveryRuns: {
          orderBy: { createdAt: "desc" },
          take: 15,
          include: {
            vehicle: {
              select: { id: true, code: true, name: true, plateNumber: true },
            },
            _count: { select: { stops: true } },
          },
        },
      },
    });
    if (!staff) {
      throw new NotFoundException("Rider staff profile was not found.");
    }

    const activeDeliveries =
      await this.prismaService.scoped.orderFulfillment.findMany({
        where: {
          courierStaffId: staff.id,
          deliveryStage: {
            in: [
              DeliveryStage.ASSIGNED,
              DeliveryStage.PICKED_UP,
              DeliveryStage.IN_TRANSIT,
              DeliveryStage.OUT_FOR_DELIVERY,
            ],
          },
        },
        select: {
          id: true,
          fulfillmentNumber: true,
          deliveryStage: true,
          codExpectedCents: true,
          codCollectedCents: true,
          deliveryWindowStart: true,
          deliveryWindowEnd: true,
          order: { select: { id: true, orderNumber: true } },
        },
        take: 25,
      });

    return {
      rider: {
        id: staff.id,
        employeeCode: staff.employeeCode,
        displayName: staff.displayName,
        workEmail: staff.workEmail,
        phone: staff.phone,
        jobTitle: staff.jobTitle,
        status: staff.status,
        location: staff.location,
      },
      recentRuns: staff.deliveryRuns,
      activeDeliveries,
    };
  }

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }
}
