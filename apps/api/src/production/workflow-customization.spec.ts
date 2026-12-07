import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException } from "@nestjs/common";
import {
  LocationStatus,
  OverheadAllocationType,
  ProductionBatchStatus,
  ProductionOperationStatus,
  ProductionPriority,
  ProductionQcCheckpointStatus,
  ProductionQcCheckpointType,
  WorkCenterStatus,
} from "@scace/db";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { ProductionEngineeringService } from "./engineering.service.js";
import { ProductionExecutionService } from "./production-execution.service.js";
import { ProductionService } from "./production.service.js";
import {
  evaluateProfileMatch,
  validateQcChecklistInspection,
} from "./workflow-customization.types.js";

function createProductionHarness() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const organizations = new Map<string, any>([
    ["org_1", { id: "org_1", name: "Precision Aero Mfg" }],
  ]);

  const locations = new Map<string, any>([
    [
      "loc_1",
      {
        id: "loc_1",
        organizationId: "org_1",
        code: "PLANT-A",
        name: "Plant A",
        type: "WAREHOUSE",
        status: LocationStatus.ACTIVE,
      },
    ],
  ]);

  const items = new Map<string, any>([
    [
      "item_frame",
      {
        id: "item_frame",
        organizationId: "org_1",
        sku: "FRAME-TI-01",
        name: "Titanium Alloy Frame",
        type: "MANUFACTURED",
        unitOfMeasure: "unit",
        costPriceCents: 15000,
        status: "ACTIVE",
      },
    ],
  ]);

  const workCenters = new Map<string, any>([
    [
      "wc_cnc",
      {
        id: "wc_cnc",
        organizationId: "org_1",
        locationId: "loc_1",
        code: "CNC-01",
        name: "5-Axis CNC Mill",
        status: WorkCenterStatus.ACTIVE,
        dailyCapacityMinutes: 480,
        hourlyLaborRateCents: 6000,
        hourlyMachineRateCents: 12000,
        overheadRateCents: 2000,
        overheadType: OverheadAllocationType.FIXED_PER_HOUR,
      },
    ],
    [
      "wc_anodize",
      {
        id: "wc_anodize",
        organizationId: "org_1",
        locationId: "loc_1",
        code: "ANO-01",
        name: "Anodizing Line",
        status: WorkCenterStatus.ACTIVE,
        dailyCapacityMinutes: 480,
        hourlyLaborRateCents: 4000,
        hourlyMachineRateCents: 5000,
        overheadRateCents: 1000,
        overheadType: OverheadAllocationType.FIXED_PER_HOUR,
      },
    ],
    [
      "wc_cmm",
      {
        id: "wc_cmm",
        organizationId: "org_1",
        locationId: "loc_1",
        code: "CMM-01",
        name: "CMM Metrology Lab",
        status: WorkCenterStatus.ACTIVE,
        dailyCapacityMinutes: 480,
        hourlyLaborRateCents: 8000,
        hourlyMachineRateCents: 10000,
        overheadRateCents: 2000,
        overheadType: OverheadAllocationType.FIXED_PER_HOUR,
      },
    ],
  ]);

  const profiles = new Map<string, any>();
  const profileOps = new Map<string, any>();
  const boms = new Map<string, any>();
  const routings = new Map<string, any>();
  const batches = new Map<string, any>();
  const batchOps = new Map<string, any>();
  const qcCheckpoints = new Map<string, any>();
  const auditLogs: any[] = [];

  function matchesSimple(row: any, where: any): boolean {
    if (!where) return true;
    if (Array.isArray(where.AND)) {
      if (!where.AND.every((w: any) => matchesSimple(row, w))) return false;
    }
    if (Array.isArray(where.OR)) {
      if (!where.OR.some((w: any) => matchesSimple(row, w))) return false;
    }
    for (const [k, v] of Object.entries(where)) {
      if (k === "AND" || k === "OR") continue;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        const cond = v as Record<string, any>;
        if ("in" in cond && Array.isArray(cond.in)) {
          if (!cond.in.includes(row[k])) return false;
        }
        if ("not" in cond) {
          if (row[k] === cond.not) return false;
        }
        if ("gt" in cond) {
          if (!(row[k] > cond.gt)) return false;
        }
      } else {
        if (row[k] !== v) return false;
      }
    }
    return true;
  }

  function hydrateProfile(p: any) {
    if (!p) return null;
    const ops = [...profileOps.values()]
      .filter((o) => o.profileId === p.id)
      .sort((a, b) => a.sequence - b.sequence)
      .map((o) => ({
        ...o,
        workCenter: workCenters.get(o.workCenterId) ?? null,
      }));
    return {
      ...p,
      item: p.itemId ? items.get(p.itemId) ?? null : null,
      operations: ops,
    };
  }

  function hydrateBatch(b: any) {
    if (!b) return null;
    const ops = [...batchOps.values()]
      .filter((o) => o.productionBatchId === b.id)
      .sort((a, b2) => a.sequence - b2.sequence)
      .map((o) => ({
        ...o,
        workCenter: workCenters.get(o.workCenterId) ?? null,
        productWorkflowOperation: o.productWorkflowOperationId
          ? profileOps.get(o.productWorkflowOperationId) ?? null
          : null,
      }));
    const qcs = [...qcCheckpoints.values()].filter(
      (q) => q.productionBatchId === b.id,
    );
    return {
      ...b,
      location: locations.get(b.locationId) ?? null,
      outputItem: b.outputItemId ? items.get(b.outputItemId) ?? null : null,
      workflowProfile: b.workflowProfileId
        ? profiles.get(b.workflowProfileId) ?? null
        : null,
      operations: ops,
      qcCheckpoints: qcs,
      reservations: [],
      consumptions: [],
      timeLogs: [],
      costEntries: [],
      childBatches: [],
    };
  }

  const dbClient: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(dbClient),
    organization: {
      findFirst: async ({ where }: any) => organizations.get(where.id) ?? null,
    },
    location: {
      findFirst: async ({ where }: any) =>
        [...locations.values()].find((r) => matchesSimple(r, where)) ?? null,
    },
    item: {
      findFirst: async ({ where }: any) =>
        [...items.values()].find((r) => matchesSimple(r, where)) ?? null,
    },
    workCenter: {
      findMany: async ({ where }: any) =>
        [...workCenters.values()].filter((r) => matchesSimple(r, where)),
    },
    billOfMaterial: {
      findFirst: async ({ where }: any) =>
        [...boms.values()].find((r) => matchesSimple(r, where)) ?? null,
    },
    routing: {
      findFirst: async ({ where }: any) =>
        [...routings.values()].find((r) => matchesSimple(r, where)) ?? null,
    },
    productWorkflowProfile: {
      findFirst: async ({ where }: any) => {
        const found = [...profiles.values()].find((r) =>
          matchesSimple(r, where),
        );
        return hydrateProfile(found);
      },
      findMany: async ({ where }: any) => {
        return [...profiles.values()]
          .filter((r) => matchesSimple(r, where))
          .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100))
          .map(hydrateProfile);
      },
      create: async ({ data }: any) => {
        const id = nextId("wfp");
        const { operations, ...rest } = data;
        const row = {
          id,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...rest,
        };
        profiles.set(id, row);
        if (operations?.create) {
          for (const op of operations.create) {
            const opId = nextId("wfop");
            profileOps.set(opId, {
              id: opId,
              profileId: id,
              createdAt: new Date(),
              updatedAt: new Date(),
              ...op,
            });
          }
        }
        return hydrateProfile(row);
      },
      update: async ({ where, data }: any) => {
        const existing = profiles.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        profiles.set(where.id, updated);
        return hydrateProfile(updated);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, p] of profiles.entries()) {
          if (matchesSimple(p, where)) {
            profiles.set(id, { ...p, ...data, updatedAt: new Date() });
            count++;
          }
        }
        return { count };
      },
      delete: async ({ where }: any) => {
        const existing = profiles.get(where.id);
        profiles.delete(where.id);
        return existing;
      },
    },
    productWorkflowOperation: {
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, op] of profileOps.entries()) {
          if (matchesSimple(op, where)) {
            profileOps.delete(id);
            count++;
          }
        }
        return { count };
      },
      createMany: async ({ data }: any) => {
        for (const op of data) {
          const id = nextId("wfop");
          profileOps.set(id, {
            id,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...op,
          });
        }
        return { count: data.length };
      },
    },
    productionBatch: {
      findFirst: async ({ where }: any) => {
        const found = [...batches.values()].find((r) =>
          matchesSimple(r, where),
        );
        return hydrateBatch(found);
      },
      findFirstOrThrow: async ({ where }: any) => {
        const found = [...batches.values()].find((r) =>
          matchesSimple(r, where),
        );
        if (!found) throw new Error("Batch not found");
        return hydrateBatch(found);
      },
      count: async ({ where }: any) =>
        [...batches.values()].filter((r) => matchesSimple(r, where)).length,
      create: async ({ data }: any) => {
        const id = nextId("batch");
        const { operations, reservations, ...rest } = data;
        const row = {
          id,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...rest,
        };
        batches.set(id, row);
        if (operations?.create) {
          for (const op of operations.create) {
            const opId = nextId("pop");
            batchOps.set(opId, {
              id: opId,
              productionBatchId: id,
              createdAt: new Date(),
              updatedAt: new Date(),
              ...op,
            });
          }
        }
        return hydrateBatch(row);
      },
      update: async ({ where, data }: any) => {
        const existing = batches.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        batches.set(where.id, updated);
        return hydrateBatch(updated);
      },
    },
    productionOperation: {
      findMany: async ({ where }: any) =>
        [...batchOps.values()]
          .filter((r) => matchesSimple(r, where))
          .sort((a, b) => a.sequence - b.sequence),
      findFirst: async ({ where }: any) => {
        const found = [...batchOps.values()].find((r) =>
          matchesSimple(r, where),
        );
        if (!found) return null;
        return {
          ...found,
          qcCheckpoints: [...qcCheckpoints.values()].filter(
            (q) => q.productionOperationId === found.id,
          ),
        };
      },
      createMany: async ({ data }: any) => {
        for (const op of data) {
          const id = nextId("pop");
          batchOps.set(id, {
            id,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...op,
          });
        }
        return { count: data.length };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, op] of batchOps.entries()) {
          if (matchesSimple(op, where)) {
            batchOps.delete(id);
            count++;
          }
        }
        return { count };
      },
      update: async ({ where, data }: any) => {
        const existing = batchOps.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        batchOps.set(where.id, updated);
        return updated;
      },
    },
    productionQcCheckpoint: {
      findFirst: async ({ where }: any) => {
        const found = [...qcCheckpoints.values()].find((r) =>
          matchesSimple(r, where),
        );
        if (!found) return null;
        return { ...found, documentAttachments: [] };
      },
      create: async ({ data }: any) => {
        const id = nextId("qcp");
        const row = {
          id,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        qcCheckpoints.set(id, row);
        return { ...row, documentAttachments: [] };
      },
      update: async ({ where, data }: any) => {
        const existing = qcCheckpoints.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        qcCheckpoints.set(where.id, updated);
        return { ...updated, documentAttachments: [] };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, cp] of qcCheckpoints.entries()) {
          if (matchesSimple(cp, where)) {
            qcCheckpoints.delete(id);
            count++;
          }
        }
        return { count };
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        auditLogs.push(data);
        return data;
      },
    },
  };

  const prismaService: any = {
    raw: dbClient,
    scoped: dbClient,
  };

  const analyticsService: any = {
    capture: () => {},
    captureDomainEvent: async () => {},
  };
  const attachmentsService: any = {
    attachStoredObject: async () => {},
    serializeAttachment: (a: any) => a,
  };
  const inventoryService: any = {};
  const executionService = new ProductionExecutionService(
    prismaService,
    attachmentsService,
    analyticsService,
    undefined,
    undefined,
  );
  const engineeringService = new ProductionEngineeringService(prismaService);
  const productionService = new ProductionService(
    prismaService,
    inventoryService,
    attachmentsService,
    engineeringService,
    executionService,
    analyticsService,
    undefined,
    undefined,
  );

  const managerTenant: AuthenticatedOrganization = {
    organizationId: "org_1",
    memberId: "mem_mgr",
    role: "manager",
    userId: "user_mgr",
  };

  const staffTenant: AuthenticatedOrganization = {
    organizationId: "org_1",
    memberId: "mem_staff",
    role: "staff",
    userId: "user_staff",
  };

  return {
    batches,
    qcCheckpoints,
    auditLogs,
    engineeringService,
    productionService,
    executionService,
    managerTenant,
    staffTenant,
  };
}

