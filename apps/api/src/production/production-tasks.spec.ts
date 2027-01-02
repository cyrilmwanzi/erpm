import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import {
  ProductionBatchTaskEventType,
  ProductionBatchTaskStatus,
  ProductionPriority,
  ProductionTaskSourceType,
  WorkItemStatus,
} from "@scace/db";
import {
  buildWorkItemChecklistFromSubtasks,
  mapBatchTaskStatusToWorkItemStatus,
  mapWorkItemStatusToBatchTaskStatus,
  syncBatchTaskFromWorkItemUpdateTx,
} from "./production-tasks-sync.utils.js";
import { ProductionTasksService } from "./production-tasks.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";

function makeTenant(role: string): AuthenticatedOrganization {
  return {
    userId: "user-1",
    organizationId: "org-1",
    role,
  } as AuthenticatedOrganization;
}

describe("production-tasks-sync.utils", () => {
  it("builds WorkItem checklist entries with subtask id preserved for bi-directional sync", () => {
    const entries = buildWorkItemChecklistFromSubtasks([
      {
        id: "sub-1",
        title: "Verify flour weight",
        status: ProductionBatchTaskStatus.DONE,
        isRequired: true,
        assignedStaffId: "staff-1",
        assignedStaff: { displayName: "Amina" },
        completedAt: new Date("2027-01-02T08:00:00Z"),
        completedByStaff: { displayName: "Amina" },
      },
      {
        id: "sub-2",
        title: "Log hydration temp",
        status: ProductionBatchTaskStatus.WAIVED,
        isRequired: true,
        assignedStaffId: null,
        completedAt: null,
      },
      {
        id: "sub-3",
        title: "Optional dusting check",
        status: ProductionBatchTaskStatus.TODO,
        isRequired: false,
        assignedStaffId: null,
        completedAt: null,
      },
    ]);

    assert.equal(entries.length, 3);
    assert.equal(entries[0]?.id, "sub-1");
    assert.equal(entries[0]?.batchSubtaskId, "sub-1");
    assert.equal(entries[0]?.label, "Verify flour weight");
    assert.equal(entries[0]?.done, true);
    assert.equal(entries[0]?.completed, true);
    assert.equal(entries[1]?.done, true);
    assert.equal(entries[2]?.done, false);
  });

  it("maps statuses cleanly between ProductionBatchTask and WorkItem", () => {
    assert.equal(
      mapBatchTaskStatusToWorkItemStatus(ProductionBatchTaskStatus.WAIVED),
      WorkItemStatus.DONE,
    );
    assert.equal(
      mapBatchTaskStatusToWorkItemStatus(ProductionBatchTaskStatus.IN_PROGRESS),
      WorkItemStatus.IN_PROGRESS,
    );
    assert.equal(
      mapWorkItemStatusToBatchTaskStatus(WorkItemStatus.IN_REVIEW),
      ProductionBatchTaskStatus.IN_PROGRESS,
    );
    assert.equal(
      mapWorkItemStatusToBatchTaskStatus(WorkItemStatus.BACKLOG),
      ProductionBatchTaskStatus.TODO,
    );
  });

  it("syncs WorkItem assignee, status, and checklist toggles back to ProductionBatchTask without overriding WAIVED", async () => {
    const taskUpdates: Array<{ where: { id: string }; data: Record<string, unknown> }> = [];
    const createdEvents: Array<Record<string, unknown>> = [];

    const mockTx = {
      staffProfile: {
        findFirst: async () => ({ id: "staff-actor" }),
      },
      productionBatchTask: {
        findFirst: async () => ({
          id: "task-root",
          organizationId: "org-1",
          productionBatchId: "batch-1",
          parentTaskId: null,
          status: ProductionBatchTaskStatus.WAIVED,
          assignedStaffId: "staff-old",
          startedAt: null,
          subtasks: [
            {
              id: "sub-1",
              status: ProductionBatchTaskStatus.TODO,
              startedAt: null,
            },
            {
              id: "sub-2",
              status: ProductionBatchTaskStatus.DONE,
              startedAt: new Date(),
            },
          ],
        }),
        update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
          taskUpdates.push(args);
          return args;
        },
      },
      productionBatchTaskEvent: {
        createMany: async (args: { data: Array<Record<string, unknown>> }) => {
          createdEvents.push(...args.data);
          return { count: args.data.length };
        },
      },
    };

    await syncBatchTaskFromWorkItemUpdateTx(mockTx as never, {
      organizationId: "org-1",
      actorUserId: "user-1",
      syncAssignee: true,
      syncStatus: true,
      syncChecklist: true,
      workItem: {
        id: "wi-1",
        status: WorkItemStatus.DONE,
        assignedStaffId: "staff-new",
        checklist: [
          { id: "sub-1", label: "Step 1", done: true },
          { id: "sub-2", label: "Step 2", done: false },
        ],
      },
    });

    const rootUpdate = taskUpdates.find((u) => u.where.id === "task-root");
    assert.ok(rootUpdate);
    assert.equal(rootUpdate.data.assignedStaffId, "staff-new");
    // WAIVED must not be overwritten by WorkItem DONE
    assert.equal(rootUpdate.data.status, undefined);

    const sub1Update = taskUpdates.find((u) => u.where.id === "sub-1");
    assert.equal(sub1Update?.data.status, ProductionBatchTaskStatus.DONE);
    const sub2Update = taskUpdates.find((u) => u.where.id === "sub-2");
    assert.equal(sub2Update?.data.status, ProductionBatchTaskStatus.TODO);

    assert.equal(createdEvents.length, 3);
    assert.ok(
      createdEvents.every(
        (ev) => ev.eventType === ProductionBatchTaskEventType.SYNCED_FROM_WORKITEM,
      ),
    );
  });
});

