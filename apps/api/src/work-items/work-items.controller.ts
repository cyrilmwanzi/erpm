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
import {
  WorkItemOutcome,
  WorkItemPriority,
  WorkItemSourceType,
  WorkItemStatus,
} from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { WorkItemsService } from "./work-items.service.js";

const checklistItemSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1).max(300),
  done: z.boolean(),
});

const sourceTypeEnum = z.enum([
  WorkItemSourceType.GENERAL,
  WorkItemSourceType.PRODUCTION_OPERATION,
  WorkItemSourceType.STAFF_JOB,
  WorkItemSourceType.QUALITY_CHECK,
  WorkItemSourceType.MAINTENANCE,
  WorkItemSourceType.DELIVERY,
]);

const statusEnum = z.enum([
  WorkItemStatus.BACKLOG,
  WorkItemStatus.TODO,
  WorkItemStatus.IN_PROGRESS,
  WorkItemStatus.BLOCKED,
  WorkItemStatus.IN_REVIEW,
  WorkItemStatus.DONE,
  WorkItemStatus.CANCELLED,
]);

const priorityEnum = z.enum([
  WorkItemPriority.LOW,
  WorkItemPriority.NORMAL,
  WorkItemPriority.HIGH,
  WorkItemPriority.URGENT,
]);

const outcomeEnum = z.enum([
  WorkItemOutcome.ON_TIME,
  WorkItemOutcome.LATE,
  WorkItemOutcome.REWORK,
  WorkItemOutcome.CANCELLED,
]);

const createWorkItemSchema = z.object({
  itemNumber: z.string().trim().min(1).max(64).optional(),
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(4000).nullable().optional(),
  sourceType: sourceTypeEnum.optional(),
  priority: priorityEnum.optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  teamId: z.string().trim().min(1).nullable().optional(),
  assignedStaffId: z.string().trim().min(1).nullable().optional(),
  staffShiftId: z.string().trim().min(1).nullable().optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  productionBatchId: z.string().trim().min(1).nullable().optional(),
  productionOperationId: z.string().trim().min(1).nullable().optional(),
  staffJobId: z.string().trim().min(1).nullable().optional(),
  fulfillmentId: z.string().trim().min(1).nullable().optional(),
  orderId: z.string().trim().min(1).nullable().optional(),
  parentWorkItemId: z.string().trim().min(1).nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  tags: z.array(z.string().trim().min(1)).max(30).optional(),
  checklist: z.array(checklistItemSchema).max(100).nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(100_000).optional(),
  scheduledStartAt: z.string().datetime().nullable().optional(),
  scheduledEndAt: z.string().datetime().nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  dependsOnWorkItemIds: z.array(z.string().trim().min(1)).max(50).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const updateWorkItemSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  priority: priorityEnum.optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  teamId: z.string().trim().min(1).nullable().optional(),
  staffShiftId: z.string().trim().min(1).nullable().optional(),
  workCenterId: z.string().trim().min(1).nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
  tags: z.array(z.string().trim().min(1)).max(30).optional(),
  checklist: z.array(checklistItemSchema).max(100).nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(100_000).optional(),
  scheduledStartAt: z.string().datetime().nullable().optional(),
  scheduledEndAt: z.string().datetime().nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const assignWorkItemSchema = z.object({
  assignedStaffId: z.string().trim().min(1).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  teamId: z.string().trim().min(1).nullable().optional(),
  staffShiftId: z.string().trim().min(1).nullable().optional(),
  strictSkillCheck: z.boolean().optional(),
});

const updateStatusSchema = z.object({
  status: statusEnum,
  blockedReason: z.string().trim().max(500).nullable().optional(),
  completionNotes: z.string().trim().max(2000).nullable().optional(),
  completionOutcome: outcomeEnum.nullable().optional(),
  syncLinkedEntity: z.boolean().optional(),
});

const submitReviewSchema = z.object({
  staffId: z.string().trim().min(1).optional(),
  completionNotes: z.string().trim().max(2000).nullable().optional(),
  waiveChecklist: z.boolean().optional(),
});

const reviewWorkItemSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().max(2000).nullable().optional(),
  targetStatus: z.enum(["IN_PROGRESS", "TODO"]).optional(),
  completionOutcome: outcomeEnum.nullable().optional(),
  syncLinkedEntity: z.boolean().optional(),
});

const syncOperationSchema = z.object({
  assignedStaffId: z.string().trim().min(1).nullable().optional(),
  staffShiftId: z.string().trim().min(1).nullable().optional(),
  priority: priorityEnum.optional(),
  dueAt: z.string().datetime().nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1)).max(30).optional(),
});

const syncStaffJobSchema = z.object({
  priority: priorityEnum.optional(),
  estimatedMinutes: z.number().int().min(0).max(100_000).optional(),
  staffShiftId: z.string().trim().min(1).nullable().optional(),
});

const addDependencySchema = z.object({
  dependsOnWorkItemId: z.string().trim().min(1),
});

