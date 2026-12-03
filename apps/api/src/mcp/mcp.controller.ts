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
  Req,
} from "@nestjs/common";
import { McpActionStatus, McpExecutionMode, McpPrincipalType } from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { McpPolicyService } from "./mcp-policy.service.js";
import { McpService } from "./mcp.service.js";

const mcpExecutionModeEnum = z.enum([
  McpExecutionMode.READ_ONLY,
  McpExecutionMode.DRAFT_ONLY,
  McpExecutionMode.APPROVAL_REQUIRED,
  McpExecutionMode.DIRECT_ALLOWED,
]);

const mcpPrincipalTypeEnum = z.enum([
  McpPrincipalType.OAUTH_CLIENT,
  McpPrincipalType.PAT,
]);

const mcpActionStatusEnum = z.enum([
  McpActionStatus.DRAFT,
  McpActionStatus.PENDING_APPROVAL,
  McpActionStatus.APPROVED,
  McpActionStatus.EXECUTED,
  McpActionStatus.PUBLISHED,
  McpActionStatus.REJECTED,
  McpActionStatus.UNDONE,
  McpActionStatus.FAILED,
]);

const upsertMcpPolicySchema = z.object({
  mcpEnabled: z.boolean().optional(),
  defaultExecutionMode: mcpExecutionModeEnum.optional(),
  requireHumanApprovalForPublish: z.boolean().optional(),
  requireHumanApprovalForUndo: z.boolean().optional(),
  allowServicePrincipalDirectExecute: z.boolean().optional(),
  allowDraftStagedActions: z.boolean().optional(),
  deniedTools: z.array(z.string().trim().min(1)).max(100).optional(),
  highRiskTools: z.array(z.string().trim().min(1)).max(100).optional(),
  maxBatchSize: z.number().int().min(1).max(200).optional(),
  draftTtlHours: z.number().int().min(1).max(720).optional(),
  logReadTools: z.boolean().optional(),
});

const listClientRulesQuerySchema = z.object({
  principalType: mcpPrincipalTypeEnum.optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

const upsertClientRuleSchema = z.object({
  principalType: mcpPrincipalTypeEnum,
  oauthClientId: z.string().trim().min(1).nullable().optional(),
  patId: z.string().trim().min(1).nullable().optional(),
  isActive: z.boolean().optional(),
  executionMode: mcpExecutionModeEnum.optional(),
  draftOnly: z.boolean().optional(),
  allowedTools: z.array(z.string().trim().min(1)).max(100).optional(),
  deniedTools: z.array(z.string().trim().min(1)).max(100).optional(),
  requireApprovalForTools: z.array(z.string().trim().min(1)).max(100).optional(),
  maxBatchSize: z.number().int().min(1).max(200).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const listActionsQuerySchema = z.object({
  status: mcpActionStatusEnum.optional(),
  toolName: z.string().trim().min(1).optional(),
  oauthClientId: z.string().trim().min(1).optional(),
  patId: z.string().trim().min(1).optional(),
  onlyUndoable: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const callMcpToolSchema = z.object({
  arguments: z.record(z.string(), z.unknown()).optional(),
  mode: z.enum(["AUTO", "DRAFT", "DIRECT"]).optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

const reviewDraftSchema = z.object({
  approve: z.boolean(),
  publishNow: z.boolean().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

const publishDraftSchema = z.object({
  note: z.string().trim().max(500).nullable().optional(),
  overrideConflicts: z.boolean().optional(),
});

const undoActionSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
  force: z.boolean().optional(),
});

@Controller("api/v1/mcp")
@RequireActiveOrganization()
export class McpController {
  constructor(
    @Inject(McpService) private readonly mcpService: McpService,
    @Inject(McpPolicyService)
    private readonly mcpPolicyService: McpPolicyService,
  ) {}

  @Get("policy")
  @RequiredOrgPermissions({ mcp: ["read"] })
  async getPolicy(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.mcpPolicyService.getSecurityPolicy(tenant);
  }

  @Put("policy")
  @RequiredOrgPermissions({ mcp: ["configure"] })
  async upsertPolicy(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = upsertMcpPolicySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid MCP security policy payload.",
        issues: parsed.error.issues,
      });
    }
    return this.mcpPolicyService.upsertSecurityPolicy(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Get("client-rules")
  @RequiredOrgPermissions({ mcp: ["read"] })
  async listClientRules(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listClientRulesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid MCP client rules query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.mcpPolicyService.listClientRules(tenant, parsed.data);
  }

  @Put("client-rules")
  @RequiredOrgPermissions({ mcp: ["configure"] })
  async upsertClientRule(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = upsertClientRuleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid MCP client rule payload.",
        issues: parsed.error.issues,
      });
    }
    return this.mcpPolicyService.upsertClientRule(tenant, parsed.data, req.ip);
  }

  @Delete("client-rules/:ruleId")
  @RequiredOrgPermissions({ mcp: ["configure"] })
  async deleteClientRule(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("ruleId") ruleId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.mcpPolicyService.deleteClientRule(tenant, ruleId, req.ip);
  }

  @Get("tools")
  @RequiredOrgPermissions({ mcp: ["read"] })
  async listTools(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.mcpService.listTools(tenant);
  }

  @Get("actions")
  @RequiredOrgPermissions({ mcp: ["read"] })
  async listActions(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listActionsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid MCP actions query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.mcpService.listActions(tenant, parsed.data);
  }

  @Get("actions/:actionId")
  @RequiredOrgPermissions({ mcp: ["read"] })
  async getAction(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("actionId") actionId: string,
  ) {
    return this.mcpService.getAction(tenant, actionId);
  }

  @Post("tools/:toolName/call")
  async callTool(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("toolName") toolName: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = callMcpToolSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid MCP tool invocation payload.",
        issues: parsed.error.issues,
      });
    }
    return this.mcpService.callTool(tenant, toolName, parsed.data, req.ip);
  }

  @Post("actions/:actionId/review")
  @RequiredOrgPermissions({ mcp: ["publish"] })
  async reviewDraftAction(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("actionId") actionId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = reviewDraftSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid MCP draft review payload.",
        issues: parsed.error.issues,
      });
    }
    return this.mcpService.reviewDraftAction(
      tenant,
      actionId,
      parsed.data,
      req.ip,
    );
  }

  @Post("actions/:actionId/publish")
  @RequiredOrgPermissions({ mcp: ["publish"] })
  async publishDraftAction(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("actionId") actionId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = publishDraftSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid MCP draft publish payload.",
        issues: parsed.error.issues,
      });
    }
    return this.mcpService.publishDraftAction(
      tenant,
      actionId,
      parsed.data,
      req.ip,
    );
  }

  @Post("actions/:actionId/undo")
  @RequiredOrgPermissions({ mcp: ["undo"] })
  async undoAction(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("actionId") actionId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = undoActionSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid MCP undo payload.",
        issues: parsed.error.issues,
      });
    }
    return this.mcpService.undoAction(tenant, actionId, parsed.data, req.ip);
  }
}
