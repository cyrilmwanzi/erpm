import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { CrmConnectionMode, CrmProvisioningStatus } from "@scace/db";
import { resetEnvCacheForTesting } from "../config/env.js";
import type { PrismaService } from "../database/prisma.service.js";
import { CrmConnectionService } from "./crm-connection.service.js";
import { CrmWebhookService } from "./crm-webhook.service.js";
import { CustomerMatesClient } from "./customermates.client.js";
import {
  PlatformCrmService,
  SANDBOX_CUSTOMERMATES_BASE_URL,
} from "./platform-crm.service.js";

function createInMemoryPrismaMock() {
  let platformRow: Record<string, unknown> | null = null;
  const connections = new Map<string, Record<string, unknown>>();
  const orgs = new Map<string, { id: string; name: string; slug: string; createdAt: Date }>();
  const auditLogs: Array<Record<string, unknown>> = [];
  const platformAuditLogs: Array<Record<string, unknown>> = [];
  const webhookEvents: Array<Record<string, unknown>> = [];

  const mockDb = {
    raw: {
      organization: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          orgs.get(where.id) ?? null,
        findMany: async () =>
          Array.from(orgs.values()).map((o) => ({
            ...o,
            crmConnection: connections.get(o.id) ?? null,
          })),
        count: async () => orgs.size,
      },
      member: {
        findFirst: async () => ({
          userId: "user_owner_1",
          user: { email: "owner@acme.test" },
        }),
      },
      platformCrmConfig: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          platformRow && where.id === "default" ? platformRow : null,
        upsert: async ({
          create,
          update,
        }: {
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          const now = new Date();
          platformRow = platformRow
            ? { ...platformRow, ...update, updatedAt: now }
            : { ...create, createdAt: now, updatedAt: now };
          return platformRow;
        },
        update: async ({ data }: { data: Record<string, unknown> }) => {
          platformRow = { ...(platformRow ?? {}), ...data, updatedAt: new Date() };
          return platformRow;
        },
      },
      crmConnection: {
        findFirst: async ({ where }: { where: { organizationId?: string; id?: string } }) => {
          if (where.organizationId) {
            return connections.get(where.organizationId) ?? null;
          }
          for (const c of connections.values()) {
            if (c.id === where.id) return c;
          }
          return null;
        },
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const created = {
            id: `crm_conn_${connections.size + 1}`,
            ...data,
            createdAt: now,
            updatedAt: now,
          };
          connections.set(String(data.organizationId), created);
          return created;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          for (const [orgId, c] of connections.entries()) {
            if (c.id === where.id) {
              const updated = { ...c, ...data, updatedAt: new Date() };
              connections.set(orgId, updated);
              return updated;
            }
          }
          throw new Error(`Connection ${where.id} not found`);
        },
        delete: async ({ where }: { where: { id: string } }) => {
          for (const [orgId, c] of connections.entries()) {
            if (c.id === where.id) {
              connections.delete(orgId);
              return c;
            }
          }
          throw new Error(`Connection ${where.id} not found`);
        },
        groupBy: async () => {
          const buckets = new Map<string, { connectionMode: unknown; provisioningStatus: unknown; _count: { _all: number } }>();
          for (const c of connections.values()) {
            const key = `${c.connectionMode}:${c.provisioningStatus}`;
            const cur = buckets.get(key) ?? {
              connectionMode: c.connectionMode,
              provisioningStatus: c.provisioningStatus,
              _count: { _all: 0 },
            };
            cur._count._all += 1;
            buckets.set(key, cur);
          }
          return Array.from(buckets.values());
        },
      },
      crmWebhookEvent: {
        findFirst: async () => null,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const ev = { id: `wh_ev_${webhookEvents.length + 1}`, ...data };
          webhookEvents.push(ev);
          return ev;
        },
      },
      auditLog: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          auditLogs.push(data);
          return data;
        },
      },
      platformBillingAuditLog: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          platformAuditLogs.push(data);
          return data;
        },
      },
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(mockDb.raw),
    },
    scoped: {
      crmConnection: {
        findFirst: async ({ where }: { where: { organizationId: string } }) =>
          connections.get(where.organizationId) ?? null,
      },
    },
    seedOrg(org: { id: string; name: string; slug: string }) {
      orgs.set(org.id, { ...org, createdAt: new Date() });
    },
    getAuditLogs: () => auditLogs,
    getWebhookEvents: () => webhookEvents,
  };

  return mockDb;
}

