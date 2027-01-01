import { randomUUID } from "node:crypto";
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { getEnv } from "../config/env.js";
import { assertSafeResolvedTarget } from "./crm-security.utils.js";

export type CustomerMatesResource =
  | "contacts"
  | "organizations"
  | "deals"
  | "services"
  | "tasks"
  | "communications";

export interface SendCustomerMatesCommunicationInput {
  channel: "SMS" | "WHATSAPP" | "EMAIL";
  to: string;
  contactId?: string | null;
  subject?: string | null;
  message: string;
  metadata?: Record<string, unknown>;
}

export interface CustomerMatesConnectionContext {
  organizationId: string;
  baseUrl: string;
  workspaceId: string | null;
  apiKey: string;
  sandboxMode: boolean;
}

export type CrmRecord = Record<string, unknown> & { id: string };

export interface ProvisionCustomerMatesWorkspaceInput {
  organizationId: string;
  organizationName: string;
  organizationSlug?: string | null;
  workspaceSlug: string;
  ownerEmail?: string | null;
  ownerUserId?: string | null;
}

export interface ProvisionedCustomerMatesWorkspaceResult {
  workspaceId: string;
  workspaceSlug: string;
  apiKey: string | null;
  webhookSecret: string | null;
  usesPlatformApiKey: boolean;
  mode: "live" | "sandbox";
  detail: string;
}

@Injectable()
export class CustomerMatesClient {
  private readonly sandboxStore = new Map<
    string,
    Map<CustomerMatesResource, Map<string, CrmRecord>>
  >();
  private readonly sandboxWorkspaces = new Map<
    string,
    { workspaceId: string; workspaceSlug: string; name: string; createdAt: string }
  >();

  private getOrgSandboxBucket(
    organizationId: string,
    resource: CustomerMatesResource,
  ): Map<string, CrmRecord> {
    let orgMap = this.sandboxStore.get(organizationId);
    if (!orgMap) {
      orgMap = new Map();
      this.sandboxStore.set(organizationId, orgMap);
    }
    let resMap = orgMap.get(resource);
    if (!resMap) {
      resMap = new Map();
      orgMap.set(resource, resMap);
    }
    return resMap;
  }

  async pingWorkspace(
    ctx: CustomerMatesConnectionContext,
  ): Promise<{ reachable: boolean; mode: "live" | "sandbox"; detail: string }> {
    if (ctx.sandboxMode) {
      return {
        reachable: true,
        mode: "sandbox",
        detail: "CustomerMates sandbox mode verified.",
      };
    }

    const env = getEnv();
    await assertSafeResolvedTarget(ctx.baseUrl, env.CRM_ALLOW_PRIVATE_URLS);

    const resolvedBase = this.normalizeBaseUrl(ctx.baseUrl, "/api/v1/contacts");

    try {
      const response = await this.performFetch(ctx, "/api/v1/contacts?limit=1", {
        method: "GET",
      });
      if (response.ok) {
        return {
          reachable: true,
          mode: "live",
          detail: `Connected to CustomerMates (${response.status}).`,
        };
      }

      if (response.status === 401 || response.status === 403) {
        const upstreamHint = await this.extractUpstreamErrorHint(response);
        return {
          reachable: false,
          mode: "live",
          detail: `CustomerMates rejected the API key (HTTP ${response.status}${
            upstreamHint ? `: ${upstreamHint}` : ""
          }) at ${resolvedBase}/api/v1/contacts. Verify CUSTOMERMATES_PROVISIONING_API_KEY matches an active API key from CustomerMates Settings → Connections → API keys.`,
        };
      }

      // Upstream CustomerMates (customermates/customermates) exposes generic
      // /api/v1/model/discover & /api/v1/records/* routes instead of /api/v1/contacts.
      if (response.status === 404 || response.status === 405 || response.status === 501) {
        const discoverResp = await this.performFetch(ctx, "/api/v1/model/discover", {
          method: "POST",
          body: JSON.stringify({}),
        });
        if (discoverResp.ok) {
          return {
            reachable: true,
            mode: "live",
            detail: `Connected to CustomerMates v1 API (${discoverResp.status} via /api/v1/model/discover).`,
          };
        }
        if (discoverResp.status === 401 || discoverResp.status === 403) {
          const upstreamHint = await this.extractUpstreamErrorHint(discoverResp);
          return {
            reachable: false,
            mode: "live",
            detail: `CustomerMates v1 API (/api/v1/model/discover) rejected the API key (HTTP ${discoverResp.status}${
              upstreamHint ? `: ${upstreamHint}` : ""
            }). Generate an API key in CustomerMates under Settings → Connections → API keys and update CUSTOMERMATES_PROVISIONING_API_KEY.`,
          };
        }
        if (discoverResp.status === 404) {
          let openapiHint = "";
          try {
            const openapiResp = await this.performFetch(ctx, "/api/v1/openapi", {
              method: "GET",
            });
            openapiHint = openapiResp.ok
              ? ` (${resolvedBase}/api/v1/openapi is reachable — inspect its paths for version mismatches.)`
              : ` (${resolvedBase}/api/v1/openapi also returned HTTP ${openapiResp.status} — verify CUSTOMERMATES_BASE_URL points to the CustomerMates server root.)`;
          } catch {
            // Best-effort diagnostic only
          }
          return {
            reachable: false,
            mode: "live",
            detail: `CustomerMates returned HTTP 404 on both /api/v1/contacts and /api/v1/model/discover at ${resolvedBase}.${openapiHint}`,
          };
        }
        return {
          reachable: false,
          mode: "live",
          detail: `CustomerMates returned HTTP ${discoverResp.status} from /api/v1/model/discover at ${resolvedBase}.`,
        };
      }

      return {
        reachable: false,
        mode: "live",
        detail: `CustomerMates returned HTTP ${response.status} at ${resolvedBase}/api/v1/contacts.`,
      };
    } catch (error) {
      return {
        reachable: false,
        mode: "live",
        detail:
          error instanceof Error ? error.message : "Connection attempt failed.",
      };
    }
  }

