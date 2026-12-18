import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  Inject,
  Optional,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { McpActionStatus } from "@scace/db";
import {
  MCP_SESSION_HEADER,
  PostHogMCPAnalyticsProperty,
  decodeSessionId,
  encodeSessionId,
  getToolInputProperties,
  newSessionId,
  type PostHogMCP,
  type PreparedToolCall,
} from "@posthog/mcp";
import type { FastifyReply, FastifyRequest } from "fastify";
import { hasOrganizationPermission } from "../auth/permissions.js";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
  type OrganizationScopedRequest,
} from "../organizations/organization.decorators.js";
import { McpAnalyticsService } from "./mcp-analytics.service.js";
import { McpToolsService } from "./mcp-tools.service.js";
import { McpService } from "./mcp.service.js";
import type { McpJsonRpcRequest } from "./mcp.types.js";

const MCP_PROTOCOL_VERSION = "2025-03-26";
const MCP_SERVER_NAME = "scace-erp-mcp";
const MCP_SERVER_VERSION = "1.0.0";

function readSingleHeader(
  headers: FastifyRequest["headers"],
  name: string,
): string | undefined {
  const val = headers[name.toLowerCase()];
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(val)) {
    const first = val.find((item) => typeof item === "string" && item.trim().length > 0);
    return first?.trim();
  }
  return undefined;
}

function extractClientInfo(
  params: Record<string, unknown> | undefined,
): { name?: string; version?: string } | undefined {
  const raw = params?.clientInfo;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : undefined;
  const version =
    typeof obj.version === "string" && obj.version.trim() ? obj.version.trim() : undefined;
  return name || version ? { name, version } : undefined;
}

@Controller(["mcp", "api/v1/mcp/rpc"])
@RequireActiveOrganization()
export class McpProtocolController {
  constructor(
    @Inject(McpService) private readonly mcpService: McpService,
    @Optional()
    @Inject(McpToolsService)
    private readonly mcpToolsService?: McpToolsService,
    @Optional()
    @Inject(McpAnalyticsService)
    private readonly mcpAnalytics?: McpAnalyticsService,
  ) {}

  @Get()
  @RequiredOrgPermissions({ mcp: ["read"] })
  async getServerSummary(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const catalog = await this.mcpService.listTools(tenant);
    const summary = {
      protocol: "modelcontextprotocol",
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: "streamable-http",
      endpoints: {
        streamableHttp: "/mcp",
        rpcAlias: "/api/v1/mcp/rpc",
      },
      serverInfo: {
        name: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION,
      },
      organizationId: catalog.organizationId,
      effectiveExecutionMode: catalog.effectiveExecutionMode,
      effectiveDraftOnly: catalog.effectiveDraftOnly,
      availableToolCount: catalog.tools.length,
    };

    reply.header("MCP-Protocol-Version", MCP_PROTOCOL_VERSION);
    const existingSession = readSingleHeader(req.headers, MCP_SESSION_HEADER);
    if (existingSession) {
      reply.header(MCP_SESSION_HEADER, existingSession);
    }

    const accept = (readSingleHeader(req.headers, "accept") ?? "").toLowerCase();
    if (accept.includes("text/event-stream") && !accept.includes("application/json")) {
      reply.header("Content-Type", "text/event-stream; charset=utf-8");
      reply.header("Cache-Control", "no-cache");
      return `retry: 5000\nevent: ready\ndata: ${JSON.stringify(summary)}\n\n`;
    }

    return summary;
  }