describe("ProductionTasksService completion gate, waiver RBAC, and template snapshot", () => {
  it("blocks batch completion when required tasks or subtasks remain open", async () => {
    const service = new ProductionTasksService({} as never);
    const tx = {
      productionBatchTask: {
        findMany: async () => [
          {
            id: "sub-open",
            parentTaskId: "task-1",
            parentTask: { id: "task-1", title: "Mixing" },
            title: "Check dough temperature",
            status: ProductionBatchTaskStatus.TODO,
            isRequired: true,
            sourceType: ProductionTaskSourceType.RECIPE,
            productionOperationId: null,
            assignedStaff: {
              id: "staff-1",
              displayName: "Leo",
              employeeCode: "E01",
              jobTitle: "Baker",
            },
            dueAt: new Date("2027-01-02T10:00:00Z"),
            workItemId: "wi-1",
          },
        ],
      },
    };

    await assert.rejects(
      () => service.assertRequiredTasksCompletedTx(tx as never, "org-1", "batch-1"),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        const response = err.getResponse() as {
          code: string;
          blockingTasks: Array<{ id: string; parentTitle: string }>;
        };
        assert.equal(response.code, "REQUIRED_TASKS_INCOMPLETE");
        assert.equal(response.blockingTasks.length, 1);
        assert.equal(response.blockingTasks[0]?.id, "sub-open");
        assert.equal(response.blockingTasks[0]?.parentTitle, "Mixing");
        return true;
      },
    );
  });

  it("allows batch completion when no required tasks are open", async () => {
    const service = new ProductionTasksService({} as never);
    const tx = {
      productionBatchTask: {
        findMany: async () => [],
      },
    };
    await service.assertRequiredTasksCompletedTx(tx as never, "org-1", "batch-1");
  });

  it("rejects task waivers from non-supervisor roles and enforces mandatory reason", async () => {
    const service = new ProductionTasksService({} as never);
    await assert.rejects(
      () => service.waiveBatchTask(makeTenant("viewer"), "batch-1", "task-1", "Valid reason"),
      ForbiddenException,
    );
    await assert.rejects(
      () => service.waiveBatchTask(makeTenant("owner"), "batch-1", "task-1", "no"),
      BadRequestException,
    );
  });

  it("snapshots recipe and routing templates into batch tasks and creates synced ERP WorkItem for assigned roots", async () => {
    const createdTasks: Array<Record<string, unknown>> = [];
    const createdEvents: Array<Record<string, unknown>> = [];
    const createdWorkItems: Array<Record<string, unknown>> = [];
    let taskSeq = 1;

    const tx = {
      staffProfile: {
        findFirst: async ({ where }: { where: { id?: string; userId?: string } }) =>
          where.id ? { id: where.id, status: "ACTIVE" } : { id: "staff-actor" },
      },
      productionTaskTemplate: {
        findMany: async ({ where }: { where: { bomId?: string } }) => {
          if (where.bomId) {
            return [
              {
                id: "tpl-recipe-1",
                title: "Scale dry mix",
                instructions: "Use calibrated scale",
                estimatedMinutes: 15,
                isRequired: true,
                sequence: 1,
                routingOperationId: null,
                subtasks: [
                  {
                    id: "tpl-sub-1",
                    title: "Sift flour",
                    instructions: null,
                    estimatedMinutes: 5,
                    isRequired: true,
                    sequence: 1,
                  },
                ],
              },
            ];
          }
          return [
            {
              id: "tpl-op-1",
              title: "Verify oven preheat",
              instructions: "Target 235C",
              estimatedMinutes: 10,
              isRequired: true,
              sequence: 1,
              routingOperationId: "rop-1",
              subtasks: [],
            },
          ];
        },
      },
      productionBatchTask: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const rec = { id: `bt-${taskSeq++}`, ...data };
          createdTasks.push(rec);
          return rec;
        },
        findFirst: async ({ where }: { where: { id: string } }) => {
          const task = createdTasks.find((t) => t.id === where.id);
          if (!task) return null;
          return {
            ...task,
            subtasks: createdTasks
              .filter((t) => t.parentTaskId === task.id)
              .map((s) => ({ ...s, assignedStaff: { displayName: "Amina" }, completedByStaff: null })),
            productionBatch: {
              id: "batch-1",
              batchNumber: "B-100",
              locationId: "loc-1",
              priority: ProductionPriority.HIGH,
              scheduledStartAt: null,
              scheduledEndAt: null,
            },
            productionOperation: task.productionOperationId
              ? { id: "pop-1", operationCode: "BAKE", name: "Deck Bake", workCenterId: "wc-1" }
              : null,
          };
        },
        update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const task = createdTasks.find((t) => t.id === where.id);
          if (task) Object.assign(task, data);
          return task;
        },
      },
      productionBatchTaskEvent: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          createdEvents.push(data);
          return data;
        },
      },
      workItem: {
        findFirst: async () => null,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const wi = { id: `wi-${createdWorkItems.length + 1}`, ...data };
          createdWorkItems.push(wi);
          return { id: wi.id };
        },
      },
    };

    const service = new ProductionTasksService({} as never);
    await service.snapshotTemplatesForBatchTx(
      tx as never,
      makeTenant("owner"),
      {
        id: "batch-1",
        batchNumber: "B-100",
        locationId: "loc-1",
        priority: ProductionPriority.HIGH,
        scheduledStartAt: null,
        scheduledEndAt: null,
      },
      {
        bomId: "bom-1",
        routingId: "rt-1",
        createdOperations: [
          {
            id: "pop-1",
            routingOperationId: "rop-1",
            workCenterId: "wc-1",
            operationCode: "BAKE",
            name: "Deck Bake",
          },
        ],
        taskAssignments: [
          {
            sourceTemplateId: "tpl-recipe-1",
            assignedStaffId: "staff-1",
            applyToSubtasks: true,
          },
        ],
      },
    );

    assert.equal(createdTasks.length, 3); // 1 recipe root + 1 subtask + 1 routing op root
    assert.equal(createdEvents.length, 3);
    assert.equal(createdTasks[0]?.assignedStaffId, "staff-1");
    assert.equal(createdTasks[1]?.assignedStaffId, "staff-1"); // cascaded to subtask
    assert.equal(createdTasks[2]?.productionOperationId, "pop-1");
    assert.equal(createdWorkItems.length, 1); // only assigned root synced to WorkItem
    assert.equal(createdTasks[0]?.workItemId, "wi-1");
    const checklist = createdWorkItems[0]?.checklist as Array<{ id: string }>;
    assert.equal(checklist.length, 1);
    assert.equal(checklist[0]?.id, createdTasks[1]?.id);
  });
});