  async provisionWorkspace(
    platformCtx: CustomerMatesConnectionContext,
    input: ProvisionCustomerMatesWorkspaceInput,
  ): Promise<ProvisionedCustomerMatesWorkspaceResult> {
    if (platformCtx.sandboxMode) {
      const existing = this.sandboxWorkspaces.get(input.organizationId);
      if (existing) {
        return {
          workspaceId: existing.workspaceId,
          workspaceSlug: existing.workspaceSlug,
          apiKey: null,
          webhookSecret: null,
          usesPlatformApiKey: true,
          mode: "sandbox",
          detail: "CustomerMates sandbox workspace already provisioned.",
        };
      }
      const cleanIdSuffix = input.organizationId
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(-16);
      const workspaceId = `cm_ws_${cleanIdSuffix || randomUUID().slice(0, 12)}`;
      this.sandboxWorkspaces.set(input.organizationId, {
        workspaceId,
        workspaceSlug: input.workspaceSlug,
        name: input.organizationName,
        createdAt: new Date().toISOString(),
      });
      return {
        workspaceId,
        workspaceSlug: input.workspaceSlug,
        apiKey: null,
        webhookSecret: null,
        usesPlatformApiKey: true,
        mode: "sandbox",
        detail: "CustomerMates sandbox workspace provisioned.",
      };
    }

    const env = getEnv();
    await assertSafeResolvedTarget(platformCtx.baseUrl, env.CRM_ALLOW_PRIVATE_URLS);

    let response: Response;
    try {
      response = await this.performFetch(platformCtx, "/api/v1/workspaces", {
        method: "POST",
        headers: {
          "Idempotency-Key": `scace-org-${input.organizationId}`,
        },
        body: JSON.stringify({
          externalOrganizationId: input.organizationId,
          organizationId: input.organizationId,
          name: input.organizationName,
          slug: input.workspaceSlug,
          ...(input.organizationSlug ? { organizationSlug: input.organizationSlug } : {}),
          ...(input.ownerEmail ? { ownerEmail: input.ownerEmail } : {}),
          ...(input.ownerUserId ? { ownerUserId: input.ownerUserId } : {}),
        }),
      });
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadGatewayException(
        `Unable to reach CustomerMates provisioning endpoint: ${
          error instanceof Error ? error.message : "Network error"
        }`,
      );
    }

    if (response.ok) {
      const rawText = await response.text().catch(() => "");
      const body = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      const workspaceObj =
        body.workspace && typeof body.workspace === "object"
          ? (body.workspace as Record<string, unknown>)
          : body;

      const resolvedIdRaw =
        workspaceObj.workspaceId ??
        workspaceObj.id ??
        body.workspaceId ??
        body.id ??
        input.workspaceSlug;
      const resolvedSlugRaw =
        workspaceObj.slug ??
        workspaceObj.workspaceSlug ??
        body.slug ??
        input.workspaceSlug;
      const mintedApiKeyRaw =
        workspaceObj.apiKey ??
        workspaceObj.token ??
        body.apiKey ??
        body.token ??
        null;
      const mintedWebhookRaw =
        workspaceObj.webhookSecret ?? body.webhookSecret ?? null;

      const workspaceId = String(resolvedIdRaw).trim() || input.workspaceSlug;
      const workspaceSlug = String(resolvedSlugRaw).trim() || input.workspaceSlug;
      const apiKey =
        typeof mintedApiKeyRaw === "string" && mintedApiKeyRaw.trim().length > 0
          ? mintedApiKeyRaw.trim()
          : null;
      const webhookSecret =
        typeof mintedWebhookRaw === "string" && mintedWebhookRaw.trim().length > 0
          ? mintedWebhookRaw.trim()
          : null;

      return {
        workspaceId,
        workspaceSlug,
        apiKey,
        webhookSecret,
        usesPlatformApiKey: !apiKey,
        mode: "live",
        detail: apiKey
          ? "Provisioned isolated CustomerMates workspace with dedicated credentials."
          : "Provisioned CustomerMates workspace linked via platform API key.",
      };
    }

    if (response.status === 409) {
      let recoveredId = input.workspaceSlug;
      try {
        const lookupResp = await this.performFetch(
          platformCtx,
          `/api/v1/workspaces?slug=${encodeURIComponent(input.workspaceSlug)}`,
          { method: "GET" },
        );
        if (lookupResp.ok) {
          const parsed = (await lookupResp.json().catch(() => null)) as
            | Record<string, unknown>
            | Array<Record<string, unknown>>
            | null;
          const first = Array.isArray(parsed)
            ? parsed[0]
            : parsed && Array.isArray(parsed.items)
              ? (parsed.items[0] as Record<string, unknown> | undefined)
              : parsed;
          if (first && typeof first.id === "string" && first.id.trim().length > 0) {
            recoveredId = first.id.trim();
          }
        }
      } catch {
        // Fallback to deterministic slug
      }

      return {
        workspaceId: recoveredId,
        workspaceSlug: input.workspaceSlug,
        apiKey: null,
        webhookSecret: null,
        usesPlatformApiKey: true,
        mode: "live",
        detail: "Linked existing CustomerMates workspace idempotently.",
      };
    }

    if (response.status === 404 || response.status === 405 || response.status === 501) {
      const scopedCtx: CustomerMatesConnectionContext = {
        ...platformCtx,
        workspaceId: input.workspaceSlug,
      };
      const probe = await this.pingWorkspace(scopedCtx);
      if (!probe.reachable) {
        throw new BadGatewayException(
          `CustomerMates shared workspace verification failed: ${probe.detail}`,
        );
      }
      return {
        workspaceId: input.workspaceSlug,
        workspaceSlug: input.workspaceSlug,
        apiKey: null,
        webhookSecret: null,
        usesPlatformApiKey: true,
        mode: "live",
        detail:
          "Verified CustomerMates connectivity in shared multi-workspace API key mode.",
      };
    }

    const errText = await response.text().catch(() => "");
    throw new BadGatewayException(
      `CustomerMates workspace provisioning failed (HTTP ${response.status})${
        errText ? `: ${errText.slice(0, 240)}` : "."
      }`,
    );
  }

