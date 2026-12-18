import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  McpActionStatus,
  McpExecutionMode,
  OrganizationContext,
  type Prisma,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { McpPolicyService } from "./mcp-policy.service.js";
import { McpToolsService } from "./mcp-tools.service.js";
import type {
  CallMcpToolInput,
  ListMcpActionsQuery,
  PublishMcpDraftInput,
  ReviewMcpDraftInput,
  UndoMcpActionInput,
} from "./mcp.types.js";

function generateActionNumber(prefix = "MCP"): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

@Injectable()
export class McpService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(McpPolicyService) private readonly policyService: McpPolicyService,
    @Inject(McpToolsService) private readonly toolsService: McpToolsService,
  ) {}

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId() ?? null;
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new ForbiddenException("Organization context mismatch.");
    }
    return tenant.organizationId;
  }

  private auditActorUserId(tenant: AuthenticatedOrganization): string | null {
    if (
      tenant.isServicePrincipal ||
      !tenant.userId ||
      tenant.userId.startsWith("service:") ||
      tenant.userId.startsWith("device:")
    ) {
      return null;
    }
    return tenant.userId;
  }

  private async recordAudit(params: {
    organizationId: string;
    tenant: AuthenticatedOrganization;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }) {
    try {
      await this.prismaService.raw.auditLog.create({
        data: {
          organizationId: params.organizationId,
          actorUserId: this.auditActorUserId(params.tenant),
          action: params.action,
          resourceType: params.resourceType,
          resourceId: params.resourceId ?? null,
          metadata: {
            authMethod: params.tenant.authMethod ?? null,
            oauthClientId: params.tenant.oauthClientId ?? null,
            clientId: params.tenant.clientId ?? null,
            patId: params.tenant.patId ?? null,
            isServicePrincipal: Boolean(params.tenant.isServicePrincipal),
            ...(params.metadata ?? {}),
          } as Prisma.InputJsonValue,
          ipAddress: params.ipAddress ?? null,
        },
      });
    } catch {
      // Non-fatal
    }
  }

  async listTools(tenant: AuthenticatedOrganization) {
    const effective = await this.policyService.resolveEffectivePolicy(tenant);
    const definitions = this.toolsService.getAllDefinitions();

    const visibleTools = definitions
      .map((tool) => {
        const evalResult = this.policyService.evaluateToolPermissionAndPolicy(
          tenant,
          effective,
          tool,
        );
        return { tool, evalResult };
      })
      .filter(({ evalResult }) => evalResult.allowed)
      .map(({ tool, evalResult }) => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        category: tool.category,
        isMutation: tool.isMutation,
        reversible: tool.reversible,
        inputSchema: tool.inputJsonSchema,
        policyBehavior: !tool.isMutation
          ? "READ_ONLY"
          : evalResult.willStageDraft
            ? "DRAFT_STAGE_REQUIRED"
            : "DIRECT_OR_DRAFT",
      }));

    return {
      organizationId: tenant.organizationId,
      effectiveExecutionMode: effective.executionMode,
      effectiveDraftOnly: effective.effectiveDraftOnly,
      maxBatchSize: effective.maxBatchSize,
      tools: visibleTools,
    };
  }

  async getCallerPolicySummary(tenant: AuthenticatedOrganization) {
    const [organizationPolicy, effectivePolicy] = await Promise.all([
      this.policyService.getSecurityPolicy(tenant),
      this.policyService.resolveEffectivePolicy(tenant),
    ]);
    return {
      organizationId: tenant.organizationId,
      principal: {
        userId: tenant.userId,
        role: tenant.role,
        authMethod: tenant.authMethod ?? "COOKIE_SESSION",
        clientId: tenant.clientId ?? null,
        oauthClientId: tenant.oauthClientId ?? null,
        patId: tenant.patId ?? null,
        isServicePrincipal: Boolean(tenant.isServicePrincipal),
        grantedScopes: tenant.grantedScopes ?? null,
      },
      organizationPolicy,
      effectivePolicy,
    };
  }

  async callTool(
    tenant: AuthenticatedOrganization,
    toolName: string,
    input: CallMcpToolInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const tool = this.toolsService.getDefinition(toolName);
    if (!tool) {
      throw new NotFoundException(`Unknown MCP tool "${toolName}".`);
    }

    const effective = await this.policyService.resolveEffectivePolicy(tenant);
    const policyEval = this.policyService.evaluateToolPermissionAndPolicy(
      tenant,
      effective,
      tool,
    );

    if (!policyEval.allowed) {
      throw new ForbiddenException({
        code: policyEval.denyCode ?? "MCP_TOOL_DENIED",
        message: policyEval.denyReason ?? `MCP tool "${toolName}" is not permitted.`,
      });
    }

    const parsedArgs = tool.parseArgs(input.arguments ?? {});

    if (tool.checkBatchSize) {
      const batchCount = tool.checkBatchSize(parsedArgs);
      if (batchCount > effective.maxBatchSize) {
        throw new BadRequestException({
          code: "MCP_BATCH_LIMIT_EXCEEDED",
          message: `Batch size (${batchCount}) exceeds effective MCP limit (${effective.maxBatchSize}).`,
        });
      }
    }

    // Handle read-only governance tool mcp_get_policy
    if (tool.name === "mcp_get_policy") {
      const result = await this.getCallerPolicySummary(tenant);
      if (effective.logReadTools) {
        await this.prismaService.raw.mcpActionRecord.create({
          data: {
            organizationId,
            actionNumber: generateActionNumber("MCP"),
            toolName: tool.name,
            category: tool.category,
            isMutation: false,
            status: McpActionStatus.EXECUTED,
            executionMode: effective.executionMode,
            authMethod: tenant.authMethod ?? "COOKIE_SESSION",
            actorUserId: this.auditActorUserId(tenant),
            oauthClientId: tenant.oauthClientId ?? null,
            clientId: tenant.clientId ?? null,
            patId: tenant.patId ?? null,
            isServicePrincipal: Boolean(tenant.isServicePrincipal),
            inputArgs: parsedArgs as Prisma.InputJsonValue,
            resultSummary: {
              executionMode: effective.executionMode,
              effectiveDraftOnly: effective.effectiveDraftOnly,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });
      }
      return {
        outcome: "EXECUTED",
        toolName: tool.name,
        result,
      };
    }

    // Handle read-only governance tool mcp_list_actions
    if (tool.name === "mcp_list_actions") {
      const result = await this.listActions(
        tenant,
        parsedArgs as unknown as ListMcpActionsQuery,
      );
      if (effective.logReadTools) {
        await this.prismaService.raw.mcpActionRecord.create({
          data: {
            organizationId,
            actionNumber: generateActionNumber("MCP"),
            toolName: tool.name,
            category: tool.category,
            isMutation: false,
            status: McpActionStatus.EXECUTED,
            executionMode: effective.executionMode,
            authMethod: tenant.authMethod ?? "COOKIE_SESSION",
            actorUserId: this.auditActorUserId(tenant),
            oauthClientId: tenant.oauthClientId ?? null,
            clientId: tenant.clientId ?? null,
            patId: tenant.patId ?? null,
            isServicePrincipal: Boolean(tenant.isServicePrincipal),
            inputArgs: parsedArgs as Prisma.InputJsonValue,
            resultSummary: {
              returnedCount: result.items.length,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });
      }
      return {
        outcome: "EXECUTED",
        toolName: tool.name,
        result,
      };
    }

    // Handle read-only governance tool mcp_get_action
    if (tool.name === "mcp_get_action") {
      const result = await this.getAction(tenant, String(parsedArgs.actionId));
      if (effective.logReadTools) {
        await this.prismaService.raw.mcpActionRecord.create({
          data: {
            organizationId,
            actionNumber: generateActionNumber("MCP"),
            toolName: tool.name,
            category: tool.category,
            isMutation: false,
            status: McpActionStatus.EXECUTED,
            executionMode: effective.executionMode,
            authMethod: tenant.authMethod ?? "COOKIE_SESSION",
            actorUserId: this.auditActorUserId(tenant),
            oauthClientId: tenant.oauthClientId ?? null,
            clientId: tenant.clientId ?? null,
            patId: tenant.patId ?? null,
            isServicePrincipal: Boolean(tenant.isServicePrincipal),
            inputArgs: parsedArgs as Prisma.InputJsonValue,
            resultSummary: {
              actionId: result.id,
              status: result.status,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });
      }
      return {
        outcome: "EXECUTED",
        toolName: tool.name,
        result,
      };
    }

    // Read-only domain tools
    if (!tool.isMutation) {
      const execResult = await tool.execute(tenant, parsedArgs, ipAddress);
      if (effective.logReadTools) {
        await this.prismaService.raw.mcpActionRecord.create({
          data: {
            organizationId,
            actionNumber: generateActionNumber("MCP"),
            toolName: tool.name,
            category: tool.category,
            isMutation: false,
            status: McpActionStatus.EXECUTED,
            executionMode: effective.executionMode,
            authMethod: tenant.authMethod ?? "COOKIE_SESSION",
            actorUserId: this.auditActorUserId(tenant),
            oauthClientId: tenant.oauthClientId ?? null,
            clientId: tenant.clientId ?? null,
            patId: tenant.patId ?? null,
            isServicePrincipal: Boolean(tenant.isServicePrincipal),
            inputArgs: parsedArgs as Prisma.InputJsonValue,
            resultSummary: execResult.resultSummary as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });
      }
      return {
        outcome: "EXECUTED",
        toolName: tool.name,
        result: execResult.resultSummary,
      };
    }

    // Handle meta-tool mcp_undo_action
    if (tool.name === "mcp_undo_action") {
      if (
        policyEval.willStageDraft &&
        effective.requireHumanApprovalForUndo &&
        input.mode !== "DIRECT"
      ) {
        const previewSummary = await tool.preview(tenant, parsedArgs);
        const expiresAt = new Date(
          Date.now() + effective.draftTtlHours * 3_600_000,
        );
        const draft = await this.prismaService.raw.mcpActionRecord.create({
          data: {
            organizationId,
            actionNumber: generateActionNumber("MCPD"),
            toolName: tool.name,
            category: tool.category,
            isMutation: true,
            status: McpActionStatus.PENDING_APPROVAL,
            executionMode: McpExecutionMode.APPROVAL_REQUIRED,
            authMethod: tenant.authMethod ?? "COOKIE_SESSION",
            actorUserId: this.auditActorUserId(tenant),
            oauthClientId: tenant.oauthClientId ?? null,
            clientId: tenant.clientId ?? null,
            patId: tenant.patId ?? null,
            isServicePrincipal: Boolean(tenant.isServicePrincipal),
            inputArgs: parsedArgs as Prisma.InputJsonValue,
            previewSummary: previewSummary as Prisma.InputJsonValue,
            targetEntityType: "McpActionRecord",
            targetEntityId: String(parsedArgs.actionId),
            targetEntityIds: [String(parsedArgs.actionId)],
            expiresAt,
            ipAddress: ipAddress ?? null,
          },
        });
        await this.recordAudit({
          organizationId,
          tenant,
          action: "mcp.draft_staged",
          resourceType: "McpActionRecord",
          resourceId: draft.id,
          metadata: { toolName: tool.name, status: draft.status },
          ipAddress,
        });
        return {
          outcome: "STAGED_DRAFT",
          action: draft,
          preview: previewSummary,
        };
      }

      const undoRes = await this.undoAction(
        tenant,
        String(parsedArgs.actionId),
        {
          reason:
            (parsedArgs.reason as string | null | undefined) ?? undefined,
          force: (parsedArgs.force as boolean | undefined) ?? false,
        },
        ipAddress,
      );
      return {
        outcome: "UNDONE",
        toolName: tool.name,
        ...undoRes,
      };
    }

    // Mutating domain tools
    const requestedDraft = input.mode === "DRAFT";
    const mustStageDraft = policyEval.willStageDraft || requestedDraft;

    if (input.mode === "DIRECT" && policyEval.willStageDraft) {
      throw new ForbiddenException({
        code: "DRAFT_ONLY_ENFORCED",
        message: `Caller policy requires staging "${tool.name}" as a draft for approval/publishing rather than direct execution.`,
      });
    }

    if (mustStageDraft) {
      const previewSummary = await tool.preview(tenant, parsedArgs);
      const status =
        effective.effectiveDraftOnly && !effective.requireHumanApprovalForPublish
          ? McpActionStatus.DRAFT
          : McpActionStatus.PENDING_APPROVAL;
      const expiresAt = new Date(
        Date.now() + effective.draftTtlHours * 3_600_000,
      );

      const staged = await this.prismaService.raw.mcpActionRecord.create({
        data: {
          organizationId,
          actionNumber: generateActionNumber("MCPD"),
          toolName: tool.name,
          category: tool.category,
          isMutation: true,
          status,
          executionMode: effective.effectiveDraftOnly
            ? McpExecutionMode.DRAFT_ONLY
            : McpExecutionMode.APPROVAL_REQUIRED,
          authMethod: tenant.authMethod ?? "COOKIE_SESSION",
          actorUserId: this.auditActorUserId(tenant),
          oauthClientId: tenant.oauthClientId ?? null,
          clientId: tenant.clientId ?? null,
          patId: tenant.patId ?? null,
          isServicePrincipal: Boolean(tenant.isServicePrincipal),
          inputArgs: parsedArgs as Prisma.InputJsonValue,
          previewSummary: {
            ...previewSummary,
            ...(input.note ? { agentNote: input.note } : {}),
          } as Prisma.InputJsonValue,
          targetEntityType:
            (previewSummary.targetEntityType as string | undefined) ?? null,
          targetEntityId:
            (previewSummary.targetEntityId as string | undefined) ?? null,
          expiresAt,
          ipAddress: ipAddress ?? null,
        },
      });

      await this.recordAudit({
        organizationId,
        tenant,
        action: "mcp.draft_staged",
        resourceType: "McpActionRecord",
        resourceId: staged.id,
        metadata: {
          actionNumber: staged.actionNumber,
          toolName: tool.name,
          status: staged.status,
        },
        ipAddress,
      });

      return {
        outcome: "STAGED_DRAFT",
        action: staged,
        preview: previewSummary,
      };
    }

    // Direct execution path
    const execResult = await tool.execute(tenant, parsedArgs, ipAddress);
    const recorded = await this.prismaService.raw.mcpActionRecord.create({
      data: {
        organizationId,
        actionNumber: generateActionNumber("MCP"),
        toolName: tool.name,
        category: tool.category,
        isMutation: true,
        status: McpActionStatus.EXECUTED,
        executionMode: McpExecutionMode.DIRECT_ALLOWED,
        authMethod: tenant.authMethod ?? "COOKIE_SESSION",
        actorUserId: this.auditActorUserId(tenant),
        oauthClientId: tenant.oauthClientId ?? null,
        clientId: tenant.clientId ?? null,
        patId: tenant.patId ?? null,
        isServicePrincipal: Boolean(tenant.isServicePrincipal),
        inputArgs: parsedArgs as Prisma.InputJsonValue,
        resultSummary: execResult.resultSummary as Prisma.InputJsonValue,
        targetEntityType: execResult.targetEntityType ?? null,
        targetEntityId: execResult.targetEntityId ?? null,
        targetEntityIds: execResult.targetEntityIds ?? [],
        beforeSnapshot: execResult.beforeSnapshot
          ? (execResult.beforeSnapshot as Prisma.InputJsonValue)
          : undefined,
        afterSnapshot: execResult.afterSnapshot
          ? (execResult.afterSnapshot as Prisma.InputJsonValue)
          : undefined,
        rollbackStrategy: execResult.rollbackStrategy ?? null,
        ipAddress: ipAddress ?? null,
      },
    });

    await this.recordAudit({
      organizationId,
      tenant,
      action: "mcp.tool_executed",
      resourceType: "McpActionRecord",
      resourceId: recorded.id,
      metadata: {
        actionNumber: recorded.actionNumber,
        toolName: tool.name,
        targetEntityType: recorded.targetEntityType,
        targetEntityId: recorded.targetEntityId,
        reversible: Boolean(recorded.rollbackStrategy),
      },
      ipAddress,
    });

    return {
      outcome: "EXECUTED",
      action: recorded,
      result: execResult.resultSummary,
    };
  }

  async listActions(
    tenant: AuthenticatedOrganization,
    query: ListMcpActionsQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const rows = await this.prismaService.raw.mcpActionRecord.findMany({
      where: {
        organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.toolName ? { toolName: query.toolName } : {}),
        ...(query.oauthClientId ? { oauthClientId: query.oauthClientId } : {}),
        ...(query.patId ? { patId: query.patId } : {}),
        ...(query.onlyUndoable
          ? {
              status: { in: [McpActionStatus.EXECUTED, McpActionStatus.PUBLISHED] },
              rollbackStrategy: { not: null },
              undoneByActionId: null,
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  async getAction(tenant: AuthenticatedOrganization, actionId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const record = await this.prismaService.raw.mcpActionRecord.findFirst({
      where: { id: actionId, organizationId },
    });
    if (!record) {
      throw new NotFoundException("MCP action record was not found.");
    }
    return record;
  }

  async reviewDraftAction(
    tenant: AuthenticatedOrganization,
    actionId: string,
    input: ReviewMcpDraftInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const record = await this.prismaService.raw.mcpActionRecord.findFirst({
      where: { id: actionId, organizationId },
    });
    if (!record) {
      throw new NotFoundException("MCP draft action was not found.");
    }
    if (
      record.status !== McpActionStatus.DRAFT &&
      record.status !== McpActionStatus.PENDING_APPROVAL
    ) {
      throw new BadRequestException(
        `Cannot review MCP action in status "${record.status}".`,
      );
    }

    if (!input.approve) {
      const rejected = await this.prismaService.raw.mcpActionRecord.update({
        where: { id: record.id },
        data: {
          status: McpActionStatus.REJECTED,
          reviewedByUserId: tenant.userId,
          reviewedAt: new Date(),
          reviewNote: input.note ?? null,
        },
      });
      await this.recordAudit({
        organizationId,
        tenant,
        action: "mcp.draft_rejected",
        resourceType: "McpActionRecord",
        resourceId: rejected.id,
        metadata: { toolName: rejected.toolName, note: input.note ?? null },
        ipAddress,
      });
      return { action: rejected };
    }

    const approved = await this.prismaService.raw.mcpActionRecord.update({
      where: { id: record.id },
      data: {
        status: McpActionStatus.APPROVED,
        reviewedByUserId: tenant.userId,
        reviewedAt: new Date(),
        reviewNote: input.note ?? null,
      },
    });

    if (input.publishNow) {
      return this.publishDraftAction(
        tenant,
        approved.id,
        { note: input.note },
        ipAddress,
      );
    }

    await this.recordAudit({
      organizationId,
      tenant,
      action: "mcp.draft_approved",
      resourceType: "McpActionRecord",
      resourceId: approved.id,
      metadata: { toolName: approved.toolName },
      ipAddress,
    });

    return { action: approved };
  }

  async publishDraftAction(
    tenant: AuthenticatedOrganization,
    actionId: string,
    input: PublishMcpDraftInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const record = await this.prismaService.raw.mcpActionRecord.findFirst({
      where: { id: actionId, organizationId },
    });
    if (!record) {
      throw new NotFoundException("MCP draft action was not found.");
    }
    if (
      record.status !== McpActionStatus.DRAFT &&
      record.status !== McpActionStatus.PENDING_APPROVAL &&
      record.status !== McpActionStatus.APPROVED
    ) {
      throw new BadRequestException(
        `Cannot publish MCP action in status "${record.status}".`,
      );
    }
    if (record.expiresAt && record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException(
        "Staged MCP draft has expired. Ask the agent to generate a fresh proposal.",
      );
    }

    const tool = this.toolsService.getDefinition(record.toolName);
    if (!tool) {
      throw new NotFoundException(`Unknown tool "${record.toolName}".`);
    }

    if (
      !hasOrganizationPermission(
        tenant.role,
        tool.requiredPermissions,
        tenant.grantedScopes,
      )
    ) {
      throw new ForbiddenException(
        `Insufficient domain permissions to publish "${tool.name}".`,
      );
    }

    const args = tool.parseArgs(record.inputArgs);

    try {
      if (tool.name === "mcp_undo_action") {
        const undoRes = await this.undoAction(
          tenant,
          String(args.actionId),
          {
            reason: (args.reason as string | null | undefined) ?? input.note,
            force: (args.force as boolean | undefined) ?? false,
          },
          ipAddress,
        );
        const published = await this.prismaService.raw.mcpActionRecord.update({
          where: { id: record.id },
          data: {
            status: McpActionStatus.PUBLISHED,
            publishedByUserId: tenant.userId,
            publishedAt: new Date(),
            resultSummary: undoRes as Prisma.InputJsonValue,
          },
        });
        return { action: published, result: undoRes };
      }

      const execResult = await tool.execute(tenant, args, ipAddress);
      const published = await this.prismaService.raw.mcpActionRecord.update({
        where: { id: record.id },
        data: {
          status: McpActionStatus.PUBLISHED,
          reviewedByUserId: record.reviewedByUserId ?? tenant.userId,
          reviewedAt: record.reviewedAt ?? new Date(),
          publishedByUserId: tenant.userId,
          publishedAt: new Date(),
          ...(input.note ? { reviewNote: input.note } : {}),
          resultSummary: execResult.resultSummary as Prisma.InputJsonValue,
          targetEntityType: execResult.targetEntityType ?? record.targetEntityType,
          targetEntityId: execResult.targetEntityId ?? record.targetEntityId,
          targetEntityIds: execResult.targetEntityIds ?? [],
          beforeSnapshot: execResult.beforeSnapshot
            ? (execResult.beforeSnapshot as Prisma.InputJsonValue)
            : undefined,
          afterSnapshot: execResult.afterSnapshot
            ? (execResult.afterSnapshot as Prisma.InputJsonValue)
            : undefined,
          rollbackStrategy: execResult.rollbackStrategy ?? null,
        },
      });

      await this.recordAudit({
        organizationId,
        tenant,
        action: "mcp.draft_published",
        resourceType: "McpActionRecord",
        resourceId: published.id,
        metadata: {
          actionNumber: published.actionNumber,
          toolName: published.toolName,
          targetEntityType: published.targetEntityType,
          targetEntityId: published.targetEntityId,
        },
        ipAddress,
      });

      return {
        action: published,
        result: execResult.resultSummary,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.prismaService.raw.mcpActionRecord.update({
        where: { id: record.id },
        data: {
          status: McpActionStatus.FAILED,
          errorMessage: msg,
        },
      });
      throw err;
    }
  }

  async undoAction(
    tenant: AuthenticatedOrganization,
    actionId: string,
    input: UndoMcpActionInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const target = await tx.mcpActionRecord.findFirst({
        where: { id: actionId, organizationId },
      });
      if (!target) {
        throw new NotFoundException("MCP action record was not found.");
      }
      if (target.undoneByActionId || target.status === McpActionStatus.UNDONE) {
        throw new ConflictException(
          `MCP action ${target.actionNumber} has already been undone.`,
        );
      }
      if (
        target.status !== McpActionStatus.EXECUTED &&
        target.status !== McpActionStatus.PUBLISHED
      ) {
        throw new BadRequestException(
          `Only EXECUTED or PUBLISHED actions can be undone (current status: "${target.status}").`,
        );
      }
      if (!target.rollbackStrategy) {
        throw new BadRequestException(
          `Action ${target.actionNumber} ("${target.toolName}") is not reversible.`,
        );
      }

      if (input.force) {
        const canConfigure = hasOrganizationPermission(
          tenant.role,
          { mcp: ["configure"] },
          tenant.grantedScopes,
        );
        if (!canConfigure) {
          throw new ForbiddenException(
            "Forcing an undo across downstream state changes requires mcp:configure permission.",
          );
        }
      }

      const rollbackResult = await this.toolsService.executeRollbackTx(
        tx,
        tenant,
        {
          organizationId,
          actionId: target.id,
          rollbackStrategy: target.rollbackStrategy,
          beforeSnapshot:
            (target.beforeSnapshot as Record<string, unknown> | null) ?? null,
          afterSnapshot:
            (target.afterSnapshot as Record<string, unknown> | null) ?? null,
          force: input.force,
          reason: input.reason,
        },
      );

      const now = new Date();
      const compensatingAction = await tx.mcpActionRecord.create({
        data: {
          organizationId,
          actionNumber: generateActionNumber("MCPU"),
          toolName: "mcp_undo_action",
          category: "MCP_GOVERNANCE",
          isMutation: true,
          status: McpActionStatus.EXECUTED,
          executionMode: McpExecutionMode.DIRECT_ALLOWED,
          authMethod: tenant.authMethod ?? "COOKIE_SESSION",
          actorUserId: this.auditActorUserId(tenant),
          oauthClientId: tenant.oauthClientId ?? null,
          clientId: tenant.clientId ?? null,
          patId: tenant.patId ?? null,
          isServicePrincipal: Boolean(tenant.isServicePrincipal),
          inputArgs: {
            actionId: target.id,
            reason: input.reason ?? null,
            force: Boolean(input.force),
          } as Prisma.InputJsonValue,
          resultSummary: rollbackResult as Prisma.InputJsonValue,
          targetEntityType: target.targetEntityType,
          targetEntityId: target.targetEntityId,
          targetEntityIds: target.targetEntityIds,
          parentActionId: target.id,
          ipAddress: ipAddress ?? null,
        },
      });

      const updatedTarget = await tx.mcpActionRecord.update({
        where: { id: target.id },
        data: {
          status: McpActionStatus.UNDONE,
          undoneByActionId: compensatingAction.id,
          undoneByUserId: tenant.userId,
          undoneAt: now,
          undoReason: input.reason ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "mcp.action_undone",
          resourceType: "McpActionRecord",
          resourceId: target.id,
          metadata: {
            originalActionNumber: target.actionNumber,
            originalToolName: target.toolName,
            compensatingActionId: compensatingAction.id,
            compensatingActionNumber: compensatingAction.actionNumber,
            reason: input.reason ?? null,
            force: Boolean(input.force),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        undoneAction: updatedTarget,
        undoAction: compensatingAction,
        rollbackResult,
      };
    });
  }
}
