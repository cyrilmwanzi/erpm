import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { DeliveryRunStatus } from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { DeliveryRunsService } from "./delivery-runs.service.js";

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), {
    message: "Must be a valid ISO date or datetime string.",
  });

const runStatusEnum = z.enum([
  DeliveryRunStatus.PLANNED,
  DeliveryRunStatus.LOADING,
  DeliveryRunStatus.DISPATCHED,
  DeliveryRunStatus.IN_PROGRESS,
  DeliveryRunStatus.AWAITING_SETTLEMENT,
  DeliveryRunStatus.COMPLETED,
  DeliveryRunStatus.CANCELLED,
]);

const createRunSchema = z.object({
  locationId: z.string().trim().min(1),
  driverStaffId: z.string().trim().min(1).nullable().optional(),
  driverName: z.string().trim().max(160).nullable().optional(),
  driverPhone: z.string().trim().max(64).nullable().optional(),
  vehicleId: z.string().trim().min(1).nullable().optional(),
  plannedDepartureAt: dateStringSchema.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  fulfillmentIds: z.array(z.string().trim().min(1)).max(200).optional(),
});

const updateRunSchema = z.object({
  driverStaffId: z.string().trim().min(1).nullable().optional(),
  driverName: z.string().trim().max(160).nullable().optional(),
  driverPhone: z.string().trim().max(64).nullable().optional(),
  vehicleId: z.string().trim().min(1).nullable().optional(),
  plannedDepartureAt: dateStringSchema.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: runStatusEnum.optional(),
});

const addStopsSchema = z.object({
  stops: z
    .array(
      z.object({
        fulfillmentId: z.string().trim().min(1),
        etaAt: dateStringSchema.nullable().optional(),
        notes: z.string().trim().max(1000).nullable().optional(),
      }),
    )
    .min(1)
    .max(200),
});

const reorderStopsSchema = z.object({
  orderedStopIds: z.array(z.string().trim().min(1)).min(1).max(200),
});

const dispatchRunSchema = z.object({
  issueOtp: z.boolean().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const arriveStopSchema = z.object({
  notes: z.string().trim().max(1000).nullable().optional(),
});

const recordCodSchema = z.object({
  method: z.enum(["CASH", "MPESA"]),
  amountCents: z.number().int().min(1).max(1_000_000_000),
  cashTenderedCents: z.number().int().min(1).max(1_000_000_000).optional(),
  phoneNumber: z.string().trim().min(9).max(20).optional(),
  reference: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const reconcileCodSchema = z.object({
  reconciledCents: z.number().int().min(0).max(1_000_000_000),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const cancelRunSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

const listRunsQuerySchema = z.object({
  status: runStatusEnum.optional(),
  locationId: z.string().trim().min(1).optional(),
  driverStaffId: z.string().trim().min(1).optional(),
  vehicleId: z.string().trim().min(1).optional(),
  dateFrom: dateStringSchema.optional(),
  dateTo: dateStringSchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

@Controller("api/v1/delivery-runs")
@RequireActiveOrganization()
export class DeliveryRunsController {
  constructor(
    @Inject(DeliveryRunsService)
    private readonly runsService: DeliveryRunsService,
  ) {}

  @Post()
  @RequiredOrgPermissions({ deliveryRun: ["create"] })
  async createRun(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createRunSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid delivery run payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.createRun(tenant, parsed.data, req.ip);
  }

  @Get()
  @RequiredOrgPermissions({ deliveryRun: ["read"] })
  async listRuns(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listRunsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid delivery runs query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.listRuns(tenant, parsed.data);
  }

  @Get(":runId")
  @RequiredOrgPermissions({ deliveryRun: ["read"] })
  async getRun(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
  ) {
    return this.runsService.getRun(tenant, runId);
  }

  @Patch(":runId")
  @RequiredOrgPermissions({ deliveryRun: ["assign"] })
  async updateRun(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateRunSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid delivery run update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.updateRun(tenant, runId, parsed.data, req.ip);
  }

  @Post(":runId/stops")
  @RequiredOrgPermissions({ deliveryRun: ["assign"] })
  async addStops(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = addStopsSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid add-stops payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.addStops(tenant, runId, parsed.data, req.ip);
  }

  @Patch(":runId/stops/reorder")
  @RequiredOrgPermissions({ deliveryRun: ["assign"] })
  async reorderStops(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = reorderStopsSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid reorder-stops payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.reorderStops(tenant, runId, parsed.data, req.ip);
  }

  @Delete(":runId/stops/:stopId")
  @RequiredOrgPermissions({ deliveryRun: ["assign"] })
  async removeStop(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Param("stopId") stopId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.runsService.removeStop(tenant, runId, stopId, req.ip);
  }

  @Post(":runId/dispatch")
  @RequiredOrgPermissions({ deliveryRun: ["dispatch"] })
  async dispatchRun(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = dispatchRunSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid dispatch run payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.dispatchRun(tenant, runId, parsed.data, req.ip);
  }

  @Post(":runId/stops/:stopId/arrive")
  @RequiredOrgPermissions({ fulfillment: ["update"] })
  async arriveAtStop(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Param("stopId") stopId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = arriveStopSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stop arrival payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.arriveAtStop(
      tenant,
      runId,
      stopId,
      parsed.data.notes,
      req.ip,
    );
  }

  @Post(":runId/stops/:stopId/cod")
  @RequiredOrgPermissions({ payment: ["record"] })
  async recordStopCodCollection(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Param("stopId") stopId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = recordCodSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid COD collection payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.recordStopCodCollection(
      tenant,
      runId,
      stopId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":runId/reconcile-cod")
  @RequiredOrgPermissions({ deliveryRun: ["reconcile"] })
  async reconcileRunCod(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = reconcileCodSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid COD reconciliation payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.reconcileRunCod(tenant, runId, parsed.data, req.ip);
  }

  @Post(":runId/cancel")
  @RequiredOrgPermissions({ deliveryRun: ["cancel"] })
  async cancelRun(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = cancelRunSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid run cancellation payload.",
        issues: parsed.error.issues,
      });
    }
    return this.runsService.cancelRun(
      tenant,
      runId,
      parsed.data.reason,
      req.ip,
    );
  }
}
