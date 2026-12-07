import "reflect-metadata";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { WorkflowAutomationType, WorkflowExecutionStatus } from "@scace/db";
import type { Client } from "@temporalio/client";
import { getEnv, type AppEnv } from "../config/env.js";
import type { PrismaService } from "../database/prisma.service.js";
import type { AnalyticsService } from "../observability/analytics.service.js";
import {
  resolveTemporalSettings,
  TemporalConnectionService,
} from "./temporal-connection.service.js";
import { TemporalService } from "./temporal.service.js";
import {
  WORKFLOW_CATALOG,
  buildOrgScheduleId,
  buildOrgWorkflowId,
  sanitizeWorkflowIdSegment,
} from "./temporal.types.js";

function makeBaseEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    ...getEnv(),
    TEMPORAL_ENABLED: false,
    TEMPORAL_ADDRESS: null,
    TEMPORAL_NAMESPACE: "default",
    TEMPORAL_TASK_QUEUE: "scace-org-workflows",
    TEMPORAL_TLS_ENABLED: false,
    TEMPORAL_SERVER_NAME_OVERRIDE: null,
    TEMPORAL_API_KEY: null,
    TEMPORAL_CLIENT_CERT_PEM: null,
    TEMPORAL_CLIENT_CERT_PATH: null,
    TEMPORAL_CLIENT_KEY_PEM: null,
    TEMPORAL_CLIENT_KEY_PATH: null,
    TEMPORAL_ROOT_CA_PEM: null,
    TEMPORAL_ROOT_CA_PATH: null,
    TEMPORAL_EMBEDDED_WORKER_ENABLED: true,
    TEMPORAL_CONNECT_TIMEOUT_MS: 3000,
    TEMPORAL_MAX_CONCURRENT_ACTIVITIES: 20,
    TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS: 20,
    ...overrides,
  };
}

function createMockPrisma() {
  const policies = new Map<string, any>();
  const runs = new Map<string, any>();
  let seq = 1;

  const raw = {
    organizationWorkflowPolicy: {
      findUnique: async ({ where }: any) => {
        const key = `${where.organizationId_workflowType.organizationId}:${where.organizationId_workflowType.workflowType}`;
        return policies.get(key) ?? null;
      },
      findMany: async ({ where }: any) =>
        [...policies.values()].filter(
          (p) => p.organizationId === where.organizationId,
        ),
      upsert: async ({ where, create, update }: any) => {
        const key = `${where.organizationId_workflowType.organizationId}:${where.organizationId_workflowType.workflowType}`;
        const existing = policies.get(key);
        const now = new Date();
        const next = existing
          ? { ...existing, ...update, updatedAt: now }
          : { id: `pol_${seq++}`, createdAt: now, updatedAt: now, ...create };
        policies.set(key, next);
        return next;
      },
      update: async ({ where, data }: any) => {
        const found = [...policies.values()].find((p) => p.id === where.id);
        if (!found) throw new Error("Policy not found");
        const updated = { ...found, ...data, updatedAt: new Date() };
        policies.set(`${found.organizationId}:${found.workflowType}`, updated);
        return updated;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [key, p] of policies.entries()) {
          if (
            p.organizationId === where.organizationId &&
            p.workflowType === where.workflowType
          ) {
            policies.set(key, { ...p, ...data, updatedAt: new Date() });
            count += 1;
          }
        }
        return { count };
      },
    },
    organizationWorkflowRun: {
      findFirst: async ({ where }: any) => {
        return (
          [...runs.values()].find(
            (r) =>
              r.organizationId === where.organizationId &&
              r.workflowId === where.workflowId,
          ) ?? null
        );
      },
      findMany: async ({ where, take }: any) => {
        const items = [...runs.values()].filter((r) => {
          if (r.organizationId !== where.organizationId) return false;
          if (where.workflowType && r.workflowType !== where.workflowType) return false;
          if (where.status && r.status !== where.status) return false;
          if (where.entityType && r.entityType !== where.entityType) return false;
          if (where.entityId && r.entityId !== where.entityId) return false;
          return true;
        });
        return take ? items.slice(0, take) : items;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = runs.get(where.workflowId);
        const now = new Date();
        const next = existing
          ? { ...existing, ...update, updatedAt: now }
          : {
              id: `run_${seq++}`,
              startedAt: now,
              createdAt: now,
              updatedAt: now,
              ...create,
            };
        runs.set(where.workflowId, next);
        return next;
      },
      update: async ({ where, data }: any) => {
        const found = [...runs.values()].find((r) => r.id === where.id);
        if (!found) throw new Error("Run not found");
        const next = { ...found, ...data, updatedAt: new Date() };
        runs.set(found.workflowId, next);
        return next;
      },
    },
  };

  return {
    prismaService: { raw, scoped: raw } as unknown as PrismaService,
    policies,
    runs,
  };
}

