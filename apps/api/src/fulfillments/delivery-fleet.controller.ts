import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { VehicleStatus, VehicleType } from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { DeliveryFleetService } from "./delivery-fleet.service.js";

const vehicleTypeEnum = z.enum([
  VehicleType.MOTORCYCLE,
  VehicleType.VAN,
  VehicleType.TRUCK,
  VehicleType.CAR,
  VehicleType.BICYCLE,
  VehicleType.OTHER,
]);

const vehicleStatusEnum = z.enum([
  VehicleStatus.ACTIVE,
  VehicleStatus.MAINTENANCE,
  VehicleStatus.INACTIVE,
]);

const createVehicleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/)
    .optional(),
  name: z.string().trim().min(1).max(120),
  vehicleType: vehicleTypeEnum.optional(),
  plateNumber: z.string().trim().max(32).nullable().optional(),
  maxWeightGrams: z.number().int().min(1).max(100_000_000).nullable().optional(),
  maxParcels: z.number().int().min(1).max(10_000).nullable().optional(),
  homeLocationId: z.string().trim().min(1).nullable().optional(),
  status: vehicleStatusEnum.optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const updateVehicleSchema = createVehicleSchema.omit({ code: true }).partial();

const listVehiclesQuerySchema = z.object({
  status: vehicleStatusEnum.optional(),
  vehicleType: vehicleTypeEnum.optional(),
  homeLocationId: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listRidersQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

@Controller("api/v1/delivery-fleet")
@RequireActiveOrganization()
export class DeliveryFleetController {
  constructor(
    @Inject(DeliveryFleetService)
    private readonly fleetService: DeliveryFleetService,
  ) {}

  @Post("vehicles")
  @RequiredOrgPermissions({ deliveryFleet: ["create"] })
  async createVehicle(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createVehicleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid delivery vehicle payload.",
        issues: parsed.error.issues,
      });
    }
    return this.fleetService.createVehicle(tenant, parsed.data, req.ip);
  }

  @Get("vehicles")
  @RequiredOrgPermissions({ deliveryFleet: ["read"] })
  async listVehicles(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listVehiclesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid vehicle query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.fleetService.listVehicles(tenant, parsed.data);
  }

  @Get("vehicles/:vehicleId")
  @RequiredOrgPermissions({ deliveryFleet: ["read"] })
  async getVehicle(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("vehicleId") vehicleId: string,
  ) {
    return this.fleetService.getVehicle(tenant, vehicleId);
  }

  @Patch("vehicles/:vehicleId")
  @RequiredOrgPermissions({ deliveryFleet: ["update"] })
  async updateVehicle(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("vehicleId") vehicleId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateVehicleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid vehicle update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.fleetService.updateVehicle(
      tenant,
      vehicleId,
      parsed.data,
      req.ip,
    );
  }

  @Post("vehicles/:vehicleId/archive")
  @RequiredOrgPermissions({ deliveryFleet: ["archive"] })
  async archiveVehicle(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("vehicleId") vehicleId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.fleetService.archiveVehicle(tenant, vehicleId, req.ip);
  }

  @Get("riders")
  @RequiredOrgPermissions({ deliveryFleet: ["read"] })
  async listRiders(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listRidersQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid riders query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.fleetService.listRiders(tenant, parsed.data);
  }

  @Get("riders/:staffId")
  @RequiredOrgPermissions({ deliveryFleet: ["read"] })
  async getRiderSummary(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("staffId") staffId: string,
  ) {
    return this.fleetService.getRiderSummary(tenant, staffId);
  }
}
