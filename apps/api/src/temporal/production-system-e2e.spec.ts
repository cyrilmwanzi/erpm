import "reflect-metadata";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  OrderPlanningStatus,
  ProductionBatchStatus,
  PurchaseOrderStatus,
  WorkflowAutomationType,
  WorkflowExecutionStatus,
} from "@scace/db";
import type { Client } from "@temporalio/client";
import { getEnv, type AppEnv } from "../config/env.js";
import type { PrismaService } from "../database/prisma.service.js";
import type { AnalyticsService } from "../observability/analytics.service.js";
import { OrgBillingService } from "../billing/org-billing.service.js";
import { TemporalConnectionService } from "./temporal-connection.service.js";
import { TemporalService } from "./temporal.service.js";
import { WorkflowsController } from "./workflows.controller.js";
import * as WorkflowExports from "./workflows/index.js";
import {
  TEMPORAL_WORKFLOW_NAMES,
  WORKFLOW_AUTOMATION_TYPES,
  WORKFLOW_CATALOG,
  WORKFLOW_PROVISIONING_BUNDLES,
  buildOrgScheduleId,
  buildOrgWorkflowId,
} from "./temporal.types.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

function makeEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    ...getEnv(),
    TEMPORAL_ENABLED: true,
    TEMPORAL_ADDRESS: "localhost:7233",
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
    TEMPORAL_EMBEDDED_WORKER_ENABLED: false,
    TEMPORAL_CONNECT_TIMEOUT_MS: 3000,
    TEMPORAL_MAX_CONCURRENT_ACTIVITIES: 20,
    TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS: 20,
    ...overrides,
  };
}