const startTimerSchema = z.object({
  staffId: z.string().trim().min(1).optional(),
  startedAt: z.string().datetime().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const stopTimerSchema = z.object({
  endedAt: z.string().datetime().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  syncToProductionTimeLog: z.boolean().optional(),
  logType: z.enum(["SETUP", "RUN", "REWORK"]).optional(),
});

const logTimeSchema = z.object({
  staffId: z.string().trim().min(1).optional(),
  startedAt: z.string().datetime().optional(),
  endedAt: z.string().datetime().optional(),
  durationMinutes: z.number().int().min(1).max(100_000),
  notes: z.string().trim().max(500).nullable().optional(),
  syncToProductionTimeLog: z.boolean().optional(),
  logType: z.enum(["SETUP", "RUN", "REWORK"]).optional(),
});

const addCommentSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

const listWorkItemsQuerySchema = z.object({
  sourceType: sourceTypeEnum.optional(),
  status: statusEnum.optional(),
  priority: priorityEnum.optional(),
  assignedStaffId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
  teamId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  workCenterId: z.string().trim().min(1).optional(),
  productionBatchId: z.string().trim().min(1).optional(),
  productionOperationId: z.string().trim().min(1).optional(),
  staffJobId: z.string().trim().min(1).optional(),
  fulfillmentId: z.string().trim().min(1).optional(),
  staffShiftId: z.string().trim().min(1).optional(),
  slaBreached: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  dueBefore: z.string().datetime().optional(),
  dueAfter: z.string().datetime().optional(),
  search: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const myQueueQuerySchema = z.object({
  status: statusEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

@Controller("api/v1/work-items")
@RequireActiveOrganization()
export class WorkItemsController {
  constructor(
    @Inject(WorkItemsService)
    private readonly workItemsService: WorkItemsService,
  ) {}

  @Post()
  @RequiredOrgPermissions({ workItem: ["create"] })
  async createWorkItem(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createWorkItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.createWorkItem(tenant, parsed.data, req.ip);
  }

  @Post("sync-from-operation/:operationId")
  @RequiredOrgPermissions({ workItem: ["create"] })
  async syncFromProductionOperation(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("operationId") operationId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = syncOperationSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid production operation work-item sync payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.syncFromProductionOperation(
      tenant,
      operationId,
      parsed.data,
      req.ip,
    );
  }

  @Post("sync-from-staff-job/:staffJobId")
  @RequiredOrgPermissions({ workItem: ["create"] })
  async syncFromStaffJob(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("staffJobId") staffJobId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = syncStaffJobSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid staff job work-item sync payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.syncFromStaffJob(
      tenant,
      staffJobId,
      parsed.data,
      req.ip,
    );
  }

  @Get("my-queue")
  @RequiredOrgPermissions({ workItem: ["read"] })
  async getMyWorkQueue(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = myQueueQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work queue query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.getMyWorkQueue(tenant, parsed.data);
  }

  @Get()
  @RequiredOrgPermissions({ workItem: ["read"] })
  async listWorkItems(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listWorkItemsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work items query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.listWorkItems(tenant, parsed.data);
  }

  @Get(":workItemId")
  @RequiredOrgPermissions({ workItem: ["read"] })
  async getWorkItem(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
  ) {
    return this.workItemsService.getWorkItem(tenant, workItemId);
  }

  @Patch(":workItemId")
  @RequiredOrgPermissions({ workItem: ["update"] })
  async updateWorkItem(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateWorkItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.updateWorkItem(
      tenant,
      workItemId,
      parsed.data,
      req.ip,
    );
  }

  @Patch(":workItemId/assign")
  @RequiredOrgPermissions({ workItem: ["assign"] })
  async assignWorkItem(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = assignWorkItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item assignment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.assignWorkItem(
      tenant,
      workItemId,
      parsed.data,
      req.ip,
    );
  }

  @Patch(":workItemId/status")
  @RequiredOrgPermissions({ workItem: ["update"] })
  async updateWorkItemStatus(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item status payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.updateWorkItemStatus(
      tenant,
      workItemId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":workItemId/submit-review")
  @RequiredOrgPermissions({ workItem: ["submitReview"] })
  async submitForReview(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = submitReviewSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item review submission payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.submitForReview(
      tenant,
      workItemId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":workItemId/review")
  @RequiredOrgPermissions({ workItem: ["approve"] })
  async reviewWorkItem(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = reviewWorkItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item review decision payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.reviewWorkItem(
      tenant,
      workItemId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":workItemId/dependencies")
  @RequiredOrgPermissions({ workItem: ["update"] })
  async addDependency(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = addDependencySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item dependency payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.addDependency(
      tenant,
      workItemId,
      parsed.data.dependsOnWorkItemId,
      req.ip,
    );
  }

  @Delete(":workItemId/dependencies/:dependsOnWorkItemId")
  @RequiredOrgPermissions({ workItem: ["update"] })
  async removeDependency(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Param("dependsOnWorkItemId") dependsOnWorkItemId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.workItemsService.removeDependency(
      tenant,
      workItemId,
      dependsOnWorkItemId,
      req.ip,
    );
  }

  @Post(":workItemId/time-entries/start")
  @RequiredOrgPermissions({ workItem: ["logTime"] })
  async startTimer(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = startTimerSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid timer start payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.startTimer(
      tenant,
      workItemId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":workItemId/time-entries/:entryId/stop")
  @RequiredOrgPermissions({ workItem: ["logTime"] })
  async stopTimer(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Param("entryId") entryId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = stopTimerSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid timer stop payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.stopTimer(
      tenant,
      workItemId,
      entryId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":workItemId/time-entries")
  @RequiredOrgPermissions({ workItem: ["logTime"] })
  async logTime(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = logTimeSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item time log payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.logTime(
      tenant,
      workItemId,
      parsed.data,
      req.ip,
    );
  }

  @Post(":workItemId/comments")
  @RequiredOrgPermissions({ workItem: ["update"] })
  async addComment(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workItemId") workItemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = addCommentSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid work item comment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.workItemsService.addComment(
      tenant,
      workItemId,
      parsed.data,
      req.ip,
    );
  }
}
