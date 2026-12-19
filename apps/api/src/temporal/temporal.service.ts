import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  Prisma,
  WorkflowAutomationType,
  WorkflowExecutionStatus,
} from "@scace/db";
import {
  ScheduleAlreadyRunning,
  ScheduleNotFoundError,
  ScheduleOverlapPolicy,
  WorkflowExecutionAlreadyStartedError,
  WorkflowIdReusePolicy,
  WorkflowNotFoundError,
} from "@temporalio/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { TemporalConnectionService } from "./temporal-connection.service.js";
import {
  buildOrgCustomScheduleId,
  buildOrgScheduleId,
  buildOrgWorkflowId,
  TEMPORAL_WORKFLOW_NAMES,
  WORKFLOW_CATALOG,
  WORKFLOW_PROVISIONING_BUNDLES,
  type ApprovalEscalationEntityType,
  type ApprovalEscalationWorkflowInput,
  type BaseOrgWorkflowInput,
  type BillingLifecycleWorkflowInput,
  type CommunicationOutboxWorkflowInput,
  type CrmSyncWorkflowInput,
  type CustomRuleTriggerType,
  type CustomRuleWorkflowConditions,
  type CustomRuleWorkflowInput,
  type CustomRuleWorkflowStep,
  type ExpiryScanWorkflowInput,
  type OrderFulfillmentWorkflowInput,
  type OrganizationOnboardingWorkflowInput,
  type PreorderProductionWorkflowInput,
  type PreorderWorkflowState,
  type ProcurementLifecycleWorkflowInput,
  type ProductionBatchWorkflowInput,
  type ScheduledReportWorkflowInput,
  type StaffShiftAutomationWorkflowInput,
  type WorkItemSlaWorkflowInput,
  type WorkflowAutomationTypeValue,
  type WorkflowBundleCode,
} from "./temporal.types.js";

export interface StartOrganizationWorkflowOptions<
  TInput extends BaseOrgWorkflowInput = BaseOrgWorkflowInput,
> {
  organizationId: string;
  workflowType: WorkflowAutomationTypeValue;
  input: TInput;
  entityType?: string | null;
  entityId?: string | null;
  workflowId?: string;
  triggerSource?: string;
  triggeredByUserId?: string | null;
  allowDuplicate?: boolean;
  forceRun?: boolean;
}

export interface ProvisionWorkflowsInput {
  bundle?: WorkflowBundleCode;
  workflowTypes?: WorkflowAutomationTypeValue[];
  enableSchedules?: boolean;
  resetExisting?: boolean;
  timezone?: string;
}

export interface UpsertCustomWorkflowInput {
  code?: string;
  name: string;
  description?: string | null;
  category?: string;
  isEnabled?: boolean;
  triggerType?: CustomRuleTriggerType;
  scheduleEnabled?: boolean;
  cronExpression?: string | null;
  intervalMinutes?: number | null;
  timezone?: string;
  conditions?: CustomRuleWorkflowConditions | null;
  steps: CustomRuleWorkflowStep[];
  dedupeWindowSeconds?: number;
}

export interface UpsertWorkflowPolicyInput {
  isEnabled?: boolean;
  scheduleEnabled?: boolean;
  cronExpression?: string | null;
  intervalMinutes?: number | null;
  timezone?: string;
  config?: Record<string, unknown> | null;
}

export interface ListWorkflowRunsQuery {
  workflowType?: WorkflowAutomationType;
  status?: WorkflowExecutionStatus;
  entityType?: string;
  entityId?: string;
  limit: number;
  cursor?: string;
}

const VALID_WORKFLOW_TYPE_SET = new Set<string>(
  Object.values(WorkflowAutomationType),
);

export interface PreorderInventoryRestockEvent {
  organizationId: string;
  itemIds?: string[];
  locationId?: string | null;
  actorUserId?: string | null;
  restockSource?: string;
  notes?: string;
}