function createMockAnalytics(): AnalyticsService {
  return {
    captureDomainEvent: () => undefined,
  } as unknown as AnalyticsService;
}

describe("Temporal Global Integration & Organization Workflows", () => {
  it("resolves settings across disabled, self-hosted gRPC, Temporal Cloud API key, and mTLS PEMs", () => {
    const disabled = resolveTemporalSettings(makeBaseEnv());
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.mode, "DISABLED");

    const selfHosted = resolveTemporalSettings(
      makeBaseEnv({
        TEMPORAL_ENABLED: true,
        TEMPORAL_ADDRESS: "temporal.internal:7233",
        TEMPORAL_NAMESPACE: "scace-prod",
        TEMPORAL_TASK_QUEUE: "scace-global",
      }),
    );
    assert.equal(selfHosted.enabled, true);
    assert.equal(selfHosted.mode, "SELF_HOSTED");
    assert.equal(selfHosted.tlsEnabled, false);
    assert.equal(selfHosted.tls, undefined);

    const cloudApiKey = resolveTemporalSettings(
      makeBaseEnv({
        TEMPORAL_ENABLED: true,
        TEMPORAL_ADDRESS: "us-west-2.aws.api.temporal.io:7233",
        TEMPORAL_NAMESPACE: "scace.a1b2c",
        TEMPORAL_API_KEY: "tc_live_secret_token",
      }),
    );
    assert.equal(cloudApiKey.enabled, true);
    assert.equal(cloudApiKey.mode, "TEMPORAL_CLOUD");
    assert.equal(cloudApiKey.tlsEnabled, true);
    assert.equal(cloudApiKey.tls, true);
    assert.equal(cloudApiKey.apiKey, "tc_live_secret_token");

    const mtls = resolveTemporalSettings(
      makeBaseEnv({
        TEMPORAL_ENABLED: true,
        TEMPORAL_ADDRESS: "scace.a1b2c.tmprl.cloud:7233",
        TEMPORAL_CLIENT_CERT_PEM: "CERT_PEM\\nLINE2",
        TEMPORAL_CLIENT_KEY_PEM: "KEY_PEM\\nLINE2",
        TEMPORAL_ROOT_CA_PEM: "CA_PEM",
        TEMPORAL_SERVER_NAME_OVERRIDE: "scace.a1b2c.tmprl.cloud",
      }),
    );
    assert.equal(mtls.enabled, true);
    assert.equal(mtls.hasClientCertPair, true);
    assert.equal(mtls.tlsEnabled, true);
    assert.equal(typeof mtls.tls, "object");
    if (typeof mtls.tls === "object" && mtls.tls !== null) {
      assert.equal(Buffer.from(mtls.tls.clientCertPair!.crt).toString("utf8"), "CERT_PEM\nLINE2");
      assert.equal(Buffer.from(mtls.tls.clientCertPair!.key).toString("utf8"), "KEY_PEM\nLINE2");
      assert.equal(Buffer.from(mtls.tls.serverRootCACertificate!).toString("utf8"), "CA_PEM");
      assert.equal(mtls.tls.serverNameOverride, "scace.a1b2c.tmprl.cloud");
    }

    assert.throws(
      () =>
        resolveTemporalSettings(
          makeBaseEnv({
            TEMPORAL_ENABLED: true,
            TEMPORAL_ADDRESS: "localhost:7233",
            TEMPORAL_CLIENT_CERT_PEM: "ONLY_CERT",
          }),
        ),
      /both client certificate and client private key/i,
    );
  });

  it("builds deterministic tenant-prefixed workflow and schedule IDs", () => {
    assert.equal(sanitizeWorkflowIdSegment("  org 123/abc!  "), "org-123-abc");
    assert.equal(
      buildOrgWorkflowId("org_1", "ORDER_FULFILLMENT", "ord_99"),
      "org:org_1:ORDER_FULFILLMENT:ord_99",
    );
    assert.equal(
      buildOrgScheduleId("org_1", "EXPIRY_SCAN"),
      "org-schedule:org_1:EXPIRY_SCAN",
    );
  });

  it("records graceful offline fallback when Temporal global client is unavailable", async () => {
    const { prismaService, runs } = createMockPrisma();
    const conn = {
      isActive: () => false,
      getSettings: () => resolveTemporalSettings(makeBaseEnv()),
      getStatus: () => ({
        enabled: false,
        connected: false,
        mode: "DISABLED" as const,
        address: null,
        namespace: "default",
        taskQueue: "scace-org-workflows",
        tlsEnabled: false,
        authMode: "NONE" as const,
        embeddedWorkerEnabled: true,
        lastError: null,
        lastConnectedAt: null,
      }),
      getClient: async () => null,
    } as unknown as TemporalConnectionService;

    const service = new TemporalService(prismaService, conn, createMockAnalytics());
    const result = await service.startOrderFulfillmentWorkflow({
      organizationId: "org_offline",
      orderId: "ord_100",
      orderNumber: "ORD-100",
      requiresPayment: true,
    });

    assert.equal(result.started, false);
    assert.equal(result.fallback, true);
    assert.equal(result.status, WorkflowExecutionStatus.FALLBACK_EXECUTED);
    const savedRun = runs.get("org:org_offline:ORDER_FULFILLMENT:ord_100");
    assert.ok(savedRun);
    assert.equal(savedRun.status, WorkflowExecutionStatus.FALLBACK_EXECUTED);
  });

  it("starts programmatic workflows on the global Temporal client and isolates runs by organization", async () => {
    const { prismaService, policies, runs } = createMockPrisma();

    const startedCalls: Array<{ workflowType: string; opts: any }> = [];
    const signalsSent: Array<{ workflowId: string; signalName: string; args: any[] }> = [];
    const queriesSent: Array<{ workflowId: string; queryName: string }> = [];
    const cancelledIds: string[] = [];

    const mockClient = {
      workflow: {
        start: async (workflowType: string, opts: any) => {
          startedCalls.push({ workflowType, opts });
          return { firstExecutionRunId: `run_exec_${startedCalls.length}` };
        },
        getHandle: (workflowId: string) => ({
          signal: async (signalName: string, ...args: any[]) => {
            signalsSent.push({ workflowId, signalName, args });
          },
          query: async (queryName: string) => {
            queriesSent.push({ workflowId, queryName });
            return { ok: true };
          },
          cancel: async () => {
            cancelledIds.push(workflowId);
          },
          describe: async () => ({
            status: { name: "RUNNING" },
            runId: "run_exec_1",
            startTime: new Date(),
            closeTime: null,
            historyLength: 4,
          }),
        }),
      },
      schedule: {
        getHandle: () => ({
          describe: async () => {
            const err = new Error("not found");
            err.name = "ScheduleNotFoundError";
            throw err;
          },
          trigger: async () => undefined,
        }),
        create: async () => undefined,
      },
    } as unknown as Client;

    const conn = {
      isActive: () => true,
      getSettings: () =>
        resolveTemporalSettings(
          makeBaseEnv({
            TEMPORAL_ENABLED: true,
            TEMPORAL_ADDRESS: "localhost:7233",
            TEMPORAL_TASK_QUEUE: "scace-global-queue",
          }),
        ),
      getStatus: () => ({
        enabled: true,
        connected: true,
        mode: "SELF_HOSTED" as const,
        address: "localhost:7233",
        namespace: "default",
        taskQueue: "scace-global-queue",
        tlsEnabled: false,
        authMode: "NONE" as const,
        embeddedWorkerEnabled: true,
        lastError: null,
        lastConnectedAt: new Date().toISOString(),
      }),
      getClient: async () => mockClient,
    } as unknown as TemporalConnectionService;

    const service = new TemporalService(prismaService, conn, createMockAnalytics());

    // Start order fulfillment workflow for org_1
    const started = await service.startOrderFulfillmentWorkflow({
      organizationId: "org_1",
      orderId: "ord_1",
      orderNumber: "SO-1001",
      channel: "B2B",
      requiresPayment: true,
      triggeredByUserId: "usr_1",
    });

    assert.equal(started.started, true);
    assert.equal(started.workflowId, "org:org_1:ORDER_FULFILLMENT:ord_1");
    assert.equal(startedCalls[0]?.workflowType, "orderFulfillmentWorkflow");
    assert.equal(startedCalls[0]?.opts.taskQueue, "scace-global-queue");
    assert.ok(runs.has("org:org_1:ORDER_FULFILLMENT:ord_1"));

    // Signal payment & query for org_1 succeeds
    await service.signalOrderPaymentConfirmed("org_1", "ord_1", {
      paymentMethod: "CASH",
      amountCents: 5000,
    });
    assert.equal(signalsSent.length, 1);
    assert.equal(signalsSent[0]?.signalName, "orderPaymentConfirmed");

    const queried = await service.queryOrganizationWorkflow(
      "org_1",
      "org:org_1:ORDER_FULFILLMENT:ord_1",
      "getOrderWorkflowState",
    );
    assert.equal(queried.available, true);
    assert.equal(queriesSent[0]?.queryName, "getOrderWorkflowState");

    // Cross-tenant access by org_2 MUST fail with NotFoundException
    await assert.rejects(
      () =>
        service.signalOrganizationWorkflow(
          "org_2",
          "org:org_1:ORDER_FULFILLMENT:ord_1",
          "orderPaymentConfirmed",
        ),
      NotFoundException,
    );
    await assert.rejects(
      () =>
        service.cancelOrganizationWorkflow(
          "org_2",
          "org:org_1:ORDER_FULFILLMENT:ord_1",
        ),
      NotFoundException,
    );

    // Disabled policy blocks starting new executions
    policies.set("org_1:PRODUCTION_BATCH", {
      id: "pol_disabled",
      organizationId: "org_1",
      workflowType: WorkflowAutomationType.PRODUCTION_BATCH,
      isEnabled: false,
      scheduleEnabled: false,
    });

    const skipped = await service.startProductionBatchWorkflow({
      organizationId: "org_1",
      batchId: "batch_9",
    });
    assert.equal(skipped.started, false);
    assert.equal((skipped as { reason?: string }).reason, "POLICY_DISABLED");

    // Cancelling own workflow succeeds
    const cancelled = await service.cancelOrganizationWorkflow(
      "org_1",
      "org:org_1:ORDER_FULFILLMENT:ord_1",
    );
    assert.equal(cancelled.cancelled, true);
    assert.deepEqual(cancelledIds, ["org:org_1:ORDER_FULFILLMENT:ord_1"]);
  });

  it("validates and syncs per-organization Temporal schedules", async () => {
    const { prismaService } = createMockPrisma();
    const createdSchedules: any[] = [];
    const updatedSchedules: any[] = [];

    const mockClient = {
      schedule: {
        getHandle: (scheduleId: string) => ({
          describe: async () => {
            if (!createdSchedules.some((s) => s.scheduleId === scheduleId)) {
              const err: any = new Error("Schedule not found");
              err.name = "ScheduleNotFoundError";
              // Simulate ScheduleNotFoundError prototype check cleanly via direct throws or matching ScheduleService check
              throw Object.assign(err, { constructor: { name: "ScheduleNotFoundError" } });
            }
            return { scheduleId };
          },
          update: async (fn: (prev: any) => any) => {
            updatedSchedules.push(fn({ state: {} }));
          },
        }),
        create: async (payload: any) => {
          createdSchedules.push(payload);
        },
      },
    } as unknown as Client;

    const conn = {
      isActive: () => true,
      getSettings: () =>
        resolveTemporalSettings(
          makeBaseEnv({
            TEMPORAL_ENABLED: true,
            TEMPORAL_ADDRESS: "localhost:7233",
          }),
        ),
      getStatus: () => ({}),
      getClient: async () => mockClient,
    } as unknown as TemporalConnectionService;

    const service = new TemporalService(prismaService, conn, createMockAnalytics());

    // Event-only workflow rejects scheduleEnabled: true
    await assert.rejects(
      () =>
        service.upsertPolicy("org_1", "ORDER_FULFILLMENT", {
          scheduleEnabled: true,
          intervalMinutes: 15,
        }),
      BadRequestException,
    );

    // Scheduled workflow requires cron or interval when scheduleEnabled is true
    await assert.rejects(
      () =>
        service.upsertPolicy("org_1", "EXPIRY_SCAN", {
          scheduleEnabled: true,
          cronExpression: null,
          intervalMinutes: null,
        }),
      BadRequestException,
    );

    // Disabled policy throws ConflictException on manual policy trigger
    await service.upsertPolicy("org_1", "CRM_SYNC", {
      isEnabled: false,
      scheduleEnabled: false,
    });
    await assert.rejects(
      () => service.triggerPolicyNow("org_1", "CRM_SYNC"),
      ConflictException,
    );
  });

  it("orchestrates PREORDER_PRODUCTION workflow start, signals, state query, and inventory restock event bridge", async () => {
    const { prismaService, runs } = createMockPrisma();
    const pausedOrders = [
      { id: "ord_pre_1", organizationId: "org_1", planningStatus: "AWAITING_RESTOCK", locationId: "loc_1" },
    ];
    (prismaService.raw as any).order = {
      findMany: async ({ where }: any) =>
        pausedOrders.filter(
          (o) =>
            o.organizationId === where.organizationId &&
            o.planningStatus === where.planningStatus &&
            (!where.locationId || o.locationId === where.locationId),
        ),
    };

    const catalogEntry = WORKFLOW_CATALOG.find(
      (c) => c.workflowType === "PREORDER_PRODUCTION",
    );
    assert.ok(catalogEntry);
    assert.deepEqual(catalogEntry.signals, [
      "materialsRestocked",
      "scheduleUpdated",
      "productionCompleted",
      "cancelPreorderWorkflow",
    ]);
    assert.deepEqual(catalogEntry.queries, ["getPreorderWorkflowState"]);

    const startedCalls: Array<{ workflowType: string; opts: any }> = [];
    const signalsSent: Array<{ workflowId: string; signalName: string; args: any[] }> = [];
    const queriesSent: Array<{ workflowId: string; queryName: string }> = [];

    const mockClient = {
      workflow: {
        start: async (workflowType: string, opts: any) => {
          startedCalls.push({ workflowType, opts });
          return { firstExecutionRunId: `run_pre_${startedCalls.length}` };
        },
        getHandle: (workflowId: string) => ({
          signal: async (signalName: string, ...args: any[]) => {
            signalsSent.push({ workflowId, signalName, args });
          },
          query: async (queryName: string) => {
            queriesSent.push({ workflowId, queryName });
            return {
              orderId: "ord_pre_1",
              orderNumber: "PRE-2001",
              stage: "IN_PRODUCTION",
              materialsReady: true,
              shortfalls: [],
              workItemIds: ["wi_1"],
              assignedShiftIds: ["sh_1"],
              assignedStaffIds: ["staff_1"],
              cancelled: false,
            };
          },
        }),
      },
    } as unknown as Client;

    const conn = {
      isActive: () => true,
      getSettings: () =>
        resolveTemporalSettings(
          makeBaseEnv({
            TEMPORAL_ENABLED: true,
            TEMPORAL_ADDRESS: "localhost:7233",
          }),
        ),
      getStatus: () => ({}),
      getClient: async () => mockClient,
    } as unknown as TemporalConnectionService;

    const service = new TemporalService(prismaService, conn, createMockAnalytics());

    const started = await service.startPreorderProductionWorkflow({
      organizationId: "org_1",
      orderId: "ord_pre_1",
      orderNumber: "PRE-2001",
      locationId: "loc_1",
      autoAssignOperators: true,
      maxStaffUtilizationPct: 85,
      triggeredByUserId: "usr_1",
    });

    assert.equal(started.started, true);
    assert.equal(started.workflowId, "org:org_1:PREORDER_PRODUCTION:ord_pre_1");
    assert.equal(startedCalls[0]?.workflowType, "preorderProductionWorkflow");
    assert.ok(runs.has("org:org_1:PREORDER_PRODUCTION:ord_pre_1"));

    // Fallback signal when no restock handler is registered yet
    await service.notifyInventoryRestocked({
      organizationId: "org_1",
      itemIds: ["item_raw_brass"],
      locationId: "loc_1",
      restockSource: "ADJUSTMENT",
    });
    assert.equal(signalsSent.length, 1);
    assert.equal(signalsSent[0]?.signalName, "materialsRestocked");

    // Registered restock handler intercepts inventory restock notifications cleanly
    const handledEvents: any[] = [];
    service.registerPreorderRestockHandler(async (ev) => {
      handledEvents.push(ev);
      return { checkedOrders: 1, resumedOrderIds: ["ord_pre_1"] };
    });

    const hookResult = await service.notifyInventoryRestocked({
      organizationId: "org_1",
      itemIds: ["item_raw_brass"],
      locationId: "loc_1",
      restockSource: "DELIVERY_ACCEPT",
    });
    assert.equal(handledEvents.length, 1);
    assert.deepEqual(hookResult, { checkedOrders: 1, resumedOrderIds: ["ord_pre_1"] });

    // Schedule update, production completed, query state, and cancellation signals
    await service.signalPreorderScheduleUpdated("org_1", "ord_pre_1", {
      workItemIds: ["wi_1"],
      assignedShiftIds: ["sh_1"],
      assignedStaffIds: ["staff_1"],
    });
    await service.signalPreorderProductionCompleted("org_1", "ord_pre_1", {
      batchId: "pb_1",
    });
    await service.cancelPreorderProductionWorkflow("org_1", "ord_pre_1", "Customer cancelled");

    assert.deepEqual(
      signalsSent.map((s) => s.signalName),
      [
        "materialsRestocked",
        "scheduleUpdated",
        "productionCompleted",
        "cancelPreorderWorkflow",
      ],
    );

    const state = await service.queryPreorderWorkflowState("org_1", "ord_pre_1");
    assert.equal(state?.stage, "IN_PRODUCTION");
    assert.equal(queriesSent[0]?.queryName, "getPreorderWorkflowState");
  });
});