function createHarness() {
  const policies = new Map<string, any>();
  const runs = new Map<string, any>();
  const customWorkflows = new Map<string, any>();
  let seq = 1;

  const started: Array<{ workflowName: string; workflowId: string; args: unknown[] }> = [];
  const signals: Array<{ workflowId: string; signalName: string; payload: unknown }> = [];
  const queries: Array<{ workflowId: string; queryName: string; payload: unknown }> = [];
  const cancelled: string[] = [];
  const schedules = new Map<string, any>();

  const mockClient = {
    workflow: {
      start: async (workflowName: string, opts: any) => {
        started.push({
          workflowName,
          workflowId: opts.workflowId,
          args: opts.args,
        });
        return {
          workflowId: opts.workflowId,
          firstExecutionRunId: `run_${seq++}`,
        };
      },
      getHandle: (workflowId: string) => ({
        signal: async (signalName: string, payload?: unknown) => {
          signals.push({ workflowId, signalName, payload });
        },
        query: async (queryName: string, payload?: unknown) => {
          queries.push({ workflowId, queryName, payload });
          return { workflowId, queryName, ok: true };
        },
        cancel: async () => {
          cancelled.push(workflowId);
        },
        describe: async () => ({
          status: { name: "RUNNING" },
          runId: `run_live_${workflowId}`,
          startTime: new Date(),
          closeTime: undefined,
          historyLength: 4,
        }),
      }),
    },
    schedule: {
      create: async (opts: any) => {
        schedules.set(opts.scheduleId, { ...opts, paused: Boolean(opts.state?.paused) });
      },
      getHandle: (scheduleId: string) => ({
        describe: async () => {
          const s = schedules.get(scheduleId);
          if (!s) {
            const err = new Error(`Schedule ${scheduleId} not found`);
            err.name = "ScheduleNotFoundError";
            throw err;
          }
          return s;
        },
        update: async (updater: any) => {
          const existing = schedules.get(scheduleId);
          const next = updater(existing);
          schedules.set(scheduleId, { ...existing, ...next });
        },
        pause: async () => {
          const existing = schedules.get(scheduleId);
          if (existing) existing.paused = true;
        },
        unpause: async () => {
          const existing = schedules.get(scheduleId);
          if (existing) existing.paused = false;
        },
        trigger: async () => {
          started.push({
            workflowName: "SCHEDULE_TRIGGER",
            workflowId: scheduleId,
            args: [],
          });
        },
        delete: async () => {
          schedules.delete(scheduleId);
        },
      }),
    },
  } as unknown as Client;

  const prismaRaw = {
    organizationWorkflowPolicy: {
      findUnique: async ({ where }: any) => {
        const key = `${where.organizationId_workflowType.organizationId}:${where.organizationId_workflowType.workflowType}`;
        return policies.get(key) ?? null;
      },
      findMany: async ({ where }: any) =>
        [...policies.values()].filter((p) => p.organizationId === where.organizationId),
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
        const existing = [...policies.values()].find((p) => p.id === where.id);
        if (!existing) throw new Error("Policy not found");
        const next = { ...existing, ...data, updatedAt: new Date() };
        policies.set(`${existing.organizationId}:${existing.workflowType}`, next);
        return next;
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
      findFirst: async ({ where }: any) =>
        [...runs.values()].find(
          (r) =>
            r.organizationId === where.organizationId &&
            (!where.workflowId || r.workflowId === where.workflowId),
        ) ?? null,
      findMany: async ({ where, take }: any) => {
        const filtered = [...runs.values()].filter((r) => {
          if (r.organizationId !== where.organizationId) return false;
          if (where.workflowType && r.workflowType !== where.workflowType) return false;
          if (where.status && r.status !== where.status) return false;
          if (where.entityType && r.entityType !== where.entityType) return false;
          if (where.entityId && r.entityId !== where.entityId) return false;
          return true;
        });
        filtered.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
        return typeof take === "number" ? filtered.slice(0, take) : filtered;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = runs.get(where.workflowId);
        const next = existing
          ? { ...existing, ...update, updatedAt: new Date() }
          : {
              id: `runrec_${seq++}`,
              startedAt: new Date(),
              completedAt: null,
              errorMessage: null,
              ...create,
            };
        runs.set(where.workflowId, next);
        return next;
      },
      update: async ({ where, data }: any) => {
        const existing = [...runs.values()].find((r) => r.id === where.id);
        if (!existing) throw new Error("Run not found");
        const next = { ...existing, ...data };
        runs.set(existing.workflowId, next);
        return next;
      },
      count: async ({ where }: any) =>
        [...runs.values()].filter((r) => {
          if (r.organizationId !== where.organizationId) return false;
          if (where.status && r.status !== where.status) return false;
          if (where.workflowType && r.workflowType !== where.workflowType) return false;
          return true;
        }).length,
    },
    organizationCustomWorkflow: {
      findMany: async ({ where }: any) =>
        [...customWorkflows.values()].filter(
          (w) => w.organizationId === where.organizationId,
        ),
      findFirst: async ({ where }: any) =>
        [...customWorkflows.values()].find(
          (w) =>
            w.organizationId === where.organizationId &&
            (!where.id || w.id === where.id) &&
            (!where.code || w.code === where.code),
        ) ?? null,
      create: async ({ data }: any) => {
        const now = new Date();
        const item = {
          id: `cwf_${seq++}`,
          createdAt: now,
          updatedAt: now,
          lastTriggeredAt: null,
          lastCompletedAt: null,
          lastStatus: null,
          lastError: null,
          temporalScheduleId: null,
          ...data,
        };
        customWorkflows.set(item.id, item);
        return item;
      },
      update: async ({ where, data }: any) => {
        const existing = customWorkflows.get(where.id);
        if (!existing) throw new Error("Custom workflow not found");
        const next = { ...existing, ...data, updatedAt: new Date() };
        customWorkflows.set(existing.id, next);
        return next;
      },
      delete: async ({ where }: any) => {
        const existing = customWorkflows.get(where.id);
        customWorkflows.delete(where.id);
        return existing;
      },
    },
  };

  const prisma = { raw: prismaRaw, scoped: prismaRaw } as unknown as PrismaService;
  const analytics = { captureDomainEvent: () => undefined } as unknown as AnalyticsService;
  const conn = new TemporalConnectionService();
  const envSettings = makeEnv();
  (conn as any).getSettings = () => ({
    enabled: envSettings.TEMPORAL_ENABLED,
    address: envSettings.TEMPORAL_ADDRESS,
    namespace: envSettings.TEMPORAL_NAMESPACE,
    taskQueue: envSettings.TEMPORAL_TASK_QUEUE,
    tlsEnabled: false,
    authMode: "NONE",
    mode: "SELF_HOSTED",
    embeddedWorkerEnabled: false,
    connectTimeoutMs: envSettings.TEMPORAL_CONNECT_TIMEOUT_MS,
    maxConcurrentActivities: envSettings.TEMPORAL_MAX_CONCURRENT_ACTIVITIES,
    maxConcurrentWorkflowTasks: envSettings.TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS,
  });
  (conn as any).getClient = async () => mockClient;
  (conn as any).isConnected = () => true;

  const temporalService = new TemporalService(prisma, conn, analytics);
  const controller = new WorkflowsController(temporalService);

  return {
    temporalService,
    controller,
    started,
    signals,
    queries,
    cancelled,
    schedules,
    policies,
    runs,
    customWorkflows,
  };
}