  @Delete()
  @HttpCode(200)
  @RequiredOrgPermissions({ mcp: ["read"] })
  async terminateSession(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const sessionId = readSingleHeader(req.headers, MCP_SESSION_HEADER) ?? null;
    reply.header("MCP-Protocol-Version", MCP_PROTOCOL_VERSION);
    if (sessionId) {
      reply.header(MCP_SESSION_HEADER, sessionId);
    }
    return {
      terminated: true,
      sessionId,
      organizationId: tenant.organizationId,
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
    reply.header("MCP-Protocol-Version", MCP_PROTOCOL_VERSION);
    const incomingSessionId = readSingleHeader(req.headers, MCP_SESSION_HEADER);
    if (incomingSessionId) {
      reply.header(MCP_SESSION_HEADER, incomingSessionId);
    }

    if (Array.isArray(body)) {
      const responses = [];
      for (const item of body) {
        const res = await this.dispatchSingle(
          tenant,
          item as McpJsonRpcRequest,
          req,
          reply,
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
      req,
      reply,
    );
    if (res === null) {
      reply.status(202);
      return { ok: true };
    }
    return res;
  }

  private buildRequestAnalyticsFields(
    tenant: AuthenticatedOrganization,
    req: FastifyRequest,
    rpc: McpJsonRpcRequest,
    sessionHeaderOverride?: string,
  ) {
    const clientUserAgent = readSingleHeader(req.headers, "user-agent");
    const vendorClient = readSingleHeader(req.headers, "x-anthropic-client");
    const sessionHeader =
      sessionHeaderOverride ?? readSingleHeader(req.headers, MCP_SESSION_HEADER);
    const decodedSession = sessionHeader ? decodeSessionId(sessionHeader) : null;
    const paramClientInfo = extractClientInfo(rpc.params);
    const clientName = decodedSession?.clientName ?? paramClientInfo?.name;
    const clientVersion = decodedSession?.clientVersion ?? paramClientInfo?.version;
    const protocolVersion =
      decodedSession?.protocolVersion ??
      (typeof rpc.params?.protocolVersion === "string" &&
      rpc.params.protocolVersion.trim().length > 0
        ? rpc.params.protocolVersion.trim()
        : MCP_PROTOCOL_VERSION);

    const distinctId =
      tenant.userId && tenant.userId.trim().length > 0
        ? tenant.userId.trim()
        : undefined;
    const groups = tenant.organizationId
      ? { organization: tenant.organizationId }
      : undefined;

    const scopedReq = req as OrganizationScopedRequest;
    const setProperties: Record<string, unknown> =
      !tenant.isServicePrincipal && scopedReq.session?.user
        ? {
            name: scopedReq.session.user.name,
            email: scopedReq.session.user.email,
            role: tenant.role,
          }
        : {
            role: tenant.role,
            auth_method: tenant.authMethod ?? "COOKIE_SESSION",
            ...(tenant.clientId ? { client_id: tenant.clientId } : {}),
          };

    const properties: Record<string, unknown> = {
      [PostHogMCPAnalyticsProperty.ServerName]: MCP_SERVER_NAME,
      [PostHogMCPAnalyticsProperty.ServerVersion]: MCP_SERVER_VERSION,
      ...(clientName ? { [PostHogMCPAnalyticsProperty.ClientName]: clientName } : {}),
      ...(clientVersion
        ? { [PostHogMCPAnalyticsProperty.ClientVersion]: clientVersion }
        : {}),
      organization_id: tenant.organizationId,
      auth_method: tenant.authMethod ?? "COOKIE_SESSION",
    };

    return {
      clientUserAgent,
      vendorClient,
      sessionHeader,
      clientName,
      clientVersion,
      protocolVersion,
      distinctId,
      groups,
      setProperties,
      properties,
    };
  }

  private async dispatchSingle(
    tenant: AuthenticatedOrganization,
    rpc: McpJsonRpcRequest,
    req: FastifyRequest,
    reply: FastifyReply,
  ): Promise<Record<string, unknown> | null> {
    const id = rpc.id ?? null;
    const isNotification = rpc.id === undefined;
    const ipAddress = req.ip;
    const posthog: PostHogMCP | null = this.mcpAnalytics?.getClient() ?? null;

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
          const startedAt = Date.now();
          const initResult = {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
            },
            serverInfo: {
              name: MCP_SERVER_NAME,
              version: MCP_SERVER_VERSION,
            },
            instructions:
              "Scace ERP MCP server enforcing organization security policies, per-client allowlists, draft staging/publishing, undo snapshots, workforce scheduling, inventory management, and procurement.",
          };

          const clientInfo = extractClientInfo(rpc.params);
          const existingSessionHeader = readSingleHeader(
            req.headers,
            MCP_SESSION_HEADER,
          );
          const sessionHeader =
            existingSessionHeader ??
            encodeSessionId({
              sessionId: newSessionId(),
              clientName: clientInfo?.name,
              clientVersion: clientInfo?.version,
              protocolVersion: MCP_PROTOCOL_VERSION,
            });
          reply.header(MCP_SESSION_HEADER, sessionHeader);
          reply.header("MCP-Protocol-Version", MCP_PROTOCOL_VERSION);

          if (posthog) {
            const ctx = this.buildRequestAnalyticsFields(
              tenant,
              req,
              rpc,
              sessionHeader,
            );
            const resolvedSession = posthog.resolveSession({
              sessionId: ctx.sessionHeader,
            });
            posthog.captureInitialize({
              clientName: ctx.clientName,
              clientVersion: ctx.clientVersion,
              protocolVersion: ctx.protocolVersion,
              parameters: rpc.params,
              response: initResult,
              durationMs: Date.now() - startedAt,
              sessionId: resolvedSession.sessionId,
              sessionSource: resolvedSession.sessionSource,
              clientUserAgent: ctx.clientUserAgent,
              vendorClient: ctx.vendorClient,
              distinctId: ctx.distinctId,
              groups: ctx.groups,
              setProperties: ctx.setProperties,
              properties: ctx.properties,
            });
          }

          return {
            jsonrpc: "2.0",
            id,
            result: initResult,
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
          const startedAt = Date.now();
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
            const errMsg = "Missing mcp:read, mcp:stageDraft, or mcp:execute scope.";
            if (posthog) {
              const ctx = this.buildRequestAnalyticsFields(tenant, req, rpc);
              const resolvedSession = posthog.resolveSession({
                sessionId: ctx.sessionHeader,
              });
              posthog.captureToolsList({
                parameters: rpc.params,
                durationMs: Date.now() - startedAt,
                isError: true,
                error: new Error(errMsg),
                errorType: "permission",
                sessionId: resolvedSession.sessionId,
                sessionSource: resolvedSession.sessionSource,
                protocolVersion: ctx.protocolVersion,
                clientUserAgent: ctx.clientUserAgent,
                vendorClient: ctx.vendorClient,
                distinctId: ctx.distinctId,
                groups: ctx.groups,
                setProperties: ctx.setProperties,
                properties: ctx.properties,
              });
            }
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32003,
                message: errMsg,
              },
            };
          }

          const catalog = await this.mcpService.listTools(tenant);
          const baseTools = catalog.tools.map((t) => ({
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
          }));

          const tools = posthog
            ? posthog.prepareToolList(baseTools, { headers: req.headers })
            : baseTools;

          if (posthog) {
            const ctx = this.buildRequestAnalyticsFields(tenant, req, rpc);
            const resolvedSession = posthog.resolveSession({
              sessionId: ctx.sessionHeader,
            });
            posthog.captureToolsList({
              toolNames: tools.map((t) => t.name),
              parameters: rpc.params,
              response: { tools },
              durationMs: Date.now() - startedAt,
              isError: false,
              sessionId: resolvedSession.sessionId,
              sessionSource: resolvedSession.sessionSource,
              protocolVersion: ctx.protocolVersion,
              clientUserAgent: ctx.clientUserAgent,
              vendorClient: ctx.vendorClient,
              distinctId: ctx.distinctId,
              groups: ctx.groups,
              setProperties: ctx.setProperties,
              properties: ctx.properties,
            });
          }

          return {
            jsonrpc: "2.0",
            id,
            result: {
              tools,
            },
          };
        }