  async listResources(
    ctx: CustomerMatesConnectionContext,
    resource: CustomerMatesResource,
    query: Record<string, string | number | boolean | undefined>,
  ): Promise<Record<string, unknown>> {
    if (ctx.sandboxMode) {
      const store = this.getOrgSandboxBucket(ctx.organizationId, resource);
      let items = Array.from(store.values());
      const search =
        typeof query.search === "string" ? query.search.toLowerCase() : null;
      if (search) {
        items = items.filter((item) =>
          JSON.stringify(item).toLowerCase().includes(search),
        );
      }
      const limit =
        typeof query.limit === "number" ? Math.min(Math.max(query.limit, 1), 100) : 25;
      return {
        items: items.slice(0, limit),
        total: items.length,
        source: "customermates-sandbox",
      };
    }

    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && String(v).length > 0) {
        params.set(k, String(v));
      }
    }
    const qs = params.toString();
    const path = `/api/v1/${resource}${qs ? `?${qs}` : ""}`;
    const data = await this.requestJson(ctx, path, { method: "GET" });

    if (Array.isArray(data)) {
      return { items: data, total: data.length, source: "customermates" };
    }
    if (data && typeof data === "object") {
      return { ...(data as Record<string, unknown>), source: "customermates" };
    }
    return { items: [], source: "customermates" };
  }

  async getResource(
    ctx: CustomerMatesConnectionContext,
    resource: CustomerMatesResource,
    id: string,
  ): Promise<CrmRecord> {
    this.assertSafeResourceId(id);
    if (ctx.sandboxMode) {
      const store = this.getOrgSandboxBucket(ctx.organizationId, resource);
      const found = store.get(id);
      if (!found) {
        throw new NotFoundException(`CustomerMates ${resource} record not found.`);
      }
      return found;
    }

    const data = await this.requestJson(
      ctx,
      `/api/v1/${resource}/${encodeURIComponent(id)}`,
      { method: "GET" },
    );
    return data as CrmRecord;
  }

  async createResource(
    ctx: CustomerMatesConnectionContext,
    resource: CustomerMatesResource,
    payload: Record<string, unknown>,
  ): Promise<CrmRecord> {
    if (ctx.sandboxMode) {
      const store = this.getOrgSandboxBucket(ctx.organizationId, resource);
      const id = `cm_${resource.slice(0, 3)}_${randomUUID().slice(0, 12)}`;
      const now = new Date().toISOString();
      const record: CrmRecord = {
        ...payload,
        id,
        workspaceId: ctx.workspaceId ?? "sandbox",
        createdAt: now,
        updatedAt: now,
      };
      store.set(id, record);
      return record;
    }

    const data = await this.requestJson(ctx, `/api/v1/${resource}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return data as CrmRecord;
  }

  async updateResource(
    ctx: CustomerMatesConnectionContext,
    resource: CustomerMatesResource,
    id: string,
    payload: Record<string, unknown>,
  ): Promise<CrmRecord> {
    this.assertSafeResourceId(id);
    if (ctx.sandboxMode) {
      const store = this.getOrgSandboxBucket(ctx.organizationId, resource);
      const existing = store.get(id);
      if (!existing) {
        throw new NotFoundException(`CustomerMates ${resource} record not found.`);
      }
      const updated: CrmRecord = {
        ...existing,
        ...payload,
        id: existing.id,
        updatedAt: new Date().toISOString(),
      };
      store.set(id, updated);
      return updated;
    }

    const data = await this.requestJson(
      ctx,
      `/api/v1/${resource}/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    return data as CrmRecord;
  }

  async deleteResource(
    ctx: CustomerMatesConnectionContext,
    resource: CustomerMatesResource,
    id: string,
  ): Promise<{ deleted: boolean; id: string }> {
    this.assertSafeResourceId(id);
    if (ctx.sandboxMode) {
      const store = this.getOrgSandboxBucket(ctx.organizationId, resource);
      if (!store.has(id)) {
        throw new NotFoundException(`CustomerMates ${resource} record not found.`);
      }
      store.delete(id);
      return { deleted: true, id };
    }

    await this.requestJson(
      ctx,
      `/api/v1/${resource}/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
    return { deleted: true, id };
  }

  async sendCommunication(
    ctx: CustomerMatesConnectionContext,
    input: SendCustomerMatesCommunicationInput,
  ): Promise<{ id: string; provider: "customermates" | "customermates-sandbox"; status: string }> {
    const payload = {
      channel: input.channel.toLowerCase(),
      to: input.to,
      ...(input.contactId ? { contactId: input.contactId } : {}),
      ...(input.subject ? { subject: input.subject } : {}),
      message: input.message,
      ...(input.metadata ? { metadata: input.metadata } : {}),
    };

    if (ctx.sandboxMode) {
      const store = this.getOrgSandboxBucket(ctx.organizationId, "communications");
      const id = `cm_msg_${randomUUID().slice(0, 12)}`;
      const now = new Date().toISOString();
      store.set(id, {
        ...payload,
        id,
        workspaceId: ctx.workspaceId ?? "sandbox",
        status: "sent",
        createdAt: now,
        updatedAt: now,
      });
      return {
        id,
        provider: "customermates-sandbox",
        status: "sandbox",
      };
    }

    const data = (await this.requestJson(ctx, "/api/v1/communications/messages", {
      method: "POST",
      body: JSON.stringify(payload),
    })) as { id?: string; status?: string } | null;

    return {
      id: data?.id || `cm_msg_${randomUUID().slice(0, 12)}`,
      provider: "customermates",
      status: data?.status || "sent",
    };
  }

  private assertSafeResourceId(id: string): void {
    if (
      !id ||
      id === "." ||
      id === ".." ||
      id.includes("..") ||
      !/^[A-Za-z0-9._:-]{1,128}$/.test(id)
    ) {
      throw new BadRequestException("Invalid CustomerMates resource ID.");
    }
  }

  private normalizeBaseUrl(rawBaseUrl: string, path: string): string {
    const cleanBase = rawBaseUrl.replace(/\/+$/, "");
    if (path.startsWith("/api/v1/") && /\/api\/v1$/i.test(cleanBase)) {
      return cleanBase.slice(0, -"/api/v1".length);
    }
    return cleanBase;
  }

  private async extractUpstreamErrorHint(
    response: Response,
  ): Promise<string | null> {
    try {
      const raw = await response.text();
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        message?: unknown;
        error?: {
          kind?: unknown;
          issues?: Array<{ message?: unknown; customCode?: unknown }>;
        };
      };
      const issue = parsed?.error?.issues?.[0];
      const msg =
        typeof issue?.message === "string"
          ? issue.message
          : typeof parsed?.message === "string"
            ? parsed.message
            : null;
      const code =
        typeof issue?.customCode === "string" ? issue.customCode : null;
      if (msg && code) return `${msg} (${code})`;
      return msg ?? code;
    } catch {
      return null;
    }
  }

  private async performFetch(
    ctx: CustomerMatesConnectionContext,
    path: string,
    init: RequestInit,
  ): Promise<Response> {
    const env = getEnv();
    await assertSafeResolvedTarget(ctx.baseUrl, env.CRM_ALLOW_PRIVATE_URLS);

    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const url = `${this.normalizeBaseUrl(ctx.baseUrl, normalizedPath)}${normalizedPath}`;
    const customHeaders =
      init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
        ? (init.headers as Record<string, string>)
        : {};
    const cleanApiKey = ctx.apiKey.trim().replace(/^Bearer\s+/i, "");
    const baseHeaders: Record<string, string> = {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(ctx.workspaceId ? { "X-Workspace-Id": ctx.workspaceId } : {}),
      ...customHeaders,
    };

    const hasExplicitAuth =
      typeof customHeaders.Authorization === "string" ||
      typeof customHeaders.authorization === "string";

    // Upstream CustomerMates (customermates/customermates AuthService.getSession)
    // treats ANY `Authorization: Bearer ...` header as an OAuth MCP access token
    // and skips `x-api-key` validation completely, returning HTTP 401 when both
    // headers are sent together. Send `x-api-key` exclusively first, then fall
    // back to Bearer-only once if the target returns 401.
    const primaryResponse = await fetch(url, {
      ...init,
      headers: hasExplicitAuth
        ? baseHeaders
        : {
            ...baseHeaders,
            "x-api-key": cleanApiKey,
          },
      redirect: "error",
      signal: AbortSignal.timeout(env.CRM_REQUEST_TIMEOUT_MS),
    });

    if (primaryResponse.status === 401 && !hasExplicitAuth && cleanApiKey.length > 0) {
      const bearerResponse = await fetch(url, {
        ...init,
        headers: {
          ...baseHeaders,
          Authorization: `Bearer ${cleanApiKey}`,
        },
        redirect: "error",
        signal: AbortSignal.timeout(env.CRM_REQUEST_TIMEOUT_MS),
      });
      if (bearerResponse.status !== 401) {
        await primaryResponse.body?.cancel().catch(() => {});
        return bearerResponse;
      }
      await bearerResponse.body?.cancel().catch(() => {});
    }

    return primaryResponse;
  }

  private async requestJson(
    ctx: CustomerMatesConnectionContext,
    path: string,
    init: RequestInit,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await this.performFetch(ctx, path, init);
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadGatewayException(
        `Unable to reach CustomerMates API: ${
          error instanceof Error ? error.message : "Network error"
        }`,
      );
    }

    if (response.status === 404) {
      throw new NotFoundException("CustomerMates resource was not found.");
    }
    if (response.status === 400 || response.status === 422) {
      const errBody = await response.text().catch(() => "");
      throw new BadRequestException(
        `CustomerMates rejected request (${response.status}): ${errBody.slice(0, 300)}`,
      );
    }
    if (!response.ok) {
      throw new BadGatewayException(
        `CustomerMates API error (HTTP ${response.status}).`,
      );
    }

    if (response.status === 204) {
      return null;
    }

    const text = await response.text();
    if (!text) {
      return null;
    }
    return JSON.parse(text) as unknown;
  }
}