function makeTenant(
  organizationId: string,
  userId: string,
  role = "owner",
): AuthenticatedOrganization {
  return {
    organizationId,
    memberId: `mem_${organizationId}_${userId}`,
    role,
    userId,
    authMethod: "BEARER_SESSION",
    isServicePrincipal: false,
  };
}

describe("Production System E2E: All 14 Temporal Workflows, Signal Wiring & Multi-Org Isolation", () => {
  it("1. Exposes all 14 workflow automation types, catalog schemas, workflow exports, and bound activities", () => {
    assert.equal(WORKFLOW_AUTOMATION_TYPES.length, 14);
    assert.equal(WORKFLOW_CATALOG.length, 14);

    for (const wfType of WORKFLOW_AUTOMATION_TYPES) {
      const fnName = TEMPORAL_WORKFLOW_NAMES[wfType];
      assert.ok(fnName, `Missing workflow function mapping for ${wfType}`);
      assert.equal(
        typeof (WorkflowExports as Record<string, unknown>)[fnName],
        "function",
        `Workflow function ${fnName} is not exported from workflows/index.ts`,
      );
      const catalogItem = WORKFLOW_CATALOG.find((c) => c.workflowType === wfType);
      assert.ok(catalogItem, `Missing catalog entry for ${wfType}`);
      assert.ok(catalogItem.stages.length > 0, `${wfType} should define stages`);
    }

    // Verify all 4 provisioning bundles reference valid workflow types
    const bundleCodes = WORKFLOW_PROVISIONING_BUNDLES.map((b) => b.code).sort();
    assert.deepEqual(bundleCodes, [
      "COMMERCE",
      "FULL_ENTERPRISE",
      "STARTER",
      "WORKFORCE",
    ]);

    // Verify every activities.<name>() call inside compiled workflow source files exists in TemporalActivitiesService
    const srcRoot = resolve(__dirname, "../../src/temporal");
    const wfDir = resolve(srcRoot, "workflows");
    const wfFiles = readdirSync(wfDir).filter((f) => f.endsWith(".ts") && f !== "index.ts");
    const calledActivities = new Set<string>();
    for (const file of wfFiles) {
      const content = readFileSync(resolve(wfDir, file), "utf8");
      for (const m of content.matchAll(/activities\.([a-zA-Z0-9_]+)\s*\(/g)) {
        if (m[1]) calledActivities.add(m[1]);
      }
    }
    const activitiesSrc = readFileSync(resolve(srcRoot, "temporal-activities.service.ts"), "utf8");
    const boundIdx = activitiesSrc.indexOf("createBoundActivities");
    assert.ok(boundIdx > 0, "createBoundActivities must exist");
    const boundBlock = activitiesSrc.slice(boundIdx);
    for (const activityName of calledActivities) {
      assert.ok(
        boundBlock.includes(`${activityName}:`) ||
          boundBlock.includes(`${activityName} =`) ||
          new RegExp(`\\b${activityName}\\s*,`).test(boundBlock),
        `Activity "${activityName}" is called by workflows but missing from createBoundActivities()`,
      );
    }
  });

  it("2. Provisions bundles, enforces policies & deduplication, resets policies, and runs all 14 workflow types", async () => {
    const h = createHarness();
    const orgA = makeTenant("org_alpha", "user_a");

    const provisioned = await h.controller.provisionWorkflows(orgA, {
      bundle: "FULL_ENTERPRISE",
      enableSchedules: true,
      timezone: "UTC",
    });
    assert.equal(provisioned.provisionedCount, 13);

    // Disable ORDER_FULFILLMENT policy and confirm execution is skipped
    await h.controller.upsertPolicy(orgA, "ORDER_FULFILLMENT", {
      isEnabled: false,
      scheduleEnabled: false,
    });
    const skipped = await h.controller.startWorkflow(orgA, {
      workflowType: "ORDER_FULFILLMENT",
      entityType: "Order",
      entityId: "ord_skipped",
      input: { orderId: "ord_skipped" },
    });
    assert.equal(skipped.started, false);
    assert.equal((skipped as any).reason, "POLICY_DISABLED");

    // Reset ORDER_FULFILLMENT back to catalog defaults -> re-enabled
    const reset = await h.controller.resetPolicy(orgA, "ORDER_FULFILLMENT");
    assert.equal(reset.policy.isEnabled, true);

    // Start all 13 built-in workflow types and verify tenant-scoped workflow IDs
    for (const wfType of WORKFLOW_AUTOMATION_TYPES) {
      if (wfType === "CUSTOM_RULE") continue;
      const res = await h.controller.startWorkflow(orgA, {
        workflowType: wfType,
        entityType: "Entity",
        entityId: `ent_${wfType.toLowerCase()}`,
        allowDuplicate: false,
        forceRun: true,
        input: { ref: wfType },
      });
      assert.equal(res.started, true, `Failed to start ${wfType}`);
      assert.ok(
        res.workflowId?.startsWith(`org:org_alpha:${wfType}:`),
        `Workflow ID ${res.workflowId} must be scoped to org_alpha`,
      );
    }

    // Deduplication check: restarting active ORDER_FULFILLMENT without forceRun deduplicates
    const deduped = await h.controller.startWorkflow(orgA, {
      workflowType: "ORDER_FULFILLMENT",
      entityType: "Order",
      entityId: "ent_order_fulfillment",
      allowDuplicate: false,
      input: { orderId: "ent_order_fulfillment" },
    });
    assert.equal(deduped.started, false);
    assert.equal((deduped as any).deduplicated, true);

    // Create, update, manually trigger, and delete a CUSTOM_RULE workflow
    const custom = await h.controller.createCustomWorkflow(orgA, {
      code: "LOW_STOCK_ESCALATE",
      name: "Low Stock Escalation Rule",
      triggerType: "LOW_STOCK_THRESHOLD",
      isEnabled: true,
      scheduleEnabled: false,
      steps: [
        {
          type: "NOTIFY_ROLES",
          label: "Alert managers",
          config: { roles: ["owner", "admin", "manager"] },
        },
      ],
    });
    assert.ok(custom.workflow.id);
    const updatedCustom = await h.controller.updateCustomWorkflow(
      orgA,
      custom.workflow.id,
      {
        name: "Low Stock Critical Escalation",
      },
    );
    assert.equal(updatedCustom.workflow.name, "Low Stock Critical Escalation");

    const customTriggered = await h.controller.triggerCustomWorkflow(
      orgA,
      custom.workflow.id,
    );
    assert.equal(customTriggered.started, true);
    assert.ok(
      customTriggered.workflowId?.startsWith("org:org_alpha:CUSTOM_RULE:"),
    );

    const overview = await h.controller.getOverview(orgA);
    assert.equal(overview.customWorkflows.length, 1);
    assert.ok(overview.metrics.totals.totalRuns >= 14);

    await h.controller.deleteCustomWorkflow(orgA, custom.workflow.id);
    const listAfterDelete = await h.controller.listCustomWorkflows(orgA);
    assert.equal(listAfterDelete.items.length, 0);
  });

  it("3. Wires newly added cancellation and QC signal helpers with tenant-scoped workflow IDs", async () => {
    const h = createHarness();
    const orgId = "org_ops";

    await h.temporalService.cancelOrderFulfillmentWorkflow(orgId, "ord_100", "Customer cancelled");
    await h.temporalService.cancelProcurementWorkflow(orgId, "po_200", "Supplier out of stock");
    await h.temporalService.signalProductionQcPassed(orgId, "bat_300");
    await h.temporalService.cancelProductionBatchWorkflow(orgId, "bat_301", "QC scrap");

    assert.deepEqual(
      h.signals.map((s) => ({ workflowId: s.workflowId, signalName: s.signalName })),
      [
        {
          workflowId: buildOrgWorkflowId(orgId, "ORDER_FULFILLMENT", "ord_100"),
          signalName: "cancelOrderWorkflow",
        },
        {
          workflowId: buildOrgWorkflowId(orgId, "PROCUREMENT_LIFECYCLE", "po_200"),
          signalName: "cancelProcurementWorkflow",
        },
        {
          workflowId: buildOrgWorkflowId(orgId, "PRODUCTION_BATCH", "bat_300"),
          signalName: "qcPassed",
        },
        {
          workflowId: buildOrgWorkflowId(orgId, "PRODUCTION_BATCH", "bat_301"),
          signalName: "cancelProductionWorkflow",
        },
      ],
    );

    // Verify OrgBillingService signals BOTH subscription.id and invoice.id when distinct
    const billingSignals: Array<{ orgId: string; id: string }> = [];
    const mockBillingSvc = new OrgBillingService(
      {} as PrismaService,
      {
        evaluateOrganizationEntitlement: async () => ({}),
      } as any,
      {
        queryStkStatusAndReconcile: async () => ({
          subscription: { id: "sub_new_99" },
          invoice: { id: "inv_orig_11" },
        }),
        simulateStkCallback: async () => ({
          subscription: { id: "sub_new_99" },
          invoice: { id: "inv_orig_11" },
        }),
      } as any,
      {
        signalBillingPaymentReceived: async (o: string, id: string) => {
          billingSignals.push({ orgId: o, id });
        },
      } as any,
    );

    const billingTenant = makeTenant("org_ops", "user_owner");
    await mockBillingSvc.queryMpesaPaymentStatus(billingTenant, "tx_1");
    await mockBillingSvc.simulateMpesaCallback(billingTenant, { transactionId: "tx_1" });
    await new Promise((r) => setImmediate(r));

    assert.deepEqual(billingSignals, [
      { orgId: "org_ops", id: "sub_new_99" },
      { orgId: "org_ops", id: "inv_orig_11" },
      { orgId: "org_ops", id: "sub_new_99" },
      { orgId: "org_ops", id: "inv_orig_11" },
    ]);
  });

  it("4. Strictly isolates Org A and Org B workflows, schedules, custom rules, signals, and cancellations", async () => {
    const h = createHarness();
    const orgA = makeTenant("org_alpha", "user_a");
    const orgB = makeTenant("org_beta", "user_b");

    // Org A provisions and starts a workflow + custom rule
    await h.controller.provisionWorkflows(orgA, {
      bundle: "COMMERCE",
      enableSchedules: true,
    });
    const runA = await h.controller.startWorkflow(orgA, {
      workflowType: "PRODUCTION_BATCH",
      entityType: "ProductionBatch",
      entityId: "bat_secret_a",
      input: { batchId: "bat_secret_a" },
    });
    assert.ok(runA.workflowId);

    const customA = await h.controller.createCustomWorkflow(orgA, {
      code: "ORG_A_ONLY_RULE",
      name: "Org A Private Rule",
      triggerType: "MANUAL",
      steps: [{ type: "AUDIT_CHECKPOINT", label: "Record", config: {} }],
    });

    // Org B cannot read, signal, query, or cancel Org A's workflow even with exact workflowId
    await assert.rejects(
      () => h.controller.getRun(orgB, runA.workflowId!),
      NotFoundException,
    );
    await assert.rejects(
      () =>
        h.controller.signalWorkflow(orgB, runA.workflowId!, {
          signalName: "batchCompleted",
        }),
      NotFoundException,
    );
    await assert.rejects(
      () =>
        h.temporalService.queryOrganizationWorkflow(
          orgB.organizationId,
          runA.workflowId!,
          "getProductionWorkflowState",
        ),
      NotFoundException,
    );
    await assert.rejects(
      () => h.controller.cancelWorkflow(orgB, runA.workflowId!),
      NotFoundException,
    );

    // Org B cannot update, trigger, or delete Org A's custom workflow
    await assert.rejects(
      () =>
        h.controller.updateCustomWorkflow(orgB, customA.workflow.id, {
          name: "Hijacked",
        }),
      NotFoundException,
    );
    await assert.rejects(
      () => h.controller.triggerCustomWorkflow(orgB, customA.workflow.id),
      NotFoundException,
    );
    await assert.rejects(
      () => h.controller.deleteCustomWorkflow(orgB, customA.workflow.id),
      NotFoundException,
    );

    // Org B overview, runs, and custom lists contain zero Org A items
    const runsB = await h.controller.listRuns(orgB, { limit: 50 });
    assert.equal(runsB.items.length, 0);
    const customB = await h.controller.listCustomWorkflows(orgB);
    assert.equal(customB.items.length, 0);
    const overviewB = await h.controller.getOverview(orgB);
    assert.equal(overviewB.metrics.totals.totalRuns, 0);

    // Schedule IDs are strictly partitioned per org
    assert.notEqual(
      buildOrgScheduleId(orgA.organizationId, "EXPIRY_SCAN"),
      buildOrgScheduleId(orgB.organizationId, "EXPIRY_SCAN"),
    );

    // Org A's run remains untouched and active
    const runAAfter = await h.controller.getRun(orgA, runA.workflowId!);
    assert.equal(runAAfter.run.status, WorkflowExecutionStatus.RUNNING);
    assert.equal(h.cancelled.length, 0);
  });
});

// Sanity reference assertions to prevent accidental enum drift
assert.ok(OrderPlanningStatus.READY);
assert.ok(ProductionBatchStatus.QC_HOLD);
assert.ok(PurchaseOrderStatus.CANCELLED);
assert.ok(WorkflowAutomationType.CUSTOM_RULE);
assert.ok(ForbiddenException);
