import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { WorkflowExecutionStatus } from "@scace/db";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { TemporalService } from "./temporal.service.js";
import {
  WORKFLOW_AUTOMATION_TYPES,
  type WorkflowAutomationTypeValue,
} from "./temporal.types.js";

const workflowTypeSchema = z.enum(WORKFLOW_AUTOMATION_TYPES);

const upsertPolicySchema = z.object({
  isEnabled: z.boolean().optional(),
  scheduleEnabled: z.boolean().optional(),
  cronExpression: z.string().trim().min(1).max(120).nullable().optional(),
  intervalMinutes: z.number().int().min(1).max(43200).nullable().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  config: z.record(z.string(), z.unknown()).nullable().optional(),
});

const listRunsQuerySchema = z.object({
  workflowType: workflowTypeSchema.optional(),
  status: z.nativeEnum(WorkflowExecutionStatus).optional(),
  entityType: z.string().trim().min(1).max(80).optional(),
  entityId: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const startWorkflowSchema = z.object({
  workflowType: workflowTypeSchema,
  entityType: z.string().trim().min(1).max(80).optional(),
  entityId: z.string().trim().min(1).max(120).optional(),
  workflowId: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-zA-Z0-9._:-]+$/)
    .optional(),
  allowDuplicate: z.boolean().optional(),
  input: z.record(z.string(), z.unknown()).default({}),
});

const signalWorkflowSchema = z.object({
  signalName: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-zA-Z0-9_.-]+$/),
  payload: z.unknown().optional(),
});

@Controller("api/v1/workflows")
@RequireActiveOrganization()
export class WorkflowsController {
  constructor(
    @Inject(TemporalService)
    private readonly temporalService: TemporalService,
  ) {}

  @Get("status")
  @RequiredOrgPermissions({ workflow: ["read"] })
  getStatus(@CurrentOrganization() _tenant: AuthenticatedOrganization) {
    return this.temporalService.getGlobalStatus();
  }

  @Get("catalog")
  @RequiredOrgPermissions({ workflow: ["read"] })
  listCatalog(@CurrentOrganization() _tenant: AuthenticatedOrganization) {
    return {
      items: this.temporalService.getWorkflowCatalog(),
    };
  }

  @Get("policies")
  @RequiredOrgPermissions({ workflow: ["read"] })
  listPolicies(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.temporalService.listPolicies(tenant.organizationId);
  }

  @Put("policies/:workflowType")
  @RequiredOrgPermissions({ workflow: ["schedule"] })
  upsertPolicy(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workflowType") rawWorkflowType: string,
    @Body() body: unknown,
  ) {
    const parsedType = workflowTypeSchema.safeParse(rawWorkflowType);
    if (!parsedType.success) {
      throw new BadRequestException({
        message: "Invalid workflow automation type.",
        issues: parsedType.error.issues,
      });
    }

    const parsedBody = upsertPolicySchema.safeParse(body ?? {});
    if (!parsedBody.success) {
      throw new BadRequestException({
        message: "Invalid workflow policy configuration.",
        issues: parsedBody.error.issues,
      });
    }

    return this.temporalService.upsertPolicy(
      tenant.organizationId,
      parsedType.data,
      parsedBody.data,
      tenant.userId,
    );
  }

  @Post("policies/:workflowType/pause")
  @RequiredOrgPermissions({ workflow: ["schedule"] })
  pauseSchedule(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workflowType") rawWorkflowType: string,
  ) {
    const parsedType = workflowTypeSchema.safeParse(rawWorkflowType);
    if (!parsedType.success) {
      throw new BadRequestException({
        message: "Invalid workflow automation type.",
        issues: parsedType.error.issues,
      });
    }

    return this.temporalService.pauseSchedule(
      tenant.organizationId,
      parsedType.data,
      tenant.userId,
    );
  }

  @Post("policies/:workflowType/resume")
  @RequiredOrgPermissions({ workflow: ["schedule"] })
  resumeSchedule(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workflowType") rawWorkflowType: string,
  ) {
    const parsedType = workflowTypeSchema.safeParse(rawWorkflowType);
    if (!parsedType.success) {
      throw new BadRequestException({
        message: "Invalid workflow automation type.",
        issues: parsedType.error.issues,
      });
    }

    return this.temporalService.resumeSchedule(
      tenant.organizationId,
      parsedType.data,
      tenant.userId,
    );
  }

  @Post("policies/:workflowType/trigger")
  @RequiredOrgPermissions({ workflow: ["trigger"] })
  triggerPolicy(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workflowType") rawWorkflowType: string,
  ) {
    const parsedType = workflowTypeSchema.safeParse(rawWorkflowType);
    if (!parsedType.success) {
      throw new BadRequestException({
        message: "Invalid workflow automation type.",
        issues: parsedType.error.issues,
      });
    }

    return this.temporalService.triggerPolicyNow(
      tenant.organizationId,
      parsedType.data,
      tenant.userId,
    );
  }

  @Get("runs")
  @RequiredOrgPermissions({ workflow: ["read"] })
  listRuns(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = listRunsQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid workflow run query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.temporalService.listRuns(tenant.organizationId, parsed.data);
  }

  @Post("runs")
  @RequiredOrgPermissions({ workflow: ["trigger"] })
  startWorkflow(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = startWorkflowSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid workflow execution request.",
        issues: parsed.error.issues,
      });
    }

    const workflowType = parsed.data.workflowType as WorkflowAutomationTypeValue;
    return this.temporalService.startOrganizationWorkflow({
      organizationId: tenant.organizationId,
      workflowType,
      entityType: parsed.data.entityType ?? null,
      entityId: parsed.data.entityId ?? null,
      workflowId: parsed.data.workflowId,
      allowDuplicate: parsed.data.allowDuplicate,
      triggeredByUserId: tenant.userId,
      triggerSource: "API",
      input: {
        ...parsed.data.input,
        organizationId: tenant.organizationId,
        triggeredByUserId: tenant.userId,
        triggerSource: "API",
      } as never,
    });
  }

  @Get("runs/:workflowId")
  @RequiredOrgPermissions({ workflow: ["read"] })
  getRun(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workflowId") workflowId: string,
  ) {
    return this.temporalService.getRun(tenant.organizationId, workflowId);
  }

  @Post("runs/:workflowId/signal")
  @RequiredOrgPermissions({ workflow: ["manage"] })
  signalWorkflow(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workflowId") workflowId: string,
    @Body() body: unknown,
  ) {
    const parsed = signalWorkflowSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid workflow signal payload.",
        issues: parsed.error.issues,
      });
    }

    return this.temporalService.signalOrganizationWorkflow(
      tenant.organizationId,
      workflowId,
      parsed.data.signalName,
      parsed.data.payload,
    );
  }

  @Post("runs/:workflowId/cancel")
  @RequiredOrgPermissions({ workflow: ["manage"] })
  cancelWorkflow(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("workflowId") workflowId: string,
  ) {
    return this.temporalService.cancelOrganizationWorkflow(
      tenant.organizationId,
      workflowId,
    );
  }
}