describe("Product Workflow Customization & QC Engine", () => {
  it("evaluates workflow profile match criteria accurately", () => {
    assert.equal(
      evaluateProfileMatch(
        { finish: "anodized", laserEngraved: true },
        { options: { finish: "ANODIZED", laserEngraved: true } },
      ),
      true,
    );
    assert.equal(
      evaluateProfileMatch(
        { finish: "anodized", toleranceTier: "aerospace" },
        { finish: "anodized", toleranceTier: "standard" },
      ),
      false,
    );
    assert.equal(evaluateProfileMatch({}, { finish: "raw" }), true);
  });

  it("validates PASS_FAIL, NUMERIC_MEASUREMENT tolerances, and role-gated SIGN_OFFs", () => {
    const template = {
      title: "Aero QC Checklist",
      items: [
        {
          id: "chk_vis",
          code: "VIS_OK",
          label: "Visual Surface Check",
          itemType: "PASS_FAIL",
          required: true,
        },
        {
          id: "chk_dim",
          code: "BORE_MM",
          label: "Bore Diameter",
          itemType: "NUMERIC_MEASUREMENT",
          unit: "mm",
          minValue: 24.9,
          maxValue: 25.1,
          required: true,
        },
        {
          id: "chk_sign",
          code: "LEAD_SIG",
          label: "Quality Manager Sign-Off",
          itemType: "SIGN_OFF",
          requiredRole: "manager",
          required: true,
        },
      ],
    };

    // Out-of-tolerance numeric value should fail
    const outOfRange = validateQcChecklistInspection(
      template,
      [
        { itemId: "chk_vis", status: "PASSED" },
        { itemId: "chk_dim", status: "PASSED", measuredValue: 25.25 },
        {
          itemId: "chk_sign",
          status: "PASSED",
          signedOffByUserId: "user_mgr",
        },
      ],
      "PASSED",
      { actorUserId: "user_mgr", actorRole: "manager" },
    );
    assert.equal(outOfRange.valid, false);
    assert.match(outOfRange.error ?? "", /exceeds the maximum allowed tolerance/i);

    // Wrong sign-off role should fail
    const wrongRole = validateQcChecklistInspection(
      template,
      [
        { itemId: "chk_vis", status: "PASSED" },
        { itemId: "chk_dim", status: "PASSED", measuredValue: 25.0 },
        {
          itemId: "chk_sign",
          status: "PASSED",
          signedOffByUserId: "user_staff",
        },
      ],
      "PASSED",
      { actorUserId: "user_staff", actorRole: "staff" },
    );
    assert.equal(wrongRole.valid, false);
    assert.match(wrongRole.error ?? "", /requires sign-off by role "manager"/i);

    // Valid measurement & manager role should pass
    const valid = validateQcChecklistInspection(
      template,
      [
        { itemId: "chk_vis", status: "PASSED" },
        { itemId: "chk_dim", status: "PASSED", measuredValue: 25.02 },
        {
          itemId: "chk_sign",
          status: "PASSED",
          signedOffByUserId: "user_mgr",
        },
      ],
      "PASSED",
      { actorUserId: "user_mgr", actorRole: "manager" },
    );
    assert.equal(valid.valid, true);
  });

  it("auto-applies matching workflow profile to new batches and enforces QC during inspection", async () => {
    const h = createProductionHarness();

    const profile = await h.engineeringService.createWorkflowProfile(
      h.managerTenant,
      {
        code: "WFP-AERO-ANO",
        name: "Aerospace Anodized Profile",
        itemId: "item_frame",
        version: 1,
        isActive: true,
        isDefault: false,
        priority: 10,
        matchCriteria: { finish: "anodized", tolerance: "aerospace" },
        operations: [
          {
            sequence: 10,
            operationCode: "OP-CNC",
            name: "CNC Precision Milling",
            workCenterId: "wc_cnc",
            setupMinutes: 30,
            runMinutesPerUnit: 15,
            requiresQcGate: true,
            qcChecklistTemplate: {
              items: [
                {
                  id: "bore_od",
                  code: "BORE_OD",
                  label: "Outer Bore Tolerance",
                  itemType: "NUMERIC_MEASUREMENT",
                  unit: "mm",
                  minValue: 49.95,
                  maxValue: 50.05,
                  required: true,
                },
                {
                  id: "qm_sign",
                  code: "QM_SIGN",
                  label: "Manager Sign-Off",
                  itemType: "SIGN_OFF",
                  requiredRole: "manager",
                  required: true,
                },
              ],
            },
          },
          {
            sequence: 20,
            operationCode: "OP-ANO",
            name: "Hardcoat Anodize",
            workCenterId: "wc_anodize",
            setupMinutes: 15,
            runMinutesPerUnit: 10,
            requiresQcGate: false,
          },
        ],
      },
    );

    assert.equal(profile.operations.length, 2);

    // Match test
    const matchRes = await h.engineeringService.matchWorkflowProfile(
      h.managerTenant,
      {
        itemId: "item_frame",
        customizationSpecs: { finish: "anodized", tolerance: "aerospace" },
      },
    );
    assert.equal(matchRes.matched, true);
    assert.equal(matchRes.matchType, "RULE_MATCH");
    assert.equal(matchRes.profile?.id, profile.id);

    // Create batch with matching customization specs
    const batch = await h.productionService.createBatch(h.managerTenant, {
      locationId: "loc_1",
      outputItemId: "item_frame",
      plannedOutputQty: 2,
      priority: ProductionPriority.HIGH,
      customizationSpecs: { finish: "anodized", tolerance: "aerospace" },
    });

    assert.equal(batch.workflowProfileId, profile.id);
    assert.equal(batch.operations.length, 2);
    assert.equal(batch.operations[0]!.plannedRunMinutes, 30); // 15 * 2
    assert.equal(batch.qcCheckpoints.length, 1);
    assert.equal(batch.qcCheckpoints[0]!.code, "QC-OP-10");
    assert.ok(batch.standardTotalCostCents > 0);

    // Inspect checkpoint: fail on out-of-tolerance numeric measurement
    const cpId = batch.qcCheckpoints[0]!.id;
    await assert.rejects(
      () =>
        h.executionService.inspectQcCheckpoint(
          h.managerTenant,
          batch.id,
          cpId,
          {
            status: "PASSED",
            checklistResults: [
              { itemId: "bore_od", status: "PASSED", measuredValue: 50.2 },
              {
                itemId: "qm_sign",
                status: "PASSED",
                signedOffByUserId: "user_mgr",
              },
            ],
          },
        ),
      (err: any) =>
        err instanceof BadRequestException &&
        /exceeds the maximum allowed tolerance/i.test(err.message),
    );

    // Inspect checkpoint with valid measurement passes
    const passedCp = await h.executionService.inspectQcCheckpoint(
      h.managerTenant,
      batch.id,
      cpId,
      {
        status: "PASSED",
        checklistResults: [
          { itemId: "bore_od", status: "PASSED", measuredValue: 50.01 },
          {
            itemId: "qm_sign",
            status: "PASSED",
            signedOffByUserId: "user_mgr",
          },
        ],
      },
    );
    assert.equal(passedCp.status, ProductionQcCheckpointStatus.PASSED);
  });

  it("previews and applies manual overrides on PLANNED batches and blocks overrides on RELEASED batches", async () => {
    const h = createProductionHarness();

    const overrideProfile = await h.engineeringService.createWorkflowProfile(
      h.managerTenant,
      {
        code: "WFP-CMM-EXTRA",
        name: "Full CMM Metrology Override",
        itemId: "item_frame",
        version: 1,
        isActive: true,
        isDefault: false,
        priority: 50,
        operations: [
          {
            sequence: 10,
            operationCode: "OP-CMM",
            name: "CMM Full Dimensional Scan",
            workCenterId: "wc_cmm",
            setupMinutes: 20,
            runMinutesPerUnit: 20,
            requiresQcGate: true,
            qcChecklistTemplate: {
              items: [
                {
                  id: "flatness",
                  code: "FLAT_MM",
                  label: "Surface Flatness",
                  itemType: "NUMERIC_MEASUREMENT",
                  unit: "mm",
                  minValue: 0,
                  maxValue: 0.05,
                  required: true,
                },
              ],
            },
          },
        ],
      },
    );

    const batch = await h.productionService.createBatch(h.managerTenant, {
      locationId: "loc_1",
      outputItemId: "item_frame",
      plannedOutputQty: 4,
      useDefaultEngineering: false,
    });

    assert.equal(batch.operations.length, 0);

    // Preview workflow profile costs before committing
    const preview = await h.productionService.previewBatchWorkflow(
      h.managerTenant,
      batch.id,
      { workflowProfileId: overrideProfile.id },
    );
    assert.equal(preview.canCustomize, true);
    assert.equal(preview.totalMinutes, 100); // 20 setup + 4 * 20 run
    assert.equal(preview.qcGateCount, 1);
    assert.ok(preview.costSummary.simulatedTotalCostCents > 0);

    // Apply override on PLANNED batch with extra manual checkpoint
    const customized = await h.productionService.customizeBatchWorkflow(
      h.managerTenant,
      batch.id,
      {
        workflowProfileId: overrideProfile.id,
        reason: "Customer requested full CMM certification report",
        requiresFinalQcRelease: true,
        qcCheckpoints: [
          {
            checkpointType: "FINAL_RELEASE",
            code: "CMM-CERT",
            name: "Final CMM Certification Check",
          },
        ],
      },
    );

    assert.equal(customized.workflowProfileId, overrideProfile.id);
    assert.equal(customized.operations.length, 1);
    assert.equal(customized.operations[0]!.operationCode, "OP-CMM");
    assert.equal(customized.qcCheckpoints.length, 2);
    assert.equal(
      customized.standardTotalCostCents,
      preview.costSummary.simulatedTotalCostCents,
    );

    // Simulate batch transition to RELEASED
    const rawBatch = h.batches.get(batch.id);
    rawBatch.status = ProductionBatchStatus.RELEASED;

    await assert.rejects(
      () =>
        h.productionService.customizeBatchWorkflow(h.managerTenant, batch.id, {
          reason: "Late change after release",
          requiresFinalQcRelease: false,
        }),
      (err: any) =>
        err instanceof BadRequestException &&
        /Only batches in PLANNED status can be customized/i.test(err.message),
    );
  });
});