describe("Single-Instance CustomerMates & One-Time Workspace Provisioning", () => {
  const savedEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) {
        delete process.env[key];
      }
    }
    for (const [key, val] of Object.entries(savedEnv)) {
      process.env[key] = val;
    }
    resetEnvCacheForTesting();
  });

  it("resolves environment defaults and persists encrypted DB overrides in PlatformCrmService", async () => {
    process.env.CRM_ENCRYPTION_KEY = "unit-test-crm-encryption-key-material";
    process.env.CUSTOMERMATES_BASE_URL = "https://crm.platform.example";
    process.env.CUSTOMERMATES_PROVISIONING_API_KEY = "cm_env_master_key_9999";
    process.env.CUSTOMERMATES_WEBHOOK_SECRET = "cm_env_wh_secret_1234";
    process.env.CUSTOMERMATES_AUTO_PROVISION = "true";
    resetEnvCacheForTesting();

    const prismaMock = createInMemoryPrismaMock();
    const client = new CustomerMatesClient();
    const platformService = new PlatformCrmService(
      prismaMock as unknown as PrismaService,
      client,
    );

    const envStatus = await platformService.getPlatformConfigStatus();
    assert.equal(envStatus.configured, true);
    assert.equal(envStatus.source, "environment");
    assert.equal(envStatus.isEnabled, true);
    assert.equal(envStatus.baseUrl, "https://crm.platform.example");
    assert.equal(envStatus.provisioningApiKeyMasked, "****9999");
    assert.equal(envStatus.hasWebhookSecret, true);

    const updated = await platformService.upsertPlatformConfig(
      {
        isEnabled: true,
        baseUrl: "https://crm-db.platform.example/",
        provisioningApiKey: "cm_db_master_key_7777",
        defaultSandboxMode: true,
        workspaceSlugPrefix: "acme-",
      },
      "admin_user_1",
      "127.0.0.1",
    );

    assert.equal(updated.source, "database");
    assert.equal(updated.baseUrl, "https://crm-db.platform.example");
    assert.equal(updated.provisioningApiKeyMasked, "****7777");
    assert.equal(updated.defaultSandboxMode, true);
    assert.equal(updated.workspaceSlugPrefix, "acme-");
  });

  it("provisions a CustomerMates workspace once idempotently per organization in sandbox mode", async () => {
    process.env.CRM_ENCRYPTION_KEY = "unit-test-crm-encryption-key-material";
    process.env.CUSTOMERMATES_SANDBOX_MODE = "true";
    process.env.CUSTOMERMATES_WORKSPACE_SLUG_PREFIX = "scace-";
    resetEnvCacheForTesting();

    const prismaMock = createInMemoryPrismaMock();
    prismaMock.seedOrg({
      id: "org_alpha_001",
      name: "Alpha Logistics Ltd",
      slug: "alpha-logistics",
    });

    const client = new CustomerMatesClient();
    const platformService = new PlatformCrmService(
      prismaMock as unknown as PrismaService,
      client,
    );
    const connectionService = new CrmConnectionService(
      prismaMock as unknown as PrismaService,
      client,
      platformService,
    );

    const [first, concurrent] = await Promise.all([
      connectionService.provisionOrganizationWorkspace("org_alpha_001", {
        actorUserId: "user_owner_1",
      }),
      connectionService.provisionOrganizationWorkspace("org_alpha_001", {
        actorUserId: "user_owner_1",
      }),
    ]);

    assert.equal(first.provisioned, true);
    assert.equal(first.status, "PROVISIONED");
    assert.equal(first.externalWorkspaceSlug, "scace-alpha-logistics");
    assert.equal(first.workspaceId, concurrent.workspaceId);

    const second = await connectionService.provisionOrganizationWorkspace("org_alpha_001");
    assert.equal(second.provisioned, true);
    assert.equal(second.status, "ALREADY_PROVISIONED");

    const resolved = await connectionService.resolveActiveConnection("org_alpha_001");
    assert.equal(resolved.baseUrl, SANDBOX_CUSTOMERMATES_BASE_URL);
    assert.equal(resolved.sandboxMode, true);
    assert.equal(resolved.workspaceId, first.workspaceId);
  });

  it("supports live workspace provisioning with minted credentials and shared multi-workspace fallback", async () => {
    process.env.CRM_ENCRYPTION_KEY = "unit-test-crm-encryption-key-material";
    process.env.CUSTOMERMATES_BASE_URL = "https://crm.live.example";
    process.env.CUSTOMERMATES_PROVISIONING_API_KEY = "cm_live_master_1111";
    process.env.CUSTOMERMATES_WEBHOOK_SECRET = "cm_platform_webhook_secret_4321";
    process.env.CUSTOMERMATES_SANDBOX_MODE = "false";
    resetEnvCacheForTesting();

    const prismaMock = createInMemoryPrismaMock();
    prismaMock.seedOrg({
      id: "org_beta_002",
      name: "Beta Retail",
      slug: "beta-retail",
    });
    prismaMock.seedOrg({
      id: "org_gamma_003",
      name: "Gamma Foods",
      slug: "gamma-foods",
    });

    const client = new CustomerMatesClient();
    const platformService = new PlatformCrmService(
      prismaMock as unknown as PrismaService,
      client,
    );
    const connectionService = new CrmConnectionService(
      prismaMock as unknown as PrismaService,
      client,
      platformService,
    );

    // Avoid external DNS dependency by mocking CustomerMatesClient.provisionWorkspace + pingWorkspace behavior via fetch mock
    // Use loopback/private allowed so we only test HTTP protocol cleanly with fetch stub:
    process.env.CRM_ALLOW_PRIVATE_URLS = "true";
    resetEnvCacheForTesting();
    await platformService.upsertPlatformConfig(
      {
        isEnabled: true,
        baseUrl: "http://127.0.0.1:4999",
        provisioningApiKey: "cm_live_master_1111",
        webhookSecret: "cm_platform_webhook_secret_4321",
        defaultSandboxMode: false,
      },
      "admin_1",
    );

    const seenRequests: Array<{ url: string; workspaceHeader: string | null }> = [];
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      seenRequests.push({ url, workspaceHeader: headers["X-Workspace-Id"] ?? null });

      if (url.endsWith("/api/v1/workspaces")) {
        const parsedBody = JSON.parse(String(init?.body ?? "{}")) as { slug?: string };
        if (parsedBody.slug === "scace-beta-retail") {
          return new Response(
            JSON.stringify({
              id: "ws_minted_beta",
              slug: "scace-beta-retail",
              apiKey: "cm_ws_key_beta_9876",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        // Simulate shared multi-workspace server without /api/v1/workspaces admin route
        return new Response("Not Found", { status: 404 });
      }

      if (url.includes("/api/v1/contacts?limit=1")) {
        return new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const betaResult = await connectionService.provisionOrganizationWorkspace("org_beta_002");
    assert.equal(betaResult.provisioned, true);
    assert.equal(betaResult.workspaceId, "ws_minted_beta");
    const betaResolved = await connectionService.resolveActiveConnection("org_beta_002");
    assert.equal(betaResolved.apiKey, "cm_ws_key_beta_9876");
    assert.equal(betaResolved.workspaceId, "ws_minted_beta");

    const gammaResult = await connectionService.provisionOrganizationWorkspace("org_gamma_003");
    assert.equal(gammaResult.provisioned, true);
    assert.equal(gammaResult.workspaceId, "scace-gamma-foods");
    const gammaResolved = await connectionService.resolveActiveConnection("org_gamma_003");
    assert.equal(gammaResolved.apiKey, "cm_live_master_1111");
    assert.equal(gammaResolved.workspaceId, "scace-gamma-foods");

    // Verify webhook fallback signature checks against platform secret for shared workspaces
    const webhookService = new CrmWebhookService(
      prismaMock as unknown as PrismaService,
      undefined,
      platformService,
    );
    const payload = { event: "contact.updated", entityId: "c_101", deliveryId: "del_1" };
    const rawBody = Buffer.from(JSON.stringify(payload), "utf8");
    const sig = createHmac("sha256", "cm_platform_webhook_secret_4321")
      .update(rawBody)
      .digest("hex");

    const ingestResult = await webhookService.ingestWebhook(
      "org_gamma_003",
      rawBody,
      { "x-customermates-signature": `sha256=${sig}` },
      payload,
      "127.0.0.1",
    );
    assert.equal(ingestResult.accepted, true);
    assert.equal(prismaMock.getWebhookEvents().length, 1);

    // Ensure custom override is never overwritten by auto-provisioning unless explicitly reset
    await connectionService.upsertConnection(
      {
        organizationId: "org_beta_002",
        memberId: "m1",
        role: "owner",
        userId: "user_owner_1",
      },
      {
        baseUrl: "http://127.0.0.1:5050",
        apiKey: "custom_org_api_key_5555",
        workspaceId: "custom_ws_beta",
      },
    );

    const skipped = await connectionService.provisionOrganizationWorkspace("org_beta_002");
    assert.equal(skipped.status, "SKIPPED_CUSTOM_OVERRIDE");
    assert.equal(skipped.provisioned, false);

    const customStatus = await connectionService.getConnectionStatus({
      organizationId: "org_beta_002",
      memberId: "m1",
      role: "owner",
      userId: "user_owner_1",
    });
    assert.equal(customStatus.connectionMode, CrmConnectionMode.CUSTOM_OVERRIDE);
    assert.equal(customStatus.canResetToPlatform, true);

    const resetOutcome = await connectionService.resetToManagedConnection({
      organizationId: "org_beta_002",
      memberId: "m1",
      role: "owner",
      userId: "user_owner_1",
    });
    assert.equal(resetOutcome.provisioned, true);
    assert.equal(resetOutcome.workspaceId, "ws_minted_beta");
  });

  it("batch provisions missing and failed organization workspaces", async () => {
    process.env.CRM_ENCRYPTION_KEY = "unit-test-crm-encryption-key-material";
    process.env.CUSTOMERMATES_SANDBOX_MODE = "true";
    resetEnvCacheForTesting();

    const prismaMock = createInMemoryPrismaMock();
    prismaMock.seedOrg({ id: "org_1", name: "One Corp", slug: "one-corp" });
    prismaMock.seedOrg({ id: "org_2", name: "Two Corp", slug: "two-corp" });

    const client = new CustomerMatesClient();
    const platformService = new PlatformCrmService(
      prismaMock as unknown as PrismaService,
      client,
    );
    const connectionService = new CrmConnectionService(
      prismaMock as unknown as PrismaService,
      client,
      platformService,
    );

    // Simulate failed first attempt on org_1
    await prismaMock.raw.crmConnection.create({
      data: {
        organizationId: "org_1",
        connectionMode: CrmConnectionMode.PLATFORM_MANAGED,
        provisioningStatus: CrmProvisioningStatus.FAILED,
        baseUrl: SANDBOX_CUSTOMERMATES_BASE_URL,
        usesPlatformApiKey: true,
        isEnabled: false,
      },
    });

    const summary = await connectionService.provisionMissingWorkspaces("admin_1");
    assert.equal(summary.totalCandidates, 2);
    assert.equal(summary.provisionedCount, 2);
    assert.equal(summary.failedCount, 0);
  });

  it("supports upstream CustomerMates x-api-key + /api/v1/model/discover fallback, normalizes duplicate /api/v1 baseUrl, and allows testConnection when provisioning failed", async () => {
    process.env.CRM_ENCRYPTION_KEY = "unit-test-crm-encryption-key-material";
    process.env.CRM_ALLOW_PRIVATE_URLS = "true";
    process.env.CUSTOMERMATES_BASE_URL = "http://127.0.0.1:4998/api/v1";
    process.env.CUSTOMERMATES_PROVISIONING_API_KEY = "cm_v1_api_key_5555";
    process.env.CUSTOMERMATES_SANDBOX_MODE = "false";
    resetEnvCacheForTesting();

    const prismaMock = createInMemoryPrismaMock();
    prismaMock.seedOrg({
      id: "org_upstream_004",
      name: "Upstream CRM Org",
      slug: "upstream-crm",
    });

    const client = new CustomerMatesClient();
    const platformService = new PlatformCrmService(
      prismaMock as unknown as PrismaService,
      client,
    );
    const connectionService = new CrmConnectionService(
      prismaMock as unknown as PrismaService,
      client,
      platformService,
    );

    const seenCalls: Array<{
      url: string;
      method: string;
      apiKeyHeader: string | null;
      authHeader: string | null;
    }> = [];
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      seenCalls.push({
        url,
        method: init?.method ?? "GET",
        apiKeyHeader: headers["x-api-key"] ?? null,
        authHeader: headers.Authorization ?? headers.authorization ?? null,
      });

      // Mirror upstream CustomerMates AuthService.getSession(): any Bearer header
      // overrides x-api-key and fails 401 for non-OAuth API keys.
      if (headers.Authorization || headers.authorization) {
        return new Response(
          JSON.stringify({
            error: {
              kind: "authentication",
              issues: [{ code: "custom", path: [], message: "Not authenticated", customCode: "notAuthenticated" }],
            },
          }),
          { status: 401, headers: { "content-type": "application/json" } },
        );
      }

      if (url.endsWith("/api/v1/model/discover") && init?.method === "POST") {
        return new Response(JSON.stringify({ lists: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const provisionResult = await connectionService.provisionOrganizationWorkspace("org_upstream_004");
    assert.equal(provisionResult.provisioned, true);
    assert.equal(provisionResult.workspaceId, "scace-upstream-crm");
    // Must not double-prefix /api/v1/api/v1
    assert.equal(
      seenCalls.some((c) => c.url.includes("/api/v1/api/v1")),
      false,
    );
    assert.equal(
      seenCalls.every((c) => c.apiKeyHeader === "cm_v1_api_key_5555" && c.authHeader === null),
      true,
    );
    assert.equal(
      seenCalls.some((c) => c.url === "http://127.0.0.1:4998/api/v1/model/discover"),
      true,
    );

    // Simulate failed provisioning state and ensure testConnection probes platform runtime instead of throwing 412
    const existingConn = await prismaMock.raw.crmConnection.findFirst({
      where: { organizationId: "org_upstream_004" },
    });
    await prismaMock.raw.crmConnection.update({
      where: { id: String(existingConn?.id) },
      data: { provisioningStatus: CrmProvisioningStatus.FAILED },
    });

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/v1/model/discover") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            error: {
              kind: "authentication",
              issues: [{ code: "custom", path: [], message: "Not authenticated", customCode: "notAuthenticated" }],
            },
          }),
          { status: 401, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const testResult = await connectionService.testConnection({
      organizationId: "org_upstream_004",
      memberId: "m1",
      role: "owner",
      userId: "user_owner_1",
    });
    assert.equal(testResult.reachable, false);
    assert.match(testResult.detail, /rejected the API key/i);
    assert.match(testResult.detail, /notAuthenticated/i);
    assert.match(testResult.detail, /model\/discover/i);

    // Verify Bearer fallback works when an endpoint expects Authorization: Bearer without x-api-key
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url.includes("/api/v1/contacts?limit=1")) {
        if (headers.Authorization === "Bearer bearer_token_only_777" && !headers["x-api-key"]) {
          return new Response(JSON.stringify({ items: [] }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response("Unauthorized", { status: 401 });
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const bearerFallback = await client.pingWorkspace({
      organizationId: "org_upstream_004",
      baseUrl: "http://127.0.0.1:4998",
      workspaceId: "scace-upstream-crm",
      apiKey: "bearer_token_only_777",
      sandboxMode: false,
    });
    assert.equal(bearerFallback.reachable, true);

    // Double-404 with /api/v1/openapi reachable should report clear diagnostic hint
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/v1/openapi")) {
        return new Response(JSON.stringify({ openapi: "3.1.0" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const diagResult = await client.pingWorkspace({
      organizationId: "org_upstream_004",
      baseUrl: "http://127.0.0.1:4998",
      workspaceId: "scace-upstream-crm",
      apiKey: "cm_v1_api_key_5555",
      sandboxMode: false,
    });
    assert.equal(diagResult.reachable, false);
    assert.match(diagResult.detail, /openapi is reachable/i);
  });
});
