import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  McpExecutionMode,
  McpPrincipalType,
  OrganizationContext,
  type Prisma,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import type {
  EffectiveMcpCallerPolicy,
  ListMcpClientRulesQuery,
  McpToolDefinition,
  UpsertMcpClientRuleInput,
  UpsertMcpSecurityPolicyInput,
} from "./mcp.types.js";

const DEFAULT_HIGH_RISK_TOOLS = [
  "shift_publish_shifts",
  "shift_cancel_shift",
  "shift_review_swap",
  "shift_review_attendance",
  "work_item_review",
  "manager_batch_decide_approvals",
  "timesheet_lock_period",
  "inventory_adjust_stock",
  "procurement_submit_purchase_order",
  "procurement_cancel_purchase_order",
  "procurement_receive_goods",
  "mcp_undo_action",
];

const MODE_STRICTNESS: Record<McpExecutionMode, number> = {
  READ_ONLY: 0,
  DRAFT_ONLY: 1,
  APPROVAL_REQUIRED: 2,
  DIRECT_ALLOWED: 3,
};

function stricterMode(a: McpExecutionMode, b: McpExecutionMode): McpExecutionMode {
  return MODE_STRICTNESS[a] <= MODE_STRICTNESS[b] ? a : b;
}

@Injectable()
export class McpPolicyService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId() ?? null;
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new ForbiddenException(
        "Organization context mismatch detected during MCP request.",
      );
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

  async getSecurityPolicy(tenant: AuthenticatedOrganization) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const existing = await this.prismaService.raw.mcpSecurityPolicy.findUnique({
      where: { organizationId },
    });

    if (existing) {
      return existing;
    }

    return {
      id: null,
      organizationId,
      mcpEnabled: true,
      defaultExecutionMode: McpExecutionMode.APPROVAL_REQUIRED,
      requireHumanApprovalForPublish: true,
      requireHumanApprovalForUndo: false,
      allowServicePrincipalDirectExecute: false,
      allowDraftStagedActions: true,
      deniedTools: [] as string[],
      highRiskTools: [...DEFAULT_HIGH_RISK_TOOLS],
      maxBatchSize: 50,
      draftTtlHours: 72,
      logReadTools: true,
      updatedByUserId: null,
      createdAt: null,
      updatedAt: null,
      isDefaultFallback: true,
    };
  }

  async upsertSecurityPolicy(
    tenant: AuthenticatedOrganization,
    input: UpsertMcpSecurityPolicyInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.mcpSecurityPolicy.findUnique({
        where: { organizationId },
      });

      const saved = existing
        ? await tx.mcpSecurityPolicy.update({
            where: { id: existing.id },
            data: {
              ...(input.mcpEnabled !== undefined
                ? { mcpEnabled: input.mcpEnabled }
                : {}),
              ...(input.defaultExecutionMode !== undefined
                ? { defaultExecutionMode: input.defaultExecutionMode }
                : {}),
              ...(input.requireHumanApprovalForPublish !== undefined
                ? {
                    requireHumanApprovalForPublish:
                      input.requireHumanApprovalForPublish,
                  }
                : {}),
              ...(input.requireHumanApprovalForUndo !== undefined
                ? { requireHumanApprovalForUndo: input.requireHumanApprovalForUndo }
                : {}),
              ...(input.allowServicePrincipalDirectExecute !== undefined
                ? {
                    allowServicePrincipalDirectExecute:
                      input.allowServicePrincipalDirectExecute,
                  }
                : {}),
              ...(input.allowDraftStagedActions !== undefined
                ? { allowDraftStagedActions: input.allowDraftStagedActions }
                : {}),
              ...(input.deniedTools !== undefined
                ? { deniedTools: Array.from(new Set(input.deniedTools)) }
                : {}),
              ...(input.highRiskTools !== undefined
                ? { highRiskTools: Array.from(new Set(input.highRiskTools)) }
                : {}),
              ...(input.maxBatchSize !== undefined
                ? { maxBatchSize: input.maxBatchSize }
                : {}),
              ...(input.draftTtlHours !== undefined
                ? { draftTtlHours: input.draftTtlHours }
                : {}),
              ...(input.logReadTools !== undefined
                ? { logReadTools: input.logReadTools }
                : {}),
              updatedByUserId: tenant.userId,
            },
          })
        : await tx.mcpSecurityPolicy.create({
            data: {
              organizationId,
              mcpEnabled: input.mcpEnabled ?? true,
              defaultExecutionMode:
                input.defaultExecutionMode ?? McpExecutionMode.APPROVAL_REQUIRED,
              requireHumanApprovalForPublish:
                input.requireHumanApprovalForPublish ?? true,
              requireHumanApprovalForUndo:
                input.requireHumanApprovalForUndo ?? false,
              allowServicePrincipalDirectExecute:
                input.allowServicePrincipalDirectExecute ?? false,
              allowDraftStagedActions: input.allowDraftStagedActions ?? true,
              deniedTools: Array.from(new Set(input.deniedTools ?? [])),
              highRiskTools: Array.from(
                new Set(input.highRiskTools ?? DEFAULT_HIGH_RISK_TOOLS),
              ),
              maxBatchSize: input.maxBatchSize ?? 50,
              draftTtlHours: input.draftTtlHours ?? 72,
              logReadTools: input.logReadTools ?? true,
              updatedByUserId: tenant.userId,
            },
          });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "mcp.policy_updated",
          resourceType: "McpSecurityPolicy",
          resourceId: saved.id,
          metadata: {
            mcpEnabled: saved.mcpEnabled,
            defaultExecutionMode: saved.defaultExecutionMode,
            allowServicePrincipalDirectExecute:
              saved.allowServicePrincipalDirectExecute,
            deniedToolsCount: saved.deniedTools.length,
            highRiskToolsCount: saved.highRiskTools.length,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });
  }

  async listClientRules(
    tenant: AuthenticatedOrganization,
    query: ListMcpClientRulesQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const items = await this.prismaService.raw.mcpClientRule.findMany({
      where: {
        organizationId,
        ...(query.principalType ? { principalType: query.principalType } : {}),
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      },
      include: {
        oauthClient: {
          select: {
            id: true,
            clientId: true,
            name: true,
            clientType: true,
            status: true,
          },
        },
        pat: {
          select: {
            id: true,
            name: true,
            tokenPrefix: true,
            revokedAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return { items };
  }

  async upsertClientRule(
    tenant: AuthenticatedOrganization,
    input: UpsertMcpClientRuleInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    if (input.principalType === McpPrincipalType.OAUTH_CLIENT) {
      if (!input.oauthClientId) {
        throw new BadRequestException(
          "oauthClientId is required when principalType is OAUTH_CLIENT.",
        );
      }
      const client = await this.prismaService.raw.oAuthClient.findFirst({
        where: { id: input.oauthClientId, organizationId },
        select: { id: true },
      });
      if (!client) {
        throw new NotFoundException("Referenced OAuth2 client was not found.");
      }
    } else if (input.principalType === McpPrincipalType.PAT) {
      if (!input.patId) {
        throw new BadRequestException(
          "patId is required when principalType is PAT.",
        );
      }
      const pat = await this.prismaService.raw.personalAccessToken.findFirst({
        where: { id: input.patId, organizationId },
        select: { id: true },
      });
      if (!pat) {
        throw new NotFoundException(
          "Referenced Personal Access Token was not found.",
        );
      }
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing =
        input.principalType === McpPrincipalType.OAUTH_CLIENT
          ? await tx.mcpClientRule.findFirst({
              where: { organizationId, oauthClientId: input.oauthClientId! },
            })
          : await tx.mcpClientRule.findFirst({
              where: { organizationId, patId: input.patId! },
            });

      const executionMode =
        input.draftOnly === true
          ? McpExecutionMode.DRAFT_ONLY
          : (input.executionMode ?? existing?.executionMode ?? McpExecutionMode.DRAFT_ONLY);

      const saved = existing
        ? await tx.mcpClientRule.update({
            where: { id: existing.id },
            data: {
              ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
              executionMode,
              ...(input.draftOnly !== undefined ? { draftOnly: input.draftOnly } : {}),
              ...(input.allowedTools !== undefined
                ? { allowedTools: Array.from(new Set(input.allowedTools)) }
                : {}),
              ...(input.deniedTools !== undefined
                ? { deniedTools: Array.from(new Set(input.deniedTools)) }
                : {}),
              ...(input.requireApprovalForTools !== undefined
                ? {
                    requireApprovalForTools: Array.from(
                      new Set(input.requireApprovalForTools),
                    ),
                  }
                : {}),
              ...(input.maxBatchSize !== undefined
                ? { maxBatchSize: input.maxBatchSize }
                : {}),
              ...(input.notes !== undefined ? { notes: input.notes } : {}),
              updatedByUserId: tenant.userId,
            },
          })
        : await tx.mcpClientRule.create({
            data: {
              organizationId,
              principalType: input.principalType,
              oauthClientId:
                input.principalType === McpPrincipalType.OAUTH_CLIENT
                  ? input.oauthClientId!
                  : null,
              patId:
                input.principalType === McpPrincipalType.PAT
                  ? input.patId!
                  : null,
              isActive: input.isActive ?? true,
              executionMode,
              draftOnly: input.draftOnly ?? executionMode === McpExecutionMode.DRAFT_ONLY,
              allowedTools: Array.from(new Set(input.allowedTools ?? [])),
              deniedTools: Array.from(new Set(input.deniedTools ?? [])),
              requireApprovalForTools: Array.from(
                new Set(input.requireApprovalForTools ?? []),
              ),
              maxBatchSize: input.maxBatchSize ?? null,
              notes: input.notes ?? null,
              createdByUserId: tenant.userId,
              updatedByUserId: tenant.userId,
            },
          });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "mcp.client_rule_upserted",
          resourceType: "McpClientRule",
          resourceId: saved.id,
          metadata: {
            principalType: saved.principalType,
            oauthClientId: saved.oauthClientId,
            patId: saved.patId,
            executionMode: saved.executionMode,
            draftOnly: saved.draftOnly,
            allowedToolsCount: saved.allowedTools.length,
            deniedToolsCount: saved.deniedTools.length,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });
  }

  async deleteClientRule(
    tenant: AuthenticatedOrganization,
    ruleId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const existing = await this.prismaService.raw.mcpClientRule.findFirst({
      where: { id: ruleId, organizationId },
    });
    if (!existing) {
      throw new NotFoundException("MCP client rule was not found.");
    }

    await this.prismaService.raw.$transaction(async (tx) => {
      await tx.mcpClientRule.delete({ where: { id: existing.id } });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: this.auditActorUserId(tenant),
          action: "mcp.client_rule_deleted",
          resourceType: "McpClientRule",
          resourceId: existing.id,
          metadata: {
            principalType: existing.principalType,
            oauthClientId: existing.oauthClientId,
            patId: existing.patId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });
    });

    return { deleted: true, id: ruleId };
  }

  async resolveEffectivePolicy(
    tenant: AuthenticatedOrganization,
  ): Promise<EffectiveMcpCallerPolicy> {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const policy = await this.getSecurityPolicy(tenant);

    const rule = tenant.oauthClientId
      ? await this.prismaService.raw.mcpClientRule.findFirst({
          where: { organizationId, oauthClientId: tenant.oauthClientId },
        })
      : tenant.patId
        ? await this.prismaService.raw.mcpClientRule.findFirst({
            where: { organizationId, patId: tenant.patId },
          })
        : null;

    let executionMode: McpExecutionMode = policy.defaultExecutionMode;
    let effectiveDraftOnly = executionMode === McpExecutionMode.DRAFT_ONLY;

    if (rule) {
      if (!rule.isActive) {
        executionMode = McpExecutionMode.READ_ONLY;
        effectiveDraftOnly = false;
      } else {
        const ruleMode = rule.draftOnly
          ? McpExecutionMode.DRAFT_ONLY
          : rule.executionMode;
        executionMode = stricterMode(policy.defaultExecutionMode, ruleMode);
        effectiveDraftOnly =
          rule.draftOnly || executionMode === McpExecutionMode.DRAFT_ONLY;
      }
    }

    if (
      tenant.isServicePrincipal &&
      !policy.allowServicePrincipalDirectExecute &&
      executionMode === McpExecutionMode.DIRECT_ALLOWED
    ) {
      executionMode = McpExecutionMode.APPROVAL_REQUIRED;
    }

    const maxBatchSize = rule?.maxBatchSize
      ? Math.min(policy.maxBatchSize, rule.maxBatchSize)
      : policy.maxBatchSize;

    return {
      mcpEnabled: policy.mcpEnabled,
      executionMode,
      effectiveDraftOnly,
      requireHumanApprovalForPublish: policy.requireHumanApprovalForPublish,
      requireHumanApprovalForUndo: policy.requireHumanApprovalForUndo,
      allowServicePrincipalDirectExecute:
        policy.allowServicePrincipalDirectExecute,
      allowDraftStagedActions: policy.allowDraftStagedActions,
      maxBatchSize,
      draftTtlHours: policy.draftTtlHours,
      logReadTools: policy.logReadTools,
      orgDeniedTools: policy.deniedTools ?? [],
      highRiskTools: policy.highRiskTools ?? DEFAULT_HIGH_RISK_TOOLS,
      matchedRule: rule
        ? {
            id: rule.id,
            principalType: rule.principalType,
            oauthClientId: rule.oauthClientId,
            patId: rule.patId,
            isActive: rule.isActive,
            executionMode: rule.executionMode,
            draftOnly: rule.draftOnly,
            allowedTools: rule.allowedTools ?? [],
            deniedTools: rule.deniedTools ?? [],
            requireApprovalForTools: rule.requireApprovalForTools ?? [],
            maxBatchSize: rule.maxBatchSize ?? null,
          }
        : null,
    };
  }

  evaluateToolPermissionAndPolicy(
    tenant: AuthenticatedOrganization,
    effective: EffectiveMcpCallerPolicy,
    tool: McpToolDefinition,
  ): {
    allowed: boolean;
    denyCode?: string;
    denyReason?: string;
    willStageDraft: boolean;
  } {
    if (!effective.mcpEnabled) {
      return {
        allowed: false,
        denyCode: "MCP_DISABLED",
        denyReason: "MCP access is disabled for this organization.",
        willStageDraft: false,
      };
    }

    if (effective.matchedRule && !effective.matchedRule.isActive) {
      return {
        allowed: false,
        denyCode: "MCP_CLIENT_RULE_DISABLED",
        denyReason: "MCP access rule for this client or token is disabled.",
        willStageDraft: false,
      };
    }

    if (effective.orgDeniedTools.includes(tool.name)) {
      return {
        allowed: false,
        denyCode: "TOOL_DENIED_BY_ORG_POLICY",
        denyReason: `Tool "${tool.name}" is blocked by organization MCP policy.`,
        willStageDraft: false,
      };
    }

    if (effective.matchedRule) {
      if (effective.matchedRule.deniedTools.includes(tool.name)) {
        return {
          allowed: false,
          denyCode: "TOOL_DENIED_BY_CLIENT_RULE",
          denyReason: `Tool "${tool.name}" is denied by client/token MCP policy.`,
          willStageDraft: false,
        };
      }
      if (
        effective.matchedRule.allowedTools.length > 0 &&
        !effective.matchedRule.allowedTools.includes(tool.name)
      ) {
        return {
          allowed: false,
          denyCode: "TOOL_NOT_ALLOWLISTED",
          denyReason: `Tool "${tool.name}" is not in the allowlist for this client or token.`,
          willStageDraft: false,
        };
      }
    }

    const mcpRequired = tool.isMutation
      ? hasOrganizationPermission(
          tenant.role,
          { mcp: ["execute"] },
          tenant.grantedScopes,
        ) ||
        hasOrganizationPermission(
          tenant.role,
          { mcp: ["stageDraft"] },
          tenant.grantedScopes,
        )
      : hasOrganizationPermission(
          tenant.role,
          { mcp: ["read"] },
          tenant.grantedScopes,
        ) ||
        hasOrganizationPermission(
          tenant.role,
          { mcp: ["execute"] },
          tenant.grantedScopes,
        );

    if (!mcpRequired) {
      return {
        allowed: false,
        denyCode: "MISSING_MCP_SCOPE",
        denyReason: tool.isMutation
          ? "Missing mcp:execute or mcp:stageDraft permission."
          : "Missing mcp:read or mcp:execute permission.",
        willStageDraft: false,
      };
    }

    const hasDomainScopeRestrictions =
      Array.isArray(tenant.grantedScopes) &&
      tenant.grantedScopes.length > 0 &&
      !tenant.grantedScopes.includes("*") &&
      !tenant.grantedScopes.includes("all") &&
      tenant.grantedScopes.some((s) => {
        const trimmed = s.trim();
        return (
          !trimmed.startsWith("mcp:") &&
          trimmed !== "mcp" &&
          !["openid", "profile", "email", "offline_access"].includes(trimmed)
        );
      });

    const hasDomainPermission = hasDomainScopeRestrictions
      ? hasOrganizationPermission(
          tenant.role,
          tool.requiredPermissions,
          tenant.grantedScopes,
        )
      : hasOrganizationPermission(tenant.role, tool.requiredPermissions);

    if (!hasDomainPermission) {
      return {
        allowed: false,
        denyCode: "MISSING_DOMAIN_SCOPE",
        denyReason: `Insufficient organization role or token scopes for tool "${tool.name}".`,
        willStageDraft: false,
      };
    }

    if (tool.isMutation && effective.executionMode === McpExecutionMode.READ_ONLY) {
      return {
        allowed: false,
        denyCode: "MCP_READ_ONLY_MODE",
        denyReason:
          "Caller is restricted to READ_ONLY mode and cannot run mutating MCP tools.",
        willStageDraft: false,
      };
    }

    const canDirectExecute =
      hasOrganizationPermission(
        tenant.role,
        { mcp: ["execute"] },
        tenant.grantedScopes,
      ) &&
      (!tenant.isServicePrincipal || effective.allowServicePrincipalDirectExecute);

    const requiresDraft =
      tool.isMutation &&
      (effective.effectiveDraftOnly ||
        effective.executionMode === McpExecutionMode.DRAFT_ONLY ||
        effective.executionMode === McpExecutionMode.APPROVAL_REQUIRED ||
        effective.highRiskTools.includes(tool.name) ||
        (effective.matchedRule?.requireApprovalForTools ?? []).includes(
          tool.name,
        ) ||
        !canDirectExecute);

    if (requiresDraft && !effective.allowDraftStagedActions) {
      return {
        allowed: false,
        denyCode: "DRAFT_STAGING_DISABLED",
        denyReason:
          "This action requires draft staging or approval, which is disabled by policy.",
        willStageDraft: false,
      };
    }

    return {
      allowed: true,
      willStageDraft: requiresDraft,
    };
  }
}