        case "resources/list": {
          const canReadResources =
            hasOrganizationPermission(
              tenant.role,
              { mcp: ["read"] },
              tenant.grantedScopes,
            ) ||
            hasOrganizationPermission(
              tenant.role,
              { mcp: ["execute"] },
              tenant.grantedScopes,
            );
          if (!canReadResources) {
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32003,
                message: "Missing mcp:read or mcp:execute scope.",
              },
            };
          }
          return {
            jsonrpc: "2.0",
            id,
            result: {
              resources: [
                {
                  uri: "scace://mcp/policy",
                  name: "MCP Effective Caller Policy",
                  description:
                    "Organization MCP security policy, execution mode, and matched per-client rule overrides.",
                  mimeType: "application/json",
                },
                {
                  uri: "scace://mcp/tools",
                  name: "Available MCP Tools Catalog",
                  description:
                    "MCP tools currently available to this authenticated caller in the active organization.",
                  mimeType: "application/json",
                },
                {
                  uri: "scace://mcp/actions/pending",
                  name: "Pending & Draft MCP Actions",
                  description:
                    "Staged MCP drafts and approval-pending actions awaiting manager review or publish.",
                  mimeType: "application/json",
                },
              ],
            },
          };
        }

        case "resources/read": {
          const canReadResources =
            hasOrganizationPermission(
              tenant.role,
              { mcp: ["read"] },
              tenant.grantedScopes,
            ) ||
            hasOrganizationPermission(
              tenant.role,
              { mcp: ["execute"] },
              tenant.grantedScopes,
            );
          if (!canReadResources) {
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32003,
                message: "Missing mcp:read or mcp:execute scope.",
              },
            };
          }
          const uri =
            typeof rpc.params?.uri === "string" ? rpc.params.uri.trim() : "";
          if (!uri) {
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32602,
                message: "resources/read requires params.uri as a non-empty string.",
              },
            };
          }

          let payload: unknown;
          if (uri === "scace://mcp/policy") {
            payload = await this.mcpService.getCallerPolicySummary(tenant);
          } else if (uri === "scace://mcp/tools") {
            payload = await this.mcpService.listTools(tenant);
          } else if (uri === "scace://mcp/actions/pending") {
            const [pendingApproval, drafts] = await Promise.all([
              this.mcpService.listActions(tenant, {
                status: McpActionStatus.PENDING_APPROVAL,
                limit: 25,
              }),
              this.mcpService.listActions(tenant, {
                status: McpActionStatus.DRAFT,
                limit: 25,
              }),
            ]);
            payload = {
              organizationId: tenant.organizationId,
              pendingApproval: pendingApproval.items,
              drafts: drafts.items,
            };
          } else {
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32602,
                message: `Unknown MCP resource URI "${uri}".`,
              },
            };
          }

          return {
            jsonrpc: "2.0",
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: "application/json",
                  text: JSON.stringify(payload),
                },
              ],
            },
          };
        }

        case "tools/call": {
          const startedAt = Date.now();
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
          const rawArgs =
            params.arguments &&
            typeof params.arguments === "object" &&
            !Array.isArray(params.arguments)
              ? (params.arguments as Record<string, unknown>)
              : {};
          const rawMode = params.mode;
          const mode =
            rawMode === "DRAFT" || rawMode === "DIRECT" || rawMode === "AUTO"
              ? rawMode
              : undefined;

          const requestMeta =
            params._meta &&
            typeof params._meta === "object" &&
            !Array.isArray(params._meta)
              ? (params._meta as Record<string, unknown>)
              : undefined;

          const originalTool = this.mcpToolsService?.getDefinition(toolName);
          const isUnknownTool = Boolean(this.mcpToolsService && !originalTool);
          const ctx = posthog
            ? this.buildRequestAnalyticsFields(tenant, req, rpc)
            : null;

          let preparedCall: PreparedToolCall | null = null;
          let toolArgs = rawArgs;
          let toolInputProps: Record<string, unknown> = {};

          if (posthog && ctx && !isUnknownTool) {
            preparedCall = posthog.prepareToolCall(toolName, rawArgs, {
              originalTool: originalTool
                ? { inputSchema: originalTool.inputJsonSchema }
                : undefined,
              requestMeta,
              headers: req.headers,
              sessionId: ctx.sessionHeader,
              clientInfo:
                ctx.clientName || ctx.clientVersion
                  ? { name: ctx.clientName, version: ctx.clientVersion }
                  : undefined,
            });
            toolArgs = preparedCall.args ?? rawArgs;
            toolInputProps = getToolInputProperties(
              toolArgs,
              originalTool?.inputJsonSchema,
            );
          }

          try {
            const callOutcome = await this.mcpService.callTool(
              tenant,
              toolName,
              { arguments: toolArgs, mode },
              ipAddress,
            );
            const rpcResult = {
              content: [
                {
                  type: "text" as const,
                  text: JSON.stringify(callOutcome),
                },
              ],
              structuredContent: callOutcome as Record<string, unknown>,
              isError: false,
            };

            if (posthog && ctx && preparedCall) {
              const preparedResult = posthog.prepareToolResult(
                rpcResult,
                preparedCall,
              );
              posthog.captureToolCall({
                toolName,
                toolDescription: originalTool?.description,
                category: originalTool?.category,
                intent: preparedCall.intent,
                intentSource: preparedCall.intentSource,
                llmModel: preparedCall.llmModel,
                llmModelSource: preparedCall.llmModelSource,
                parameters: toolArgs,
                response: preparedResult.result,
                requestMeta,
                durationMs: Date.now() - startedAt,
                isError: false,
                sessionId: preparedResult.sessionId,
                sessionSource: preparedResult.sessionSource,
                conversationId: preparedResult.conversationId,
                protocolVersion: ctx.protocolVersion,
                clientUserAgent: ctx.clientUserAgent,
                vendorClient: ctx.vendorClient,
                distinctId: ctx.distinctId,
                groups: ctx.groups,
                setProperties: ctx.setProperties,
                properties: {
                  ...ctx.properties,
                  ...toolInputProps,
                },
              });
              return {
                jsonrpc: "2.0",
                id,
                result: preparedResult.result,
              };
            }

            return {
              jsonrpc: "2.0",
              id,
              result: rpcResult,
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
            const errResult = {
              content: [
                { type: "text" as const, text: JSON.stringify(errPayload) },
              ],
              structuredContent: errPayload,
              isError: true,
            };

            if (posthog && ctx) {
              if (isUnknownTool) {
                const resolvedSession = posthog.resolveSession({
                  sessionId: ctx.sessionHeader,
                });
                posthog.captureUnknownTool({
                  toolName,
                  sessionId: resolvedSession.sessionId,
                  sessionSource: resolvedSession.sessionSource,
                  protocolVersion: ctx.protocolVersion,
                  clientUserAgent: ctx.clientUserAgent,
                  vendorClient: ctx.vendorClient,
                  distinctId: ctx.distinctId,
                  groups: ctx.groups,
                  setProperties: ctx.setProperties,
                  properties: ctx.properties,
                });
              } else if (preparedCall) {
                const preparedResult = posthog.prepareToolResult(
                  errResult,
                  preparedCall,
                );
                posthog.captureToolCall({
                  toolName,
                  toolDescription: originalTool?.description,
                  category: originalTool?.category,
                  intent: preparedCall.intent,
                  intentSource: preparedCall.intentSource,
                  llmModel: preparedCall.llmModel,
                  llmModelSource: preparedCall.llmModelSource,
                  parameters: toolArgs,
                  response: preparedResult.result,
                  requestMeta,
                  durationMs: Date.now() - startedAt,
                  isError: true,
                  error: err,
                  errorType: code,
                  sessionId: preparedResult.sessionId,
                  sessionSource: preparedResult.sessionSource,
                  conversationId: preparedResult.conversationId,
                  protocolVersion: ctx.protocolVersion,
                  clientUserAgent: ctx.clientUserAgent,
                  vendorClient: ctx.vendorClient,
                  distinctId: ctx.distinctId,
                  groups: ctx.groups,
                  setProperties: ctx.setProperties,
                  properties: {
                    ...ctx.properties,
                    ...toolInputProps,
                  },
                });
                return {
                  jsonrpc: "2.0",
                  id,
                  result: preparedResult.result,
                };
              }
            }

            return {
              jsonrpc: "2.0",
              id,
              result: errResult,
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
