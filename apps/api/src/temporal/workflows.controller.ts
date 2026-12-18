import {
  BadRequestException,
  Body,
  Controller,
  Delete,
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
  type CustomRuleTriggerType,
  type CustomRuleWorkflowStep,
  type WorkflowAutomationTypeValue,
  type WorkflowBundleCode,
} from "./temporal.types.js";

const workflowTypeSchema = z.enum(WORKFLOW_AUTOMATION_TYPES);
const workflowBundleSchema = z.enum([
  "STARTER",
  "COMMERCE",
  "WORKFORCE",
  "FULL_ENTERPRISE",
]);

const upsertPolicySchema = z.object({
  isEnabled: z.boolean().optional(),
  scheduleEnabled: z.boolean().optional(),
  cronExpression: z.string().trim().min(1).max(120).nullable().optional(),
  intervalMinutes: z.number().int().min(1).max(43200).nullable().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  config: z.record(z.string(), z.unknown()).nullable().optional(),
});

const provisionWorkflowsSchema = z.object({
  bundle: workflowBundleSchema.optional(),
  workflowTypes: z.array(workflowTypeSchema).min(1).max(20).optional(),
  enableSchedules: z.boolean().optional(),
  resetExisting: z.boolean().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
});

const customRuleStepSchema = z.object({
  id: z.string().trim().min(1).max(80).optional(),
  type: z.enum([
    "NOTIFY_ROLES",
    "CREATE_WORK_ITEM",
    "TRIGGER_WORKFLOW",
    "DISPATCH_WEBHOOK",
    "AUDIT_CHECKPOINT",
  ]),
  label: z.string().trim().min(1).max(120),
  config: z.record(z.string(), z.unknown()).default({}),
});

const customRuleConditionsSchema = z
  .object({
    locationId: z.string().trim().min(1).max(120).nullable().optional(),
    minThresholdCount: z.number().int().min(1).max(10000).nullable().optional(),
    onlyWhenConditionMatches: z.boolean().optional(),
  })
  .nullable()
  .optional();

const createCustomWorkflowSchema = z.object({
  code: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  category: z.string().trim().min(1).max(40).optional(),
  isEnabled: z.boolean().optional(),
  triggerType: z
    .enum([
      "MANUAL",
      "SCHEDULE",
      "LOW_STOCK_THRESHOLD",
      "EXPIRY_THRESHOLD",
      "OVERDUE_APPROVALS",
      "ORDER_SLA_BREACH",
    ])
    .optional(),
  scheduleEnabled: z.boolean().optional(),
  cronExpression: z.string().trim().min(1).max(120).nullable().optional(),
  intervalMinutes: z.number().int().min(1).max(43200).nullable().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  conditions: customRuleConditionsSchema,
  steps: z.array(customRuleStepSchema).min(1).max(20),
  dedupeWindowSeconds: z.number().int().min(0).max(86400).optional(),
});

const updateCustomWorkflowSchema = createCustomWorkflowSchema.partial();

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
  forceRun: z.boolean().optional(),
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

  @Get("bundles")
  @RequiredOrgPermissions({ workflow: ["read"] })
  listBundles(@CurrentOrganization() _tenant: AuthenticatedOrganization) {
    return {
      items: this.temporalService.getProvisioningBundles(),
    };
  }

  @Get("overview")
  @RequiredOrgPermissions({ workflow: ["read"] })
  getOverview(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.temporalService.getWorkflowOverview(tenant.organizationId);
  }

  @Get("metrics")
  @RequiredOrgPermissions({ workflow: ["read"] })
  getMetrics(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.temporalService.getWorkflowMetrics(tenant.organizationId);
  }

  @Post("provision")
  @RequiredOrgPermissions({ workflow: ["manage"] })
  provisionWorkflows(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = provisionWorkflowsSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid workflow provisioning request.",
        issues: parsed.error.issues,
      });
    }

    return this.temporalService.provisionOrganizationWorkflows(
      tenant.organizationId,
      {
        bundle: parsed.data.bundle as WorkflowBundleCode | undefined,
        workflowTypes: parsed.data.workflowTypes as
          | WorkflowAutomationTypeValue[]
          | undefined,
        enableSchedules: parsed.data.enableSchedules,
        resetExisting: parsed.data.resetExisting,
        timezone: parsed.data.timezone,
      },
      tenant.userId,
    );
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

  @Post("policies/:workflowType/reset")
  @RequiredOrgPermissions({ workflow: ["schedule"] })
  resetPolicy(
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

    return this.temporalService.resetPolicyToDefaults(
      tenant.organizationId,
      parsedType.data,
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

  @Get("custom")
  @RequiredOrgPermissions({ workflow: ["read"] })
  async listCustomWorkflows(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
  ) {
    return {
      items: await this.temporalService.listCustomWorkflows(
        tenant.organizationId,
      ),
    };
  }

  @Post("custom")
  @RequiredOrgPermissions({ workflow: ["manage"] })
  createCustomWorkflow(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = createCustomWorkflowSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid custom organization workflow definition.",
        issues: parsed.error.issues,
      });
    }

    return this.temporalService.createCustomWorkflow(
      tenant.organizationId,
      {
        ...parsed.data,
        triggerType: parsed.data.triggerType as
          | CustomRuleTriggerType
          | undefined,
        steps: parsed.data.steps as CustomRuleWorkflowStep[],
      },
      tenant.userId,
    );
  }

  @Put("custom/:customWorkflowId")
  @RequiredOrgPermissions({ workflow: ["manage"] })
  updateCustomWorkflow(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("customWorkflowId") customWorkflowId: string,
    @Body() body: unknown,
  ) {
    const parsed = updateCustomWorkflowSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid custom workflow update payload.",
        issues: parsed.error.issues,
      });
    }

    return this.temporalService.updateCustomWorkflow(
      tenant.organizationId,
      customWorkflowId,
      {
        ...parsed.data,
        triggerType: parsed.data.triggerType as
          | CustomRuleTriggerType
          | undefined,
        steps: parsed.data.steps as CustomRuleWorkflowStep[] | undefined,
      },
      tenant.userId,
    );
  }

  @Delete("custom/:customWorkflowId")
  @RequiredOrgPermissions({ workflow: ["manage"] })
  deleteCustomWorkflow(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("customWorkflowId") customWorkflowId: string,
  ) {
    return this.temporalService.deleteCustomWorkflow(
      tenant.organizationId,
      customWorkflowId,
    );
  }

  @Post("custom/:customWorkflowId/trigger")
  @RequiredOrgPermissions({ workflow: ["trigger"] })
  triggerCustomWorkflow(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("customWorkflowId") customWorkflowId: string,
  ) {
    return this.temporalService.triggerCustomWorkflow(
      tenant.organizationId,
      customWorkflowId,
      tenant.userId,
      true,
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
      forceRun: parsed.data.forceRun,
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
