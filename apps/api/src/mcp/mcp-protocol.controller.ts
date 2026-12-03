import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Inject,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { hasOrganizationPermission } from "../auth/permissions.js";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { McpService } from "./mcp.service.js";
import type { McpJsonRpcRequest } from "./mcp.types.js";

@Controller("mcp")
@RequireActiveOrganization()
export class McpProtocolController {
  constructor(@Inject(McpService) private readonly mcpService: McpService) {}

  @Get()
  @RequiredOrgPermissions({ mcp: ["read"] })
  async getServerSummary(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
  ) {
    const catalog = await this.mcpService.listTools(tenant);
    return {
      protocol: "modelcontextprotocol",
      protocolVersion: "2025-03-26",
      transport: "streamable-http",
      serverInfo: {
        name: "scace-erp-mcp",
        version: "1.0.0",
      },
      organizationId: catalog.organizationId,
      effectiveExecutionMode: catalog.effectiveExecutionMode,
      effectiveDraftOnly: catalog.effectiveDraftOnly,
      availableToolCount: catalog.tools.length,
    };
  }

  @Post()
  @HttpCode(200)
  async handleJsonRpc(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    if (Array.isArray(body)) {
      const responses = [];
      for (const item of body) {
        const res = await this.dispatchSingle(
          tenant,
          item as McpJsonRpcRequest,
          req.ip,
        );
        if (res !== null) {
          responses.push(res);
        }
      }
      if (responses.length === 0) {
        reply.status(202);
        return { ok: true };
      }
      return responses;
    }

    if (!body || typeof body !== "object") {
      throw new BadRequestException("Invalid JSON-RPC 2.0 request payload.");
    }

    const res = await this.dispatchSingle(
      tenant,
      body as McpJsonRpcRequest,
      req.ip,
    );
    if (res === null) {
      reply.status(202);
      return { ok: true };
    }
    return res;
  }

  private async dispatchSingle(
    tenant: AuthenticatedOrganization,
    rpc: McpJsonRpcRequest,
    ipAddress?: string,
  ): Promise<Record<string, unknown> | null> {
    const id = rpc.id ?? null;
    const isNotification = rpc.id === undefined;

    if (rpc.jsonrpc && rpc.jsonrpc !== "2.0") {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32600, message: "Only JSON-RPC 2.0 is supported." },
      };
    }

    if (!rpc.method || typeof rpc.method !== "string") {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32600, message: "Missing JSON-RPC method." },
      };
    }

    try {
      switch (rpc.method) {
        case "initialize": {
          return {
            jsonrpc: "2.0",
            id,
            result: {
              protocolVersion: "2025-03-26",
              capabilities: {
                tools: { listChanged: false },
              },
              serverInfo: {
                name: "scace-erp-mcp",
                version: "1.0.0",
              },
              instructions:
                "Scace ERP MCP server enforcing organization security policies, per-client allowlists, draft staging/publishing, undo snapshots, and workforce shift scheduling.",
            },
          };
        }

        case "notifications/initialized": {
          if (isNotification) return null;
          return { jsonrpc: "2.0", id, result: {} };
        }

        case "ping": {
          return { jsonrpc: "2.0", id, result: {} };
        }

        case "tools/list": {
          const canReadOrExec =
            hasOrganizationPermission(
              tenant.role,
              { mcp: ["read"] },
              tenant.grantedScopes,
            ) ||
            hasOrganizationPermission(
              tenant.role,
              { mcp: ["execute"] },
              tenant.grantedScopes,
            ) ||
            hasOrganizationPermission(
              tenant.role,
              { mcp: ["stageDraft"] },
              tenant.grantedScopes,
            );
          if (!canReadOrExec) {
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32003,
                message: "Missing mcp:read, mcp:stageDraft, or mcp:execute scope.",
              },
            };
          }

          const catalog = await this.mcpService.listTools(tenant);
          return {
            jsonrpc: "2.0",
            id,
            result: {
              tools: catalog.tools.map((t) => ({
                name: t.name,
                title: t.title,
                description: t.description,
                inputSchema: t.inputSchema,
                annotations: {
                  readOnlyHint: !t.isMutation,
                  destructiveHint: t.name === "shift_cancel_shift",
                  idempotentHint: !t.isMutation,
                  reversible: t.reversible,
                  policyBehavior: t.policyBehavior,
                },
              })),
            },
          };
        }

        case "tools/call": {
          const params = rpc.params ?? {};
          const toolName =
            typeof params.name === "string" ? params.name.trim() : "";
          if (!toolName) {
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32602,
                message: 'tools/call requires params.name as a non-empty string.',
              },
            };
          }
          const args =
            params.arguments && typeof params.arguments === "object"
              ? (params.arguments as Record<string, unknown>)
              : {};
          const rawMode = params.mode;
          const mode =
            rawMode === "DRAFT" || rawMode === "DIRECT" || rawMode === "AUTO"
              ? rawMode
              : undefined;

          try {
            const callOutcome = await this.mcpService.callTool(
              tenant,
              toolName,
              { arguments: args, mode },
              ipAddress,
            );
            return {
              jsonrpc: "2.0",
              id,
              result: {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(callOutcome),
                  },
                ],
                structuredContent: callOutcome,
                isError: false,
              },
            };
          } catch (err) {
            let code = "MCP_TOOL_ERROR";
            let message = err instanceof Error ? err.message : String(err);
            let details: unknown = undefined;
            if (err instanceof HttpException) {
              const resp = err.getResponse();
              if (resp && typeof resp === "object") {
                const obj = resp as Record<string, unknown>;
                if (typeof obj.code === "string") code = obj.code;
                if (typeof obj.message === "string") message = obj.message;
                details = obj;
              }
            }
            const errPayload = { error: true, code, message, details };
            return {
              jsonrpc: "2.0",
              id,
              result: {
                content: [{ type: "text", text: JSON.stringify(errPayload) }],
                structuredContent: errPayload,
                isError: true,
              },
            };
          }
        }

        default: {
          return {
            jsonrpc: "2.0",
            id,
            error: {
              code: -32601,
              message: `Method "${rpc.method}" not found.`,
            },
          };
        }
      }
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : "Internal MCP error.",
        },
      };
    }
  }
}
