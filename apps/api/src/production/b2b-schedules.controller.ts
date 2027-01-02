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
} from "@nestjs/common";
import { B2BScheduleRunStatus, B2BScheduleStatus, ProductionPriority } from "@scace/db";
import { z } from "zod";
import { CurrentOrganization, RequireActiveOrganization } from "../auth/auth.decorators.js";
import type { AuthenticatedOrganization } from "../auth/auth.types.js";
import { RequiredBillingFeature } from "../billing/billing.decorators.js";
import { RequiredOrgPermissions } from "../auth/permissions.decorators.js";
import { B2BSchedulesService } from "./b2b-schedules.service.js";

const lineSchema = z.object({
  itemId: z.string().trim().min(1),
  bomId: z.string().trim().min(1).nullable().optional(),
  unitId: z.string().trim().min(1).nullable().optional(),
  quantityDecimal: z.union([z.number().positive(), z.string().trim().min(1).max(32)]),
  unitPriceCentsOverride: z.number().int().min(0).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

const priorityEnum = z.enum([
  ProductionPriority.LOW,
  ProductionPriority.NORMAL,
  ProductionPriority.HIGH,
  ProductionPriority.URGENT,
]);

const statusEnum = z.enum([
  B2BScheduleStatus.ACTIVE,
  B2BScheduleStatus.PAUSED,
  B2BScheduleStatus.ENDED,
]);

const runStatusEnum = z.enum([
  B2BScheduleRunStatus.GENERATED,
  B2BScheduleRunStatus.BLOCKED_SHORTAGE,
  B2BScheduleRunStatus.SKIPPED,
  B2BScheduleRunStatus.COMPLETED,
  B2BScheduleRunStatus.FAILED,
]);

const createScheduleSchema = z.object({
  code: z.string().trim().min(1).max(48).optional(),
  name: z.string().trim().min(1).max(160),
  customerId: z.string().trim().min(1),
  locationId: z.string().trim().min(1),
  workflowProfileId: z.string().trim().min(1).nullable().optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  intervalWeeks: z.number().int().min(1).max(12).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  cutoffTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  targetReadyTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  leadHours: z.number().int().min(0).max(168).optional(),
  autoCreateBatches: z.boolean().optional(),
  autoRetryOnRestock: z.boolean().optional(),
  priority: priorityEnum.optional(),
  startsOn: z.string().trim().min(1).nullable().optional(),
  endsOn: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  lines: z.array(lineSchema).min(1).max(100),
});

const updateScheduleSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  locationId: z.string().trim().min(1).optional(),
  workflowProfileId: z.string().trim().min(1).nullable().optional(),
  status: statusEnum.optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  intervalWeeks: z.number().int().min(1).max(12).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  cutoffTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  targetReadyTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  leadHours: z.number().int().min(0).max(168).optional(),
  autoCreateBatches: z.boolean().optional(),
  autoRetryOnRestock: z.boolean().optional(),
  priority: priorityEnum.optional(),
  endsOn: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  lines: z.array(lineSchema).min(1).max(100).optional(),
});

const setStatusSchema = z.object({ status: statusEnum });
const runNowSchema = z.object({
  scheduledForDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

@Controller("api/v1/production/b2b-schedules")
@RequireActiveOrganization()
@RequiredBillingFeature("production")
export class B2BSchedulesController {
  constructor(
    @Inject(B2BSchedulesService)
    private readonly schedulesService: B2BSchedulesService,
  ) {}

  @Get()
  @RequiredOrgPermissions({ production: ["view"] })
  async listSchedules(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query("status") status?: string,
    @Query("customerId") customerId?: string,
    @Query("locationId") locationId?: string,
  ) {
    const parsedStatus = status ? statusEnum.safeParse(status) : null;
    if (parsedStatus && !parsedStatus.success) {
      throw new BadRequestException("Invalid schedule status filter.");
    }
    return this.schedulesService.listSchedules(tenant, {
      status: parsedStatus?.success ? parsedStatus.data : undefined,
      customerId: customerId?.trim() || undefined,
      locationId: locationId?.trim() || undefined,
    });
  }

  @Get("runs")
  @RequiredOrgPermissions({ production: ["view"] })
  async listRuns(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query("scheduleId") scheduleId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedStatus = status ? runStatusEnum.safeParse(status) : null;
    if (parsedStatus && !parsedStatus.success) {
      throw new BadRequestException("Invalid schedule run status filter.");
    }
    return this.schedulesService.listRuns(tenant, {
      scheduleId: scheduleId?.trim() || undefined,
      status: parsedStatus?.success ? parsedStatus.data : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(":id")
  @RequiredOrgPermissions({ production: ["view"] })
  async getSchedule(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("id") id: string,
  ) {
    return this.schedulesService.getSchedule(tenant, id);
  }

  @Post()
  @RequiredOrgPermissions({ production: ["create"] })
  async createSchedule(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = createScheduleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? "Invalid B2B schedule payload.",
      );
    }
    return this.schedulesService.createSchedule(tenant, parsed.data);
  }

  @Patch(":id")
  @RequiredOrgPermissions({ production: ["update"] })
  async updateSchedule(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const parsed = updateScheduleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? "Invalid B2B schedule update payload.",
      );
    }
    return this.schedulesService.updateSchedule(tenant, id, parsed.data);
  }

  @Post(":id/status")
  @RequiredOrgPermissions({ production: ["update"] })
  async setStatus(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const parsed = setStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? "Invalid schedule status.",
      );
    }
    return this.schedulesService.setScheduleStatus(tenant, id, parsed.data.status);
  }

  @Post("generate-due")
  @RequiredOrgPermissions({ production: ["create"] })
  async generateDue(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = runNowSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? "Invalid generate-due payload.",
      );
    }
    return this.schedulesService.generateDueRuns(tenant, {
      targetDate: parsed.data.scheduledForDate,
    });
  }

  @Post(":id/run-now")
  @RequiredOrgPermissions({ production: ["create"] })
  async runNow(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const parsed = runNowSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? "Invalid run-now payload.",
      );
    }
    const dateStr =
      parsed.data.scheduledForDate ?? new Date().toISOString().slice(0, 10);
    return this.schedulesService.runSingleScheduleForDate(tenant, id, dateStr, {
      allowExistingRetry: true,
    });
  }

  @Post("runs/:runId/retry")
  @RequiredOrgPermissions({ production: ["create"] })
  async retryRun(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("runId") runId: string,
  ) {
    return this.schedulesService.retryRun(tenant, runId);
  }
}