@Injectable()
export class TemporalService {
  private readonly logger = new Logger(TemporalService.name);
  private preorderRestockHandler?: (
    event: PreorderInventoryRestockEvent,
  ) => Promise<unknown>;

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(TemporalConnectionService)
    private readonly connectionService: TemporalConnectionService,
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
  ) {}

  registerPreorderRestockHandler(
    handler: (event: PreorderInventoryRestockEvent) => Promise<unknown>,
  ) {
    this.preorderRestockHandler = handler;
  }

  async notifyInventoryRestocked(event: PreorderInventoryRestockEvent) {
    if (this.preorderRestockHandler) {
      try {
        return await this.preorderRestockHandler(event);
      } catch (err) {
        this.logger.warn(
          `Pre-order restock handler failed for org ${event.organizationId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    try {
      const pausedOrders = await this.prismaService.raw.order?.findMany?.({
        where: {
          organizationId: event.organizationId,
          planningStatus: "AWAITING_RESTOCK" as never,
          ...(event.locationId ? { locationId: event.locationId } : {}),
        },
        select: { id: true },
      });
      if (pausedOrders && pausedOrders.length > 0) {
        for (const ord of pausedOrders) {
          await this.signalPreorderMaterialsRestocked(
            event.organizationId,
            ord.id,
            {
              restockedItemIds: event.itemIds,
              notes: event.notes ?? event.restockSource,
            },
          ).catch(() => undefined);
        }
      }
    } catch {
      // Non-blocking when standalone tests omit order delegates
    }
    return null;
  }

  isTemporalActive(): boolean {
    return this.connectionService.isActive();
  }

  getGlobalStatus() {
    return this.connectionService.getStatus();
  }

  getWorkflowCatalog() {
    return WORKFLOW_CATALOG;
  }

  private resolveWorkflowType(
    workflowType: WorkflowAutomationTypeValue,
  ): WorkflowAutomationType {
    if (!VALID_WORKFLOW_TYPE_SET.has(workflowType)) {
      throw new BadRequestException(
        `Unsupported workflow automation type: ${workflowType}`,
      );
    }
    return workflowType as WorkflowAutomationType;
  }

  async getPolicyRecord(
    organizationId: string,
    workflowType: WorkflowAutomationTypeValue,
  ) {
    try {
      return await this.prismaService.raw.organizationWorkflowPolicy.findUnique({
        where: {
          organizationId_workflowType: {
            organizationId,
            workflowType: this.resolveWorkflowType(workflowType),
          },
        },
      });
    } catch {
      return null;
    }
  }

  async isPolicyEnabled(
    organizationId: string,
    workflowType: WorkflowAutomationTypeValue,
  ): Promise<boolean> {
    const policy = await this.getPolicyRecord(organizationId, workflowType);
    return policy ? policy.isEnabled : true;
  }

  private resolveEffectivePolicyConfig(
    workflowType: WorkflowAutomationTypeValue,
    savedConfig: unknown,
  ): Record<string, unknown> {
    const catalog = WORKFLOW_CATALOG.find(
      (item) => item.workflowType === workflowType,
    );
    const defaults =
      catalog?.defaultConfig && typeof catalog.defaultConfig === "object"
        ? catalog.defaultConfig
        : {};
    const custom =
      savedConfig && typeof savedConfig === "object" && !Array.isArray(savedConfig)
        ? (savedConfig as Record<string, unknown>)
        : {};
    return {
      ...defaults,
      ...custom,
    };
  }

  private async checkDeduplicatedRun(params: {
    organizationId: string;
    workflowType: WorkflowAutomationType;
    entityId?: string | null;
    dedupeWindowSeconds: number;
    allowDuplicate?: boolean;
  }) {
    if (params.allowDuplicate && params.dedupeWindowSeconds <= 0) {
      return null;
    }

    try {
      const recentRuns =
        await this.prismaService.raw.organizationWorkflowRun.findMany({
          where: {
            organizationId: params.organizationId,
            workflowType: params.workflowType,
          },
          orderBy: [{ startedAt: "desc" }],
          take: 15,
        });

      const nowMs = Date.now();
      const targetEntity = params.entityId ?? null;

      for (const run of recentRuns) {
        if (targetEntity && run.entityId !== targetEntity) {
          continue;
        }
        if (
          !params.allowDuplicate &&
          run.status === WorkflowExecutionStatus.RUNNING
        ) {
          return run;
        }
        if (!params.allowDuplicate && params.dedupeWindowSeconds > 0) {
          const startedAtMs =
            run.startedAt instanceof Date
              ? run.startedAt.getTime()
              : Date.parse(String(run.startedAt ?? ""));
          if (
            Number.isFinite(startedAtMs) &&
            nowMs - startedAtMs < params.dedupeWindowSeconds * 1000 &&
            run.status !== WorkflowExecutionStatus.FAILED &&
            run.status !== WorkflowExecutionStatus.CANCELLED
          ) {
            return run;
          }
        }
      }
    } catch {
      // Skip deduplication if run lookup is unavailable in isolated unit tests
    }
    return null;
  }

  async startOrganizationWorkflow<TInput extends BaseOrgWorkflowInput>(
    options: StartOrganizationWorkflowOptions<TInput>,
  ) {
    const dbType = this.resolveWorkflowType(options.workflowType);
    const settings = this.connectionService.getSettings();
    const policy = await this.getPolicyRecord(
      options.organizationId,
      options.workflowType,
    );
    const policyEnabled = policy ? policy.isEnabled : true;

    if (!policyEnabled) {
      return {
        started: false,
        skipped: true,
        reason: "POLICY_DISABLED",
        workflowId: null,
        runId: null,
        status: "SKIPPED",
      };
    }

    const effectiveConfig = this.resolveEffectivePolicyConfig(
      options.workflowType,
      policy?.config,
    );
    const catalog = WORKFLOW_CATALOG.find(
      (item) => item.workflowType === options.workflowType,
    );
    const dedupeSecondsRaw =
      options.input.dedupeWindowSeconds ??
      effectiveConfig.dedupeWindowSeconds ??
      catalog?.defaultDedupeWindowSeconds ??
      0;
    const dedupeWindowSeconds =
      typeof dedupeSecondsRaw === "number" && Number.isFinite(dedupeSecondsRaw)
        ? Math.max(0, Math.floor(dedupeSecondsRaw))
        : 0;

    if (!options.forceRun) {
      const duplicateRun = await this.checkDeduplicatedRun({
        organizationId: options.organizationId,
        workflowType: dbType,
        entityId: options.entityId ?? null,
        dedupeWindowSeconds,
        allowDuplicate: options.allowDuplicate,
      });

      if (duplicateRun) {
        return {
          started: false,
          skipped: true,
          deduplicated: true,
          reason: "DEDUPLICATED_ACTIVE_OR_COOLDOWN",
          workflowId: duplicateRun.workflowId,
          runId: duplicateRun.runId ?? null,
          status: duplicateRun.status,
        };
      }
    }

    const baseRef =
      options.entityId ?? `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
    const workflowId =
      options.workflowId ??
      options.input.workflowId ??
      buildOrgWorkflowId(options.organizationId, options.workflowType, baseRef);

    const workflowName = TEMPORAL_WORKFLOW_NAMES[options.workflowType];
    const filteredInputEntries = Object.entries(
      options.input as unknown as Record<string, unknown>,
    ).filter(([, value]) => value !== undefined);
    const payload = {
      ...effectiveConfig,
      ...Object.fromEntries(filteredInputEntries),
      organizationId: options.organizationId,
      workflowId,
      triggerSource:
        options.triggerSource ?? options.input.triggerSource ?? "PROGRAMMATIC",
      triggeredByUserId:
        options.triggeredByUserId ?? options.input.triggeredByUserId ?? null,
    } as TInput;

    const client = await this.connectionService.getClient();

    if (!client) {
      await this.persistRunRecord({
        organizationId: options.organizationId,
        workflowId,
        runId: null,
        workflowType: dbType,
        taskQueue: settings.taskQueue,
        entityType: options.entityType ?? null,
        entityId: options.entityId ?? null,
        triggerSource: payload.triggerSource ?? "PROGRAMMATIC",
        triggeredByUserId: payload.triggeredByUserId ?? null,
        status: WorkflowExecutionStatus.FALLBACK_EXECUTED,
        input: payload as unknown as Record<string, unknown>,
        completedAt: new Date(),
        errorMessage:
          "Global Temporal instance not connected; recorded fallback audit entry.",
      });

      return {
        started: false,
        fallback: true,
        workflowId,
        runId: null,
        status: WorkflowExecutionStatus.FALLBACK_EXECUTED,
      };
    }

    try {
      const handle = await client.workflow.start(workflowName, {
        taskQueue: settings.taskQueue,
        workflowId,
        args: [payload],
        workflowIdReusePolicy: options.allowDuplicate
          ? WorkflowIdReusePolicy.ALLOW_DUPLICATE
          : WorkflowIdReusePolicy.ALLOW_DUPLICATE_FAILED_ONLY,
      });

      const runId = handle.firstExecutionRunId;
      await this.persistRunRecord({
        organizationId: options.organizationId,
        workflowId,
        runId,
        workflowType: dbType,
        taskQueue: settings.taskQueue,
        entityType: options.entityType ?? null,
        entityId: options.entityId ?? null,
        triggerSource: payload.triggerSource ?? "PROGRAMMATIC",
        triggeredByUserId: payload.triggeredByUserId ?? null,
        status: WorkflowExecutionStatus.RUNNING,
        input: payload as unknown as Record<string, unknown>,
      });

      await this.prismaService.raw.organizationWorkflowPolicy.updateMany({
        where: {
          organizationId: options.organizationId,
          workflowType: dbType,
        },
        data: {
          lastTriggeredAt: new Date(),
          lastStatus: WorkflowExecutionStatus.RUNNING,
          lastError: null,
        },
      });

      this.analyticsService.captureDomainEvent({
        event: "workflow.started",
        distinctId: payload.triggeredByUserId ?? null,
        organizationId: options.organizationId,
        properties: {
          workflowType: options.workflowType,
          workflowId,
          triggerSource: payload.triggerSource,
        },
      });

      return {
        started: true,
        fallback: false,
        workflowId,
        runId,
        status: WorkflowExecutionStatus.RUNNING,
      };
    } catch (error) {
      if (error instanceof WorkflowExecutionAlreadyStartedError) {
        return {
          started: true,
          alreadyRunning: true,
          fallback: false,
          workflowId,
          runId: null,
          status: WorkflowExecutionStatus.RUNNING,
        };
      }

      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Failed to start Temporal workflow ${workflowId} (${options.workflowType}): ${message}`,
      );

      await this.persistRunRecord({
        organizationId: options.organizationId,
        workflowId,
        runId: null,
        workflowType: dbType,
        taskQueue: settings.taskQueue,
        entityType: options.entityType ?? null,
        entityId: options.entityId ?? null,
        triggerSource: payload.triggerSource ?? "PROGRAMMATIC",
        triggeredByUserId: payload.triggeredByUserId ?? null,
        status: WorkflowExecutionStatus.FAILED,
        input: payload as unknown as Record<string, unknown>,
        completedAt: new Date(),
        errorMessage: message,
      });

      return {
        started: false,
        fallback: true,
        workflowId,
        runId: null,
        status: WorkflowExecutionStatus.FAILED,
        error: message,
      };
    }
  }

  private async persistRunRecord(params: {
    organizationId: string;
    workflowId: string;
    runId: string | null;
    workflowType: WorkflowAutomationType;
    taskQueue: string;
    entityType: string | null;
    entityId: string | null;
    triggerSource: string;
    triggeredByUserId: string | null;
    status: WorkflowExecutionStatus;
    input: Record<string, unknown>;
    completedAt?: Date | null;
    errorMessage?: string | null;
  }): Promise<void> {
    try {
      await this.prismaService.raw.organizationWorkflowRun.upsert({
        where: { workflowId: params.workflowId },
        create: {
          organizationId: params.organizationId,
          workflowId: params.workflowId,
          runId: params.runId,
          workflowType: params.workflowType,
          taskQueue: params.taskQueue,
          entityType: params.entityType,
          entityId: params.entityId,
          triggerSource: params.triggerSource,
          triggeredByUserId: params.triggeredByUserId,
          status: params.status,
          input: params.input as Prisma.InputJsonValue,
          completedAt: params.completedAt ?? null,
          errorMessage: params.errorMessage ?? null,
        },
        update: {
          runId: params.runId ?? undefined,
          status: params.status,
          completedAt: params.completedAt ?? undefined,
          errorMessage: params.errorMessage ?? null,
        },
      });
    } catch (err) {
      this.logger.warn(
        `Could not persist workflow run ${params.workflowId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private async assertTenantWorkflowRun(
    organizationId: string,
    workflowId: string,
  ) {
    const expectedPrefix = `org:${organizationId}:`;
    const run = await this.prismaService.raw.organizationWorkflowRun.findFirst({
      where: {
        organizationId,
        workflowId,
      },
    });
    if (!run && !workflowId.startsWith(expectedPrefix)) {
      throw new NotFoundException(
        `Workflow run (${workflowId}) was not found in the active organization.`,
      );
    }
    return run;
  }

  async signalOrganizationWorkflow(
    organizationId: string,
    workflowId: string,
    signalName: string,
    payload?: unknown,
  ) {
    await this.assertTenantWorkflowRun(organizationId, workflowId);

    const client = await this.connectionService.getClient();
    if (!client) {
      return {
        signaled: false,
        fallback: true,
        workflowId,
        signalName,
      };
    }

    try {
      const handle = client.workflow.getHandle(workflowId);
      if (payload !== undefined) {
        await handle.signal(signalName, payload);
      } else {
        await handle.signal(signalName);
      }
      return {
        signaled: true,
        fallback: false,
        workflowId,
        signalName,
      };
    } catch (error) {
      if (error instanceof WorkflowNotFoundError) {
        throw new NotFoundException(
          `Temporal workflow execution (${workflowId}) was not found.`,
        );
      }
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Failed to signal workflow ${workflowId} (${signalName}): ${message}`,
      );
      return {
        signaled: false,
        fallback: true,
        workflowId,
        signalName,
        error: message,
      };
    }
  }

  async queryOrganizationWorkflow<TResult = unknown>(
    organizationId: string,
    workflowId: string,
    queryName: string,
    payload?: unknown,
  ): Promise<{ available: boolean; workflowId: string; result: TResult | null }> {
    await this.assertTenantWorkflowRun(organizationId, workflowId);

    const client = await this.connectionService.getClient();
    if (!client) {
      return {
        available: false,
        workflowId,
        result: null,
      };
    }

    try {
      const handle = client.workflow.getHandle(workflowId);
      const result =
        payload !== undefined
          ? await handle.query<TResult, [unknown]>(queryName, payload)
          : await handle.query<TResult>(queryName);
      return {
        available: true,
        workflowId,
        result,
      };
    } catch (error) {
      if (error instanceof WorkflowNotFoundError) {
        throw new NotFoundException(
          `Temporal workflow execution (${workflowId}) was not found.`,
        );
      }
      throw new BadRequestException(
        `Failed to query workflow ${workflowId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async cancelOrganizationWorkflow(
    organizationId: string,
    workflowId: string,
  ) {
    const existing = await this.assertTenantWorkflowRun(
      organizationId,
      workflowId,
    );

    const client = await this.connectionService.getClient();
    if (client) {
      try {
        const handle = client.workflow.getHandle(workflowId);
        await handle.cancel();
      } catch (error) {
        if (!(error instanceof WorkflowNotFoundError)) {
          throw error;
        }
      }
    }

    if (existing) {
      await this.prismaService.raw.organizationWorkflowRun.update({
        where: { id: existing.id },
        data: {
          status: WorkflowExecutionStatus.CANCELLED,
          completedAt: new Date(),
        },
      });
    }

    return {
      cancelled: true,
      workflowId,
      status: WorkflowExecutionStatus.CANCELLED,
    };
  }

  getProvisioningBundles() {
    return WORKFLOW_PROVISIONING_BUNDLES;
  }

  async listPolicies(organizationId: string) {
    const existing =
      await this.prismaService.raw.organizationWorkflowPolicy.findMany({
        where: { organizationId },
        orderBy: { workflowType: "asc" },
      });

    const byType = new Map(existing.map((p) => [p.workflowType, p]));

    return WORKFLOW_CATALOG.filter((c) => c.workflowType !== "CUSTOM_RULE").map(
      (catalog) => {
        const saved = byType.get(catalog.workflowType as WorkflowAutomationType);
        const effectiveConfig = this.resolveEffectivePolicyConfig(
          catalog.workflowType,
          saved?.config,
        );
        return {
          workflowType: catalog.workflowType,
          workflowName: catalog.workflowName,
          title: catalog.title,
          category: catalog.category,
          description: catalog.description,
          triggerMode: catalog.triggerMode,
          recommendedBundle: catalog.recommendedBundle,
          supportsSchedule: catalog.supportsSchedule,
          defaultScheduleEnabled: catalog.defaultScheduleEnabled,
          defaultIntervalMinutes: catalog.defaultIntervalMinutes,
          defaultCronExpression: catalog.defaultCronExpression,
          defaultDedupeWindowSeconds: catalog.defaultDedupeWindowSeconds,
          defaultConfig: catalog.defaultConfig,
          effectiveConfig,
          configFields: catalog.configFields,
          stages: catalog.stages,
          signals: catalog.signals,
          queries: catalog.queries,
          isEnabled: saved?.isEnabled ?? true,
          scheduleEnabled:
            saved?.scheduleEnabled ?? catalog.defaultScheduleEnabled,
          temporalScheduleId:
            saved?.temporalScheduleId ??
            (catalog.supportsSchedule
              ? buildOrgScheduleId(organizationId, catalog.workflowType)
              : null),
          cronExpression:
            saved?.cronExpression ?? catalog.defaultCronExpression,
          intervalMinutes:
            saved?.intervalMinutes ?? catalog.defaultIntervalMinutes,
          timezone: saved?.timezone ?? "UTC",
          config: (saved?.config as Record<string, unknown> | null) ?? null,
          lastTriggeredAt: saved?.lastTriggeredAt?.toISOString() ?? null,
          lastCompletedAt: saved?.lastCompletedAt?.toISOString() ?? null,
          lastStatus: saved?.lastStatus ?? null,
          lastError: saved?.lastError ?? null,
          persisted: Boolean(saved),
        };
      },
    );
  }

  async upsertPolicy(
    organizationId: string,
    workflowType: WorkflowAutomationTypeValue,
    input: UpsertWorkflowPolicyInput,
    actorUserId?: string,
  ) {
    const dbType = this.resolveWorkflowType(workflowType);
    const catalog = WORKFLOW_CATALOG.find(
      (item) => item.workflowType === workflowType,
    );
    if (!catalog) {
      throw new BadRequestException(
        `Unknown workflow automation type: ${workflowType}`,
      );
    }

    const existing =
      await this.prismaService.raw.organizationWorkflowPolicy.findUnique({
        where: {
          organizationId_workflowType: {
            organizationId,
            workflowType: dbType,
          },
        },
      });

    const isEnabled = input.isEnabled ?? existing?.isEnabled ?? true;

    if (input.scheduleEnabled === true && !catalog.supportsSchedule) {
      throw new BadRequestException(
        `Workflow type ${workflowType} is event-triggered and does not support recurring schedules.`,
      );
    }

    const scheduleEnabled =
      catalog.supportsSchedule &&
      (input.scheduleEnabled ??
        existing?.scheduleEnabled ??
        catalog.defaultScheduleEnabled);

    const cronExpression =
      input.cronExpression !== undefined
        ? input.cronExpression
        : (existing?.cronExpression ?? catalog.defaultCronExpression);
    const intervalMinutes =
      input.intervalMinutes !== undefined
        ? input.intervalMinutes
        : (existing?.intervalMinutes ?? catalog.defaultIntervalMinutes);

    if (scheduleEnabled && !cronExpression && !intervalMinutes) {
      throw new BadRequestException(
        "A cronExpression or intervalMinutes value is required when scheduleEnabled is true.",
      );
    }

    const timezone = input.timezone ?? existing?.timezone ?? "UTC";
    const scheduleId = catalog.supportsSchedule
      ? (existing?.temporalScheduleId ??
        buildOrgScheduleId(organizationId, workflowType))
      : null;

    const saved =
      await this.prismaService.raw.organizationWorkflowPolicy.upsert({
        where: {
          organizationId_workflowType: {
            organizationId,
            workflowType: dbType,
          },
        },
        create: {
          organizationId,
          workflowType: dbType,
          isEnabled,
          scheduleEnabled,
          temporalScheduleId: scheduleId,
          cronExpression,
          intervalMinutes,
          timezone,
          config: (input.config ?? existing?.config ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          updatedByUserId: actorUserId ?? null,
        },
        update: {
          isEnabled,
          scheduleEnabled,
          temporalScheduleId: scheduleId,
          cronExpression,
          intervalMinutes,
          timezone,
          ...(input.config !== undefined
            ? {
                config:
                  input.config === null
                    ? Prisma.JsonNull
                    : (input.config as Prisma.InputJsonValue),
              }
            : {}),
          updatedByUserId: actorUserId ?? null,
        },
      });

    const syncResult = await this.syncPolicyScheduleWithTemporal(saved);
    return {
      policy: saved,
      temporalSync: syncResult,
    };
  }

  async pauseSchedule(
    organizationId: string,
    workflowType: WorkflowAutomationTypeValue,
    actorUserId?: string,
  ) {
    return this.upsertPolicy(
      organizationId,
      workflowType,
      { scheduleEnabled: false },
      actorUserId,
    );
  }

  async resumeSchedule(
    organizationId: string,
    workflowType: WorkflowAutomationTypeValue,
    actorUserId?: string,
  ) {
    return this.upsertPolicy(
      organizationId,
      workflowType,
      { isEnabled: true, scheduleEnabled: true },
      actorUserId,
    );
  }

  async triggerPolicyNow(
    organizationId: string,
    workflowType: WorkflowAutomationTypeValue,
    actorUserId?: string,
  ) {
    const dbType = this.resolveWorkflowType(workflowType);
    const policy =
      await this.prismaService.raw.organizationWorkflowPolicy.findUnique({
        where: {
          organizationId_workflowType: {
            organizationId,
            workflowType: dbType,
          },
        },
      });

    if (policy && !policy.isEnabled) {
      throw new ConflictException(
        `Workflow automation ${workflowType} is currently disabled for this organization.`,
      );
    }

    const client = await this.connectionService.getClient();
    if (client && policy?.temporalScheduleId && policy.scheduleEnabled) {
      try {
        const handle = client.schedule.getHandle(policy.temporalScheduleId);
        await handle.trigger(ScheduleOverlapPolicy.ALLOW_ALL);
        await this.prismaService.raw.organizationWorkflowPolicy.update({
          where: { id: policy.id },
          data: { lastTriggeredAt: new Date() },
        });
        return {
          triggered: true,
          via: "TEMPORAL_SCHEDULE",
          scheduleId: policy.temporalScheduleId,
        };
      } catch (err) {
        if (!(err instanceof ScheduleNotFoundError)) {
          this.logger.warn(
            `Schedule trigger fallback for ${policy.temporalScheduleId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    }

    const started = await this.startOrganizationWorkflow({
      organizationId,
      workflowType,
      entityType: "OrganizationWorkflowPolicy",
      entityId: policy?.id ?? workflowType,
      triggerSource: "MANUAL_TRIGGER",
      triggeredByUserId: actorUserId ?? null,
      allowDuplicate: true,
      input: {
        organizationId,
        triggeredByUserId: actorUserId ?? null,
        triggerSource: "MANUAL_TRIGGER",
      },
    });

    return {
      triggered: started.started,
      via: started.fallback ? "FALLBACK" : "DIRECT_WORKFLOW",
      ...started,
    };
  }

  async syncPolicyScheduleWithTemporal(policy: {
    id: string;
    organizationId: string;
    workflowType: WorkflowAutomationType;
    isEnabled: boolean;
    scheduleEnabled: boolean;
    temporalScheduleId: string | null;
    cronExpression: string | null;
    intervalMinutes: number | null;
    timezone: string;
    config?: unknown;
  }) {
    const client = await this.connectionService.getClient();
    const scheduleId =
      policy.temporalScheduleId ??
      buildOrgScheduleId(policy.organizationId, policy.workflowType);

    if (!client) {
      return {
        synced: false,
        reason: "TEMPORAL_OFFLINE",
        scheduleId,
      };
    }

    const workflowName = TEMPORAL_WORKFLOW_NAMES[policy.workflowType];
    const settings = this.connectionService.getSettings();
    const paused = !policy.isEnabled || !policy.scheduleEnabled;
    const effectiveConfig = this.resolveEffectivePolicyConfig(
      policy.workflowType as WorkflowAutomationTypeValue,
      policy.config,
    );

    const spec = {
      ...(policy.cronExpression
        ? { cronExpressions: [policy.cronExpression] }
        : {}),
      ...(policy.intervalMinutes
        ? { intervals: [{ every: `${policy.intervalMinutes}m` as const }] }
        : {}),
      timezone: policy.timezone || "UTC",
    };

    try {
      const handle = client.schedule.getHandle(scheduleId);
      await handle.describe();
      await handle.update((prev) => ({
        ...prev,
        spec,
        action: {
          type: "startWorkflow",
          workflowType: workflowName,
          taskQueue: settings.taskQueue,
          args: [
            {
              ...effectiveConfig,
              organizationId: policy.organizationId,
              triggerSource: "SCHEDULE",
            },
          ],
        },
        policies: {
          overlap: ScheduleOverlapPolicy.SKIP,
        },
        state: {
          ...prev.state,
          paused,
          note: paused
            ? "Paused via Scace organization workflow policy"
            : "Active via Scace organization workflow policy",
        },
      }));

      return { synced: true, action: "UPDATED", scheduleId, paused };
    } catch (err) {
      if (!(err instanceof ScheduleNotFoundError)) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Failed updating Temporal schedule ${scheduleId}: ${msg}`,
        );
        return { synced: false, error: msg, scheduleId };
      }

      if (paused) {
        return { synced: true, action: "SKIPPED_PAUSED", scheduleId, paused };
      }

      try {
        await client.schedule.create({
          scheduleId,
          spec,
          action: {
            type: "startWorkflow",
            workflowType: workflowName,
            taskQueue: settings.taskQueue,
            args: [
              {
                ...effectiveConfig,
                organizationId: policy.organizationId,
                triggerSource: "SCHEDULE",
              },
            ],
          },
          policies: {
            overlap: ScheduleOverlapPolicy.SKIP,
          },
          state: {
            paused,
          },
        });
        return { synced: true, action: "CREATED", scheduleId, paused };
      } catch (createErr) {
        if (createErr instanceof ScheduleAlreadyRunning) {
          return { synced: true, action: "ALREADY_EXISTS", scheduleId, paused };
        }
        const msg =
          createErr instanceof Error ? createErr.message : String(createErr);
        return { synced: false, error: msg, scheduleId };
      }
    }
  }

  async resetPolicyToDefaults(
    organizationId: string,
    workflowType: WorkflowAutomationTypeValue,
    actorUserId?: string,
  ) {
    const catalog = WORKFLOW_CATALOG.find(
      (item) => item.workflowType === workflowType,
    );
    if (!catalog) {
      throw new BadRequestException(
        `Unknown workflow automation type: ${workflowType}`,
      );
    }

    return this.upsertPolicy(
      organizationId,
      workflowType,
      {
        isEnabled: true,
        scheduleEnabled: catalog.supportsSchedule
          ? catalog.defaultScheduleEnabled
          : false,
        cronExpression: catalog.defaultCronExpression,
        intervalMinutes: catalog.defaultIntervalMinutes,
        timezone: "UTC",
        config: { ...catalog.defaultConfig },
      },
      actorUserId,
    );
  }

  async provisionOrganizationWorkflows(
    organizationId: string,
    input: ProvisionWorkflowsInput = {},
    actorUserId?: string,
  ) {
    const bundle = input.bundle
      ? WORKFLOW_PROVISIONING_BUNDLES.find((b) => b.code === input.bundle)
      : undefined;
    if (input.bundle && !bundle) {
      throw new BadRequestException(`Unknown provisioning bundle: ${input.bundle}`);
    }

    const targetTypes: WorkflowAutomationTypeValue[] =
      input.workflowTypes && input.workflowTypes.length > 0
        ? Array.from(new Set(input.workflowTypes))
        : bundle
          ? [...bundle.workflowTypes]
          : [...WORKFLOW_PROVISIONING_BUNDLES[0]!.workflowTypes];

    const existingPolicies =
      await this.prismaService.raw.organizationWorkflowPolicy.findMany({
        where: { organizationId },
      });
    const existingByType = new Map(
      existingPolicies.map((p) => [p.workflowType, p]),
    );

    let provisionedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let syncedSchedulesCount = 0;

    const items: Array<{
      workflowType: WorkflowAutomationTypeValue;
      action: "CREATED" | "UPDATED" | "SKIPPED";
      scheduleSynced: boolean;
    }> = [];

    for (const wfType of targetTypes) {
      if (wfType === "CUSTOM_RULE") continue;
      const catalog = WORKFLOW_CATALOG.find((c) => c.workflowType === wfType);
      if (!catalog) continue;

      const existing = existingByType.get(wfType as WorkflowAutomationType);
      if (existing && !input.resetExisting) {
        skippedCount += 1;
        items.push({
          workflowType: wfType,
          action: "SKIPPED",
          scheduleSynced: false,
        });
        continue;
      }

      const enableSchedule =
        catalog.supportsSchedule &&
        (input.enableSchedules ?? bundle?.enableSchedules ?? catalog.defaultScheduleEnabled);

      const res = await this.upsertPolicy(
        organizationId,
        wfType,
        {
          isEnabled: true,
          scheduleEnabled: enableSchedule,
          cronExpression: catalog.defaultCronExpression,
          intervalMinutes: catalog.defaultIntervalMinutes,
          timezone: input.timezone ?? "UTC",
          config: { ...catalog.defaultConfig },
        },
        actorUserId,
      );

      if (existing) {
        updatedCount += 1;
      } else {
        provisionedCount += 1;
      }
      if (res.temporalSync.synced) {
        syncedSchedulesCount += 1;
      }
      items.push({
        workflowType: wfType,
        action: existing ? "UPDATED" : "CREATED",
        scheduleSynced: res.temporalSync.synced,
      });
    }

    return {
      bundle: bundle?.code ?? null,
      provisionedCount,
      updatedCount,
      skippedCount,
      syncedSchedulesCount,
      items,
    };
  }

  async ensureDefaultSchedulesForOrganization(
    organizationId: string,
    actorUserId?: string,
  ) {
    const results: Array<{
      workflowType: WorkflowAutomationTypeValue;
      synced: boolean;
    }> = [];

    for (const catalog of WORKFLOW_CATALOG) {
      if (!catalog.supportsSchedule || !catalog.defaultScheduleEnabled) {
        continue;
      }
      const res = await this.upsertPolicy(
        organizationId,
        catalog.workflowType,
        {
          isEnabled: true,
          scheduleEnabled: true,
          cronExpression: catalog.defaultCronExpression,
          intervalMinutes: catalog.defaultIntervalMinutes,
          timezone: "UTC",
          config: { ...catalog.defaultConfig },
        },
        actorUserId,
      );
      results.push({
        workflowType: catalog.workflowType,
        synced: res.temporalSync.synced,
      });
    }

    return results;
  }

  async getWorkflowMetrics(organizationId: string) {
    const [policies, runs, customWorkflows] = await Promise.all([
      this.prismaService.raw.organizationWorkflowPolicy.findMany({
        where: { organizationId },
      }),
      this.prismaService.raw.organizationWorkflowRun.findMany({
        where: { organizationId },
        orderBy: [{ startedAt: "desc" }],
        take: 500,
      }),
      this.listCustomWorkflows(organizationId).catch(() => []),
    ]);

    const byTypeMap = new Map<
      string,
      {
        workflowType: string;
        totalRuns: number;
        runningRuns: number;
        completedRuns: number;
        failedRuns: number;
        fallbackRuns: number;
        cancelledRuns: number;
        durations: number[];
        lastRunAt: string | null;
      }
    >();

    for (const run of runs) {
      const key = String(run.workflowType);
      const bucket = byTypeMap.get(key) ?? {
        workflowType: key,
        totalRuns: 0,
        runningRuns: 0,
        completedRuns: 0,
        failedRuns: 0,
        fallbackRuns: 0,
        cancelledRuns: 0,
        durations: [],
        lastRunAt: null,
      };
      bucket.totalRuns += 1;
      if (run.status === WorkflowExecutionStatus.RUNNING) {
        bucket.runningRuns += 1;
      } else if (run.status === WorkflowExecutionStatus.COMPLETED) {
        bucket.completedRuns += 1;
      } else if (
        run.status === WorkflowExecutionStatus.FAILED ||
        run.status === WorkflowExecutionStatus.TIMED_OUT ||
        run.status === WorkflowExecutionStatus.TERMINATED
      ) {
        bucket.failedRuns += 1;
      } else if (run.status === WorkflowExecutionStatus.FALLBACK_EXECUTED) {
        bucket.fallbackRuns += 1;
      } else if (run.status === WorkflowExecutionStatus.CANCELLED) {
        bucket.cancelledRuns += 1;
      }

      if (run.startedAt && run.completedAt) {
        const startMs = new Date(run.startedAt).getTime();
        const endMs = new Date(run.completedAt).getTime();
        if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
          bucket.durations.push(endMs - startMs);
        }
      }
      if (!bucket.lastRunAt && run.startedAt) {
        bucket.lastRunAt = new Date(run.startedAt).toISOString();
      }
      byTypeMap.set(key, bucket);
    }

    const byWorkflowType = Array.from(byTypeMap.values()).map((b) => {
      const sorted = [...b.durations].sort((a, c) => a - c);
      const avgDurationMs =
        sorted.length > 0
          ? Math.round(sorted.reduce((sum, n) => sum + n, 0) / sorted.length)
          : null;
      const p95Idx =
        sorted.length > 0 ? Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95)) : -1;
      const p95DurationMs = p95Idx >= 0 ? sorted[p95Idx]! : null;
      const finished = b.completedRuns + b.failedRuns + b.fallbackRuns;
      const successRatePct =
        finished > 0
          ? Math.round(((b.completedRuns + b.fallbackRuns) / finished) * 100)
          : 100;

      return {
        workflowType: b.workflowType,
        totalRuns: b.totalRuns,
        runningRuns: b.runningRuns,
        completedRuns: b.completedRuns,
        failedRuns: b.failedRuns,
        fallbackRuns: b.fallbackRuns,
        cancelledRuns: b.cancelledRuns,
        successRatePct,
        avgDurationMs,
        p95DurationMs,
        lastRunAt: b.lastRunAt,
      };
    });

    const totalRuns = runs.length;
    const completedRuns = runs.filter(
      (r) => r.status === WorkflowExecutionStatus.COMPLETED,
    ).length;
    const fallbackRuns = runs.filter(
      (r) => r.status === WorkflowExecutionStatus.FALLBACK_EXECUTED,
    ).length;
    const failedRuns = runs.filter(
      (r) =>
        r.status === WorkflowExecutionStatus.FAILED ||
        r.status === WorkflowExecutionStatus.TIMED_OUT ||
        r.status === WorkflowExecutionStatus.TERMINATED,
    ).length;
    const runningRuns = runs.filter(
      (r) => r.status === WorkflowExecutionStatus.RUNNING,
    ).length;

    const allDurations = byTypeMap.size
      ? Array.from(byTypeMap.values()).flatMap((b) => b.durations)
      : [];
    const avgDurationMs =
      allDurations.length > 0
        ? Math.round(allDurations.reduce((s, d) => s + d, 0) / allDurations.length)
        : null;
    const finishedTotal = completedRuns + fallbackRuns + failedRuns;
    const overallSuccessRatePct =
      finishedTotal > 0
        ? Math.round(((completedRuns + fallbackRuns) / finishedTotal) * 100)
        : 100;

    return {
      totals: {
        totalCatalogWorkflows: WORKFLOW_CATALOG.filter(
          (c) => c.workflowType !== "CUSTOM_RULE",
        ).length,
        configuredPoliciesCount: policies.length,
        enabledPoliciesCount: policies.filter((p) => p.isEnabled).length,
        activeSchedulesCount: policies.filter(
          (p) => p.isEnabled && p.scheduleEnabled,
        ).length,
        customWorkflowsCount: customWorkflows.length,
        enabledCustomWorkflowsCount: customWorkflows.filter((c) => c.isEnabled)
          .length,
        totalRuns,
        runningRuns,
        completedRuns,
        fallbackRuns,
        failedRuns,
        overallSuccessRatePct,
        avgDurationMs,
      },
      byWorkflowType,
    };
  }

  async listCustomWorkflows(organizationId: string) {
    const delegate = (
      this.prismaService.raw as unknown as {
        organizationCustomWorkflow?: {
          findMany: (args: unknown) => Promise<Array<Record<string, any>>>;
        };
      }
    ).organizationCustomWorkflow;
    if (!delegate) return [];

    const rows = await delegate.findMany({
      where: { organizationId },
      orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
    });

    return rows.map((row) => ({
      id: String(row.id),
      organizationId: String(row.organizationId),
      code: String(row.code),
      name: String(row.name),
      description: row.description ? String(row.description) : null,
      category: String(row.category ?? "OPERATIONS"),
      isEnabled: Boolean(row.isEnabled),
      triggerType: String(row.triggerType ?? "MANUAL"),
      scheduleEnabled: Boolean(row.scheduleEnabled),
      cronExpression: row.cronExpression ? String(row.cronExpression) : null,
      intervalMinutes:
        typeof row.intervalMinutes === "number" ? row.intervalMinutes : null,
      timezone: String(row.timezone ?? "UTC"),
      temporalScheduleId: row.temporalScheduleId
        ? String(row.temporalScheduleId)
        : null,
      conditions: (row.conditions as Record<string, unknown> | null) ?? null,
      steps: Array.isArray(row.steps) ? row.steps : [],
      dedupeWindowSeconds:
        typeof row.dedupeWindowSeconds === "number"
          ? row.dedupeWindowSeconds
          : 300,
      lastTriggeredAt: row.lastTriggeredAt
        ? new Date(row.lastTriggeredAt).toISOString()
        : null,
      lastCompletedAt: row.lastCompletedAt
        ? new Date(row.lastCompletedAt).toISOString()
        : null,
      lastStatus: row.lastStatus ? String(row.lastStatus) : null,
      lastError: row.lastError ? String(row.lastError) : null,
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
      updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
    }));
  }

  private normalizeCustomWorkflowCode(name: string, explicitCode?: string) {
    const raw = (explicitCode?.trim() || name.trim())
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);
    return raw || `rule-${Date.now().toString(36)}`;
  }

  async createCustomWorkflow(
    organizationId: string,
    input: UpsertCustomWorkflowInput,
    actorUserId?: string,
  ) {
    if (!input.steps || input.steps.length === 0) {
      throw new BadRequestException(
        "Custom organization workflows must define at least one step.",
      );
    }
    if (
      input.scheduleEnabled &&
      !input.cronExpression &&
      !input.intervalMinutes
    ) {
      throw new BadRequestException(
        "A cronExpression or intervalMinutes value is required when scheduleEnabled is true.",
      );
    }

    const code = this.normalizeCustomWorkflowCode(input.name, input.code);
    const created =
      await this.prismaService.raw.organizationCustomWorkflow.create({
        data: {
          organizationId,
          code,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          category: input.category?.trim() || "OPERATIONS",
          isEnabled: input.isEnabled ?? true,
          triggerType: input.triggerType ?? (input.scheduleEnabled ? "SCHEDULE" : "MANUAL"),
          scheduleEnabled: Boolean(input.scheduleEnabled),
          cronExpression: input.cronExpression ?? null,
          intervalMinutes: input.intervalMinutes ?? null,
          timezone: input.timezone ?? "UTC",
          conditions: (input.conditions ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          steps: input.steps as unknown as Prisma.InputJsonValue,
          dedupeWindowSeconds: input.dedupeWindowSeconds ?? 300,
          updatedByUserId: actorUserId ?? null,
        },
      });

    const scheduleId = buildOrgCustomScheduleId(organizationId, created.id);
    const withSchedule =
      await this.prismaService.raw.organizationCustomWorkflow.update({
        where: { id: created.id },
        data: { temporalScheduleId: scheduleId },
      });

    const syncResult = await this.syncCustomWorkflowScheduleWithTemporal(
      withSchedule,
    );

    return {
      workflow: withSchedule,
      temporalSync: syncResult,
    };
  }

  async updateCustomWorkflow(
    organizationId: string,
    customWorkflowId: string,
    input: Partial<UpsertCustomWorkflowInput>,
    actorUserId?: string,
  ) {
    const existing =
      await this.prismaService.raw.organizationCustomWorkflow.findFirst({
        where: { id: customWorkflowId, organizationId },
      });
    if (!existing) {
      throw new NotFoundException(
        `Custom workflow (${customWorkflowId}) was not found.`,
      );
    }

    const scheduleEnabled =
      input.scheduleEnabled !== undefined
        ? input.scheduleEnabled
        : existing.scheduleEnabled;
    const cronExpression =
      input.cronExpression !== undefined
        ? input.cronExpression
        : existing.cronExpression;
    const intervalMinutes =
      input.intervalMinutes !== undefined
        ? input.intervalMinutes
        : existing.intervalMinutes;

    if (scheduleEnabled && !cronExpression && !intervalMinutes) {
      throw new BadRequestException(
        "A cronExpression or intervalMinutes value is required when scheduleEnabled is true.",
      );
    }

    if (input.steps !== undefined && input.steps.length === 0) {
      throw new BadRequestException(
        "Custom organization workflows must define at least one step.",
      );
    }

    const updated =
      await this.prismaService.raw.organizationCustomWorkflow.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.code !== undefined
            ? { code: this.normalizeCustomWorkflowCode(input.name ?? existing.name, input.code) }
            : {}),
          ...(input.description !== undefined
            ? { description: input.description?.trim() || null }
            : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.isEnabled !== undefined ? { isEnabled: input.isEnabled } : {}),
          ...(input.triggerType !== undefined
            ? { triggerType: input.triggerType }
            : {}),
          scheduleEnabled,
          cronExpression,
          intervalMinutes,
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
          ...(input.conditions !== undefined
            ? {
                conditions:
                  input.conditions === null
                    ? Prisma.JsonNull
                    : (input.conditions as unknown as Prisma.InputJsonValue),
              }
            : {}),
          ...(input.steps !== undefined
            ? { steps: input.steps as unknown as Prisma.InputJsonValue }
            : {}),
          ...(input.dedupeWindowSeconds !== undefined
            ? { dedupeWindowSeconds: input.dedupeWindowSeconds }
            : {}),
          temporalScheduleId:
            existing.temporalScheduleId ??
            buildOrgCustomScheduleId(organizationId, existing.id),
          updatedByUserId: actorUserId ?? null,
        },
      });

    const syncResult =
      await this.syncCustomWorkflowScheduleWithTemporal(updated);

    return {
      workflow: updated,
      temporalSync: syncResult,
    };
  }

  async deleteCustomWorkflow(organizationId: string, customWorkflowId: string) {
    const existing =
      await this.prismaService.raw.organizationCustomWorkflow.findFirst({
        where: { id: customWorkflowId, organizationId },
      });
    if (!existing) {
      throw new NotFoundException(
        `Custom workflow (${customWorkflowId}) was not found.`,
      );
    }

    const client = await this.connectionService.getClient();
    if (client && existing.temporalScheduleId) {
      try {
        await client.schedule.getHandle(existing.temporalScheduleId).delete();
      } catch {
        // Ignore missing schedule in Temporal
      }
    }

    await this.prismaService.raw.organizationCustomWorkflow.delete({
      where: { id: existing.id },
    });

    return {
      deleted: true,
      id: existing.id,
    };
  }

  async triggerCustomWorkflow(
    organizationId: string,
    customWorkflowId: string,
    actorUserId?: string,
    forceRun = false,
  ) {
    const workflow =
      await this.prismaService.raw.organizationCustomWorkflow.findFirst({
        where: { id: customWorkflowId, organizationId },
      });
    if (!workflow) {
      throw new NotFoundException(
        `Custom workflow (${customWorkflowId}) was not found.`,
      );
    }
    if (!workflow.isEnabled) {
      throw new ConflictException(
        `Custom workflow "${workflow.name}" is currently disabled.`,
      );
    }

    await this.prismaService.raw.organizationCustomWorkflow.update({
      where: { id: workflow.id },
      data: {
        lastTriggeredAt: new Date(),
        lastStatus: WorkflowExecutionStatus.RUNNING,
        lastError: null,
      },
    });

    return this.startOrganizationWorkflow<CustomRuleWorkflowInput>({
      organizationId,
      workflowType: "CUSTOM_RULE",
      entityType: "OrganizationCustomWorkflow",
      entityId: workflow.id,
      allowDuplicate: true,
      forceRun,
      triggeredByUserId: actorUserId ?? null,
      triggerSource: "CUSTOM_RULE_MANUAL",
      input: {
        organizationId,
        customWorkflowId: workflow.id,
        customCode: workflow.code,
        customName: workflow.name,
        triggerType: workflow.triggerType as CustomRuleTriggerType,
        conditions:
          (workflow.conditions as CustomRuleWorkflowConditions | null) ?? null,
        steps: (Array.isArray(workflow.steps)
          ? workflow.steps
          : []) as unknown as CustomRuleWorkflowStep[],
        dedupeWindowSeconds: workflow.dedupeWindowSeconds,
        triggeredByUserId: actorUserId ?? null,
        triggerSource: "CUSTOM_RULE_MANUAL",
      },
    });
  }

  async syncCustomWorkflowScheduleWithTemporal(workflow: {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    isEnabled: boolean;
    triggerType: string;
    scheduleEnabled: boolean;
    temporalScheduleId: string | null;
    cronExpression: string | null;
    intervalMinutes: number | null;
    timezone: string;
    conditions: unknown;
    steps: unknown;
    dedupeWindowSeconds: number;
  }) {
    const client = await this.connectionService.getClient();
    const scheduleId =
      workflow.temporalScheduleId ??
      buildOrgCustomScheduleId(workflow.organizationId, workflow.id);

    if (!client) {
      return {
        synced: false,
        reason: "TEMPORAL_OFFLINE",
        scheduleId,
      };
    }

    const paused = !workflow.isEnabled || !workflow.scheduleEnabled;
    const spec = {
      ...(workflow.cronExpression
        ? { cronExpressions: [workflow.cronExpression] }
        : {}),
      ...(workflow.intervalMinutes
        ? { intervals: [{ every: `${workflow.intervalMinutes}m` as const }] }
        : {}),
      timezone: workflow.timezone || "UTC",
    };

    const workflowArgs: CustomRuleWorkflowInput = {
      organizationId: workflow.organizationId,
      customWorkflowId: workflow.id,
      customCode: workflow.code,
      customName: workflow.name,
      triggerType: workflow.triggerType as CustomRuleTriggerType,
      conditions:
        (workflow.conditions as CustomRuleWorkflowConditions | null) ?? null,
      steps: (Array.isArray(workflow.steps)
        ? workflow.steps
        : []) as CustomRuleWorkflowStep[],
      dedupeWindowSeconds: workflow.dedupeWindowSeconds,
      triggerSource: "CUSTOM_RULE_SCHEDULE",
    };

    try {
      const handle = client.schedule.getHandle(scheduleId);
      await handle.describe();
      await handle.update((prev) => ({
        ...prev,
        spec,
        action: {
          type: "startWorkflow",
          workflowType: TEMPORAL_WORKFLOW_NAMES.CUSTOM_RULE,
          taskQueue: this.connectionService.getSettings().taskQueue,
          args: [workflowArgs],
        },
        policies: {
          overlap: ScheduleOverlapPolicy.SKIP,
        },
        state: {
          ...prev.state,
          paused,
        },
      }));
      return { synced: true, action: "UPDATED", scheduleId, paused };
    } catch (err) {
      if (!(err instanceof ScheduleNotFoundError)) {
        const msg = err instanceof Error ? err.message : String(err);
        return { synced: false, error: msg, scheduleId };
      }
      if (paused) {
        return { synced: true, action: "SKIPPED_PAUSED", scheduleId, paused };
      }
      try {
        await client.schedule.create({
          scheduleId,
          spec,
          action: {
            type: "startWorkflow",
            workflowType: TEMPORAL_WORKFLOW_NAMES.CUSTOM_RULE,
            taskQueue: this.connectionService.getSettings().taskQueue,
            args: [workflowArgs],
          },
          policies: {
            overlap: ScheduleOverlapPolicy.SKIP,
          },
          state: { paused },
        });
        return { synced: true, action: "CREATED", scheduleId, paused };
      } catch (createErr) {
        if (createErr instanceof ScheduleAlreadyRunning) {
          return { synced: true, action: "ALREADY_EXISTS", scheduleId, paused };
        }
        return {
          synced: false,
          error:
            createErr instanceof Error ? createErr.message : String(createErr),
          scheduleId,
        };
      }
    }
  }

  async getWorkflowOverview(organizationId: string) {
    const [policies, customWorkflows, metrics] = await Promise.all([
      this.listPolicies(organizationId),
      this.listCustomWorkflows(organizationId),
      this.getWorkflowMetrics(organizationId),
    ]);

    return {
      status: this.getGlobalStatus(),
      bundles: this.getProvisioningBundles(),
      policies,
      customWorkflows,
      metrics,
    };
  }

  async listRuns(organizationId: string, query: ListWorkflowRunsQuery) {
    const where: Prisma.OrganizationWorkflowRunWhereInput = {
      organizationId,
      ...(query.workflowType ? { workflowType: query.workflowType } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
    };

    const rows = await this.prismaService.raw.organizationWorkflowRun.findMany({
      where,
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > query.limit;
    const items = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

    return {
      items,
      nextCursor,
    };
  }

  async getRun(organizationId: string, workflowId: string) {
    const run = await this.prismaService.raw.organizationWorkflowRun.findFirst({
      where: {
        organizationId,
        workflowId,
      },
    });
    if (!run) {
      throw new NotFoundException(
        `Workflow run (${workflowId}) was not found in the active organization.`,
      );
    }

    let liveStatus: Record<string, unknown> | null = null;
    const client = await this.connectionService.getClient();
    if (client && run.status === WorkflowExecutionStatus.RUNNING) {
      try {
        const desc = await client.workflow.getHandle(workflowId).describe();
        liveStatus = {
          statusName: desc.status.name,
          runId: desc.runId,
          startTime: desc.startTime?.toISOString() ?? null,
          closeTime: desc.closeTime?.toISOString() ?? null,
          historyLength: desc.historyLength,
        };
      } catch {
        // Ignore if not found or archived in Temporal
      }
    }

    return {
      run,
      temporalExecution: liveStatus,
    };
  }

  // ==========================================
  // Programmatic Domain Helpers
  // ==========================================

  triggerExpiryScan(
    organizationId: string,
    triggerMode: "SCHEDULED" | "MANUAL" = "MANUAL",
    triggeredByUserId?: string | null,
  ) {
    return this.startOrganizationWorkflow<ExpiryScanWorkflowInput>({
      organizationId,
      workflowType: "EXPIRY_SCAN",
      entityType: "StockExpiryPolicy",
      entityId: organizationId,
      allowDuplicate: true,
      triggeredByUserId,
      triggerSource: triggerMode,
      input: {
        organizationId,
        triggerMode,
        triggeredByUserId,
      },
    });
  }

  triggerScheduledReport(
    organizationId: string,
    scheduleId?: string | null,
    triggerMode: "SCHEDULED" | "MANUAL" = "MANUAL",
    triggeredByUserId?: string | null,
  ) {
    return this.startOrganizationWorkflow<ScheduledReportWorkflowInput>({
      organizationId,
      workflowType: "SCHEDULED_REPORTS",
      entityType: "ReportSchedule",
      entityId: scheduleId ?? organizationId,
      allowDuplicate: true,
      triggeredByUserId,
      triggerSource: triggerMode,
      input: {
        organizationId,
        scheduleId: scheduleId ?? null,
        triggerMode,
        triggeredByUserId,
      },
    });
  }

  triggerOutboxDispatch(
    organizationId: string,
    batchSize = 25,
    triggeredByUserId?: string | null,
  ) {
    return this.startOrganizationWorkflow<CommunicationOutboxWorkflowInput>({
      organizationId,
      workflowType: "COMMUNICATION_OUTBOX",
      entityType: "CommunicationOutboxEvent",
      entityId: organizationId,
      allowDuplicate: true,
      triggeredByUserId,
      input: {
        organizationId,
        batchSize,
        triggeredByUserId,
      },
    });
  }

  startOrderFulfillmentWorkflow(input: OrderFulfillmentWorkflowInput) {
    return this.startOrganizationWorkflow<OrderFulfillmentWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "ORDER_FULFILLMENT",
      entityType: "Order",
      entityId: input.orderId,
      workflowId: buildOrgWorkflowId(
        input.organizationId,
        "ORDER_FULFILLMENT",
        input.orderId,
      ),
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  signalOrderPaymentConfirmed(
    organizationId: string,
    orderId: string,
    payload: { paymentMethod?: string; amountCents?: number } = {},
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "ORDER_FULFILLMENT", orderId),
      "orderPaymentConfirmed",
      payload,
    );
  }

  signalOrderFulfillmentUpdated(
    organizationId: string,
    orderId: string,
    status: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "ORDER_FULFILLMENT", orderId),
      "fulfillmentUpdated",
      { status },
    );
  }

  cancelOrderFulfillmentWorkflow(
    organizationId: string,
    orderId: string,
    reason?: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "ORDER_FULFILLMENT", orderId),
      "cancelOrderWorkflow",
      { reason },
    );
  }

  startProcurementWorkflow(input: ProcurementLifecycleWorkflowInput) {
    return this.startOrganizationWorkflow<ProcurementLifecycleWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "PROCUREMENT_LIFECYCLE",
      entityType: "PurchaseOrder",
      entityId: input.purchaseOrderId,
      workflowId: buildOrgWorkflowId(
        input.organizationId,
        "PROCUREMENT_LIFECYCLE",
        input.purchaseOrderId,
      ),
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  signalProcurementReceived(
    organizationId: string,
    purchaseOrderId: string,
    receiptId?: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(
        organizationId,
        "PROCUREMENT_LIFECYCLE",
        purchaseOrderId,
      ),
      "goodsReceived",
      { receiptId },
    );
  }

  cancelProcurementWorkflow(
    organizationId: string,
    purchaseOrderId: string,
    reason?: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(
        organizationId,
        "PROCUREMENT_LIFECYCLE",
        purchaseOrderId,
      ),
      "cancelProcurementWorkflow",
      { reason },
    );
  }

  startProductionBatchWorkflow(input: ProductionBatchWorkflowInput) {
    return this.startOrganizationWorkflow<ProductionBatchWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "PRODUCTION_BATCH",
      entityType: "ProductionBatch",
      entityId: input.batchId,
      workflowId: buildOrgWorkflowId(
        input.organizationId,
        "PRODUCTION_BATCH",
        input.batchId,
      ),
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  signalProductionOperationCompleted(
    organizationId: string,
    batchId: string,
    operationId: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "PRODUCTION_BATCH", batchId),
      "operationCompleted",
      { operationId },
    );
  }

  signalProductionQcPassed(organizationId: string, batchId: string) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "PRODUCTION_BATCH", batchId),
      "qcPassed",
    );
  }

  signalProductionBatchCompleted(organizationId: string, batchId: string) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "PRODUCTION_BATCH", batchId),
      "batchCompleted",
    );
  }

  cancelProductionBatchWorkflow(
    organizationId: string,
    batchId: string,
    reason?: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "PRODUCTION_BATCH", batchId),
      "cancelProductionWorkflow",
      { reason },
    );
  }

  startBillingLifecycleWorkflow(input: BillingLifecycleWorkflowInput) {
    return this.startOrganizationWorkflow<BillingLifecycleWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "BILLING_LIFECYCLE",
      entityType: "OrganizationSubscription",
      entityId: input.subscriptionId ?? input.organizationId,
      allowDuplicate: true,
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  signalBillingPaymentReceived(
    organizationId: string,
    subscriptionOrInvoiceId: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(
        organizationId,
        "BILLING_LIFECYCLE",
        subscriptionOrInvoiceId,
      ),
      "paymentReceived",
    );
  }

  startOrganizationOnboardingWorkflow(input: OrganizationOnboardingWorkflowInput) {
    return this.startOrganizationWorkflow<OrganizationOnboardingWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "ORGANIZATION_ONBOARDING",
      entityType: "Organization",
      entityId: input.organizationId,
      workflowId: buildOrgWorkflowId(
        input.organizationId,
        "ORGANIZATION_ONBOARDING",
        input.organizationId,
      ),
      triggeredByUserId: input.triggeredByUserId ?? input.ownerUserId,
      input,
    });
  }

  startStaffShiftAutomationWorkflow(input: StaffShiftAutomationWorkflowInput) {
    return this.startOrganizationWorkflow<StaffShiftAutomationWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "STAFF_SHIFT_AUTOMATION",
      entityType: "StaffShift",
      entityId: input.shiftId ?? input.organizationId,
      allowDuplicate: true,
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  startWorkItemSlaWorkflow(input: WorkItemSlaWorkflowInput) {
    return this.startOrganizationWorkflow<WorkItemSlaWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "WORK_ITEM_SLA",
      entityType: "WorkItem",
      entityId: input.workItemId ?? input.organizationId,
      workflowId: input.workItemId
        ? buildOrgWorkflowId(
            input.organizationId,
            "WORK_ITEM_SLA",
            input.workItemId,
          )
        : undefined,
      allowDuplicate: !input.workItemId,
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  signalWorkItemCompleted(organizationId: string, workItemId: string) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "WORK_ITEM_SLA", workItemId),
      "workItemCompleted",
    );
  }

  startApprovalEscalationWorkflow(input: ApprovalEscalationWorkflowInput) {
    const entityKey =
      input.entityType && input.entityId
        ? `${input.entityType}:${input.entityId}`
        : input.organizationId;
    return this.startOrganizationWorkflow<ApprovalEscalationWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "APPROVAL_ESCALATION",
      entityType: input.entityType ?? "ManagerApproval",
      entityId: input.entityId ?? input.organizationId,
      workflowId:
        input.entityType && input.entityId
          ? buildOrgWorkflowId(
              input.organizationId,
              "APPROVAL_ESCALATION",
              entityKey,
            )
          : undefined,
      allowDuplicate: !(input.entityType && input.entityId),
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  signalApprovalResolved(
    organizationId: string,
    entityType: ApprovalEscalationEntityType,
    entityId: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(
        organizationId,
        "APPROVAL_ESCALATION",
        `${entityType}:${entityId}`,
      ),
      "approvalResolved",
    );
  }

  startCrmSyncWorkflow(input: CrmSyncWorkflowInput) {
    return this.startOrganizationWorkflow<CrmSyncWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "CRM_SYNC",
      entityType: "CrmConnection",
      entityId: input.webhookEventId ?? input.organizationId,
      allowDuplicate: true,
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  startPreorderProductionWorkflow(input: PreorderProductionWorkflowInput) {
    return this.startOrganizationWorkflow<PreorderProductionWorkflowInput>({
      organizationId: input.organizationId,
      workflowType: "PREORDER_PRODUCTION",
      entityType: "Order",
      entityId: input.orderId,
      workflowId: buildOrgWorkflowId(
        input.organizationId,
        "PREORDER_PRODUCTION",
        input.orderId,
      ),
      triggeredByUserId: input.triggeredByUserId,
      input,
    });
  }

  signalPreorderMaterialsRestocked(
    organizationId: string,
    orderId: string,
    payload: { restockedItemIds?: string[]; notes?: string } = {},
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "PREORDER_PRODUCTION", orderId),
      "materialsRestocked",
      payload,
    );
  }

  signalPreorderScheduleUpdated(
    organizationId: string,
    orderId: string,
    payload: {
      batchIds?: string[];
      workItemIds?: string[];
      assignedShiftIds?: string[];
      assignedStaffIds?: string[];
    },
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "PREORDER_PRODUCTION", orderId),
      "scheduleUpdated",
      payload,
    );
  }

  signalPreorderProductionCompleted(
    organizationId: string,
    orderId: string,
    payload: { batchId?: string } = {},
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "PREORDER_PRODUCTION", orderId),
      "productionCompleted",
      payload,
    );
  }

  cancelPreorderProductionWorkflow(
    organizationId: string,
    orderId: string,
    reason?: string,
  ) {
    return this.signalOrganizationWorkflow(
      organizationId,
      buildOrgWorkflowId(organizationId, "PREORDER_PRODUCTION", orderId),
      "cancelPreorderWorkflow",
      { reason },
    );
  }

  async queryPreorderWorkflowState(
    organizationId: string,
    orderId: string,
  ): Promise<PreorderWorkflowState | null> {
    const workflowId = buildOrgWorkflowId(
      organizationId,
      "PREORDER_PRODUCTION",
      orderId,
    );
    const client = await this.connectionService.getClient();
    if (!client) {
      return null;
    }
    try {
      const handle = client.workflow.getHandle(workflowId);
      return await handle.query<PreorderWorkflowState>("getPreorderWorkflowState");
    } catch {
      return null;
    }
  }
}
