import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ProductionTaskSourceType } from "@scace/db";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredBillingFeature,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { ProductionTasksService } from "./production-tasks.service.js";

const subtaskTemplateSchema = z.object({
  id: z.string().trim().min(1).optional(),
  sequence: z.number().int().min(1).max(1000).optional(),
  title: z.string().trim().min(1).max(200),
  instructions: z.string().trim().max(2000).nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(10_000).optional(),
  isRequired: z.boolean().optional(),
  defaultRoleHint: z.string().trim().max(80).nullable().optional(),
  isActive: z.boolean().optional(),
});

const taskTemplateSchema = subtaskTemplateSchema.extend({
  subtasks: z.array(subtaskTemplateSchema).max(50).optional(),
});

const replaceTaskTemplatesSchema = z.object({
  templates: z.array(taskTemplateSchema).max(100),
});

const previewTemplatesSchema = z.object({
  bomId: z.string().trim().min(1).nullable().optional(),
  routingId: z.string().trim().min(1).nullable().optional(),
});

export const batchTaskAssignmentSchema = z.object({
  sourceTemplateId: z.string().trim().min(1).nullable().optional(),
  parentTaskRef: z.string().trim().min(1).nullable().optional(),
  sourceType: z
    .enum([
      ProductionTaskSourceType.RECIPE,
      ProductionTaskSourceType.ROUTING_OPERATION,
      ProductionTaskSourceType.AD_HOC,
    ])
    .optional(),
  routingOperationId: z.string().trim().min(1).nullable().optional(),
  productionOperationId: z.string().trim().min(1).nullable().optional(),
  sequence: z.number().int().min(1).max(1000).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  instructions: z.string().trim().max(2000).nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(10_000).optional(),
  isRequired: z.boolean().optional(),
  assignedStaffId: z.string().trim().min(1).nullable().optional(),
  dueAt: z.iso.datetime().nullable().optional(),
  applyToSubtasks: z.boolean().optional(),
});

const createBatchTaskSchema = z.object({
  parentTaskId: z.string().trim().min(1).nullable().optional(),
  productionOperationId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(1).max(200),
  instructions: z.string().trim().max(2000).nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(10_000).optional(),
  isRequired: z.boolean().optional(),
  assignedStaffId: z.string().trim().min(1).nullable().optional(),
  dueAt: z.iso.datetime().nullable().optional(),
  sequence: z.number().int().min(1).max(1000).optional(),
});

const updateBatchTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  instructions: z.string().trim().max(2000).nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(10_000).optional(),
  isRequired: z.boolean().optional(),
  assignedStaffId: z.string().trim().min(1).nullable().optional(),
  dueAt: z.iso.datetime().nullable().optional(),
  applyToSubtasks: z.boolean().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

const bulkAssignSchema = z.object({
  taskIds: z.array(z.string().trim().min(1)).min(1).max(200),
  assignedStaffId: z.string().trim().min(1).nullable(),
  applyToSubtasks: z.boolean().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

const noteSchema = z.object({
  note: z.string().trim().max(1000).nullable().optional(),
  completionNotes: z.string().trim().max(1000).nullable().optional(),
});

const waiveSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

@Controller("api/v1/production")
@RequireActiveOrganization()
@RequiredBillingFeature("production")
export class ProductionTasksController {
  constructor(
    @Inject(ProductionTasksService)
    private readonly tasksService: ProductionTasksService,
  ) {}

  @Get("boms/:bomId/task-templates")
  @RequiredOrgPermissions({ production: ["read"] })
  async listBomTemplates(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("bomId") bomId: string,
  ) {
    return this.tasksService.listBomTaskTemplates(tenant, bomId);
  }

  @Put("boms/:bomId/task-templates")
  @RequiredOrgPermissions({ production: ["update"] })
  async replaceBomTemplates(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("bomId") bomId: string,
    @Body() body: unknown,
  ) {
    const parsed = replaceTaskTemplatesSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid recipe task template payload.",
        issues: parsed.error.issues,
      });
    }
    return this.tasksService.replaceBomTaskTemplates(
      tenant,
      bomId,
      parsed.data.templates,
    );
  }

  @Get("routings/:routingId/operations/:operationId/task-templates")
  @RequiredOrgPermissions({ production: ["read"] })
  async listRoutingOpTemplates(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("routingId") routingId: string,
    @Param("operationId") operationId: string,
  ) {
    return this.tasksService.listRoutingOperationTaskTemplates(
      tenant,
      routingId,
      operationId,
    );
  }

  @Put("routings/:routingId/operations/:operationId/task-templates")
  @RequiredOrgPermissions({ production: ["update"] })
  async replaceRoutingOpTemplates(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("routingId") routingId: string,
    @Param("operationId") operationId: string,
    @Body() body: unknown,
  ) {
    const parsed = replaceTaskTemplatesSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid routing operation task template payload.",
        issues: parsed.error.issues,
      });
    }
    return this.tasksService.replaceRoutingOperationTaskTemplates(
      tenant,
      routingId,
      operationId,
      parsed.data.templates,
    );
  }

  @Post("task-templates/preview")
  @RequiredOrgPermissions({ production: ["read"] })
  async previewTemplates(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = previewTemplatesSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException("Invalid template preview payload.");
    }
    return this.tasksService.previewTaskTemplates(tenant, parsed.data);
  }

  @Get("batches/:batchId/tasks")
  @RequiredOrgPermissions({ production: ["read"] })
  async getBatchTasks(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
  ) {
    return this.tasksService.getBatchTasks(tenant, batchId);
  }

  @Post("batches/:batchId/tasks")
  @RequiredOrgPermissions({ production: ["update"] })
  async createBatchTask(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
    @Body() body: unknown,
  ) {
    const parsed = createBatchTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid batch task payload.",
        issues: parsed.error.issues,
      });
    }
    return this.tasksService.createBatchTask(tenant, batchId, parsed.data);
  }

  @Post("batches/:batchId/tasks/bulk-assign")
  @RequiredOrgPermissions({ production: ["update"] })
  async bulkAssignTasks(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
    @Body() body: unknown,
  ) {
    const parsed = bulkAssignSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid bulk assignment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.tasksService.bulkAssignBatchTasks(tenant, batchId, parsed.data);
  }

  @Patch("batches/:batchId/tasks/:taskId")
  @RequiredOrgPermissions({ production: ["update"] })
  async updateBatchTask(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
    @Param("taskId") taskId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateBatchTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid batch task update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.tasksService.updateBatchTask(
      tenant,
      batchId,
      taskId,
      parsed.data,
    );
  }

  @Post("batches/:batchId/tasks/:taskId/start")
  @RequiredOrgPermissions({ production: ["update"] })
  async startBatchTask(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
    @Param("taskId") taskId: string,
    @Body() body: unknown,
  ) {
    const parsed = noteSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException("Invalid task start payload.");
    }
    return this.tasksService.startBatchTask(
      tenant,
      batchId,
      taskId,
      parsed.data.note,
    );
  }

  @Post("batches/:batchId/tasks/:taskId/complete")
  @RequiredOrgPermissions({ production: ["update"] })
  async completeBatchTask(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
    @Param("taskId") taskId: string,
    @Body() body: unknown,
  ) {
    const parsed = noteSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException("Invalid task completion payload.");
    }
    return this.tasksService.completeBatchTask(
      tenant,
      batchId,
      taskId,
      parsed.data.completionNotes ?? parsed.data.note,
    );
  }

  @Post("batches/:batchId/tasks/:taskId/reopen")
  @RequiredOrgPermissions({ production: ["update"] })
  async reopenBatchTask(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
    @Param("taskId") taskId: string,
    @Body() body: unknown,
  ) {
    const parsed = noteSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException("Invalid task reopen payload.");
    }
    return this.tasksService.reopenBatchTask(
      tenant,
      batchId,
      taskId,
      parsed.data.note,
    );
  }

  @Post("batches/:batchId/tasks/:taskId/waive")
  @RequiredOrgPermissions({ production: ["update"] })
  async waiveBatchTask(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
    @Param("taskId") taskId: string,
    @Body() body: unknown,
  ) {
    const parsed = waiveSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "A waiver reason (at least 3 characters) is required.",
        issues: parsed.error.issues,
      });
    }
    return this.tasksService.waiveBatchTask(
      tenant,
      batchId,
      taskId,
      parsed.data.reason,
    );
  }

  @Get("batches/:batchId/task-events")
  @RequiredOrgPermissions({ production: ["read"] })
  async listBatchTaskEvents(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("batchId") batchId: string,
    @Query("taskId") taskId?: string,
  ) {
    return this.tasksService.listBatchTaskEvents(
      tenant,
      batchId,
      taskId?.trim() || undefined,
    );
  }
}
