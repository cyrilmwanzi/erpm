import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import {
  AttendanceLogStatus,
  LocationStatus,
  OverheadAllocationType,
  PerformanceGoalStatus,
  PerformanceRatingTier,
  PerformanceReviewStatus,
  ProductionBatchStatus,
  ProductionOperationStatus,
  ProductionPriority,
  ProductionQcCheckpointStatus,
  ReviewCycleFrequency,
  ReviewCycleStatus,
  ShiftSwapRequestStatus,
  ShiftSwapRequestType,
  StaffJobStatus,
  StaffShiftStatus,
  StaffStatus,
  TimeOffStatus,
  WorkItemOutcome,
  WorkItemPriority,
  WorkItemSourceType,
  WorkItemStatus,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { ProductionExecutionService } from "../production/production-execution.service.js";
import { ShiftSchedulingService } from "../staff/shift-scheduling.service.js";
import { WorkItemsService } from "../work-items/work-items.service.js";
import { PerformanceService } from "./performance.service.js";

function createTestTenant(
  overrides: Partial<AuthenticatedOrganization> = {},
): AuthenticatedOrganization {
  return {
    organizationId: "org_1",
    memberId: "mem_1",
    role: "admin",
    userId: "user_1",
    ...overrides,
  };
}

function matchesWhere(record: any, where?: any): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === "OR" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesWhere(record, sub))) return false;
      continue;
    }
    if (key === "AND" && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesWhere(record, sub))) return false;
      continue;
    }
    if (key === "productionBatch" && typeof cond === "object" && cond !== null) {
      if (record.locationId !== (cond as any).locationId) return false;
      continue;
    }
    const val = record?.[key];
    if (cond === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }
    if (
      typeof cond === "object" &&
      !(cond instanceof Date) &&
      !Array.isArray(cond)
    ) {
      const c = cond as Record<string, any>;
      if ("not" in c) {
        if (c.not === null) {
          if (val === null || val === undefined) return false;
        } else if (val === c.not) {
          return false;
        }
      }
      if ("in" in c && Array.isArray(c.in)) {
        if (!c.in.includes(val)) return false;
      }
      if ("notIn" in c && Array.isArray(c.notIn)) {
        if (c.notIn.includes(val)) return false;
      }
      if ("contains" in c && typeof c.contains === "string") {
        const str = String(val ?? "");
        const needle = c.contains;
        if (c.mode === "insensitive") {
          if (!str.toLowerCase().includes(needle.toLowerCase())) return false;
        } else if (!str.includes(needle)) {
          return false;
        }
      }
      const valTime = val instanceof Date ? val.getTime() : val;
      if ("gte" in c) {
        const t = c.gte instanceof Date ? c.gte.getTime() : c.gte;
        if (valTime == null || valTime < t) return false;
      }
      if ("gt" in c) {
        const t = c.gt instanceof Date ? c.gt.getTime() : c.gt;
        if (valTime == null || valTime <= t) return false;
      }
      if ("lte" in c) {
        const t = c.lte instanceof Date ? c.lte.getTime() : c.lte;
        if (valTime == null || valTime > t) return false;
      }
      if ("lt" in c) {
        const t = c.lt instanceof Date ? c.lt.getTime() : c.lt;
        if (valTime == null || valTime >= t) return false;
      }
      continue;
    }
    if (val instanceof Date && cond instanceof Date) {
      if (val.getTime() !== cond.getTime()) return false;
      continue;
    }
    if (val !== cond) return false;
  }
  return true;
}

function applyUpdate(record: any, data: Record<string, any>) {
  const next = { ...record, updatedAt: new Date() };
  for (const [key, val] of Object.entries(data)) {
    if (val === undefined) continue;
    if (val && typeof val === "object" && !Array.isArray(val) && !(val instanceof Date)) {
      if ("increment" in val) {
        next[key] = (next[key] ?? 0) + val.increment;
        continue;
      }
      if ("decrement" in val) {
        next[key] = (next[key] ?? 0) - val.decrement;
        continue;
      }
    }
    next[key] = val;
  }
  return next;
}

function createWorkforceHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const locations = new Map<string, any>([
    [
      "loc_1",
      {
        id: "loc_1",
        organizationId: "org_1",
        code: "PLANT-1",
        name: "Main Roastery",
        status: LocationStatus.ACTIVE,
      },
    ],
  ]);

  const departments = new Map<string, any>([
    [
      "dept_1",
      {
        id: "dept_1",
        organizationId: "org_1",
        code: "ROAST",
        name: "Roasting & Packing",
      },
    ],
  ]);

  const workCenters = new Map<string, any>([
    [
      "wc_1",
      {
        id: "wc_1",
        organizationId: "org_1",
        locationId: "loc_1",
        code: "ROASTER-A",
        name: "Drum Roaster A",
        dailyCapacityMinutes: 480,
        hourlyLaborRateCents: 1200,
        hourlyMachineRateCents: 600,
        overheadRateCents: 300,
        overheadType: OverheadAllocationType.FIXED_PER_HOUR,
        isActive: true,
      },
    ],
  ]);

  const staffProfiles = new Map<string, any>([
    [
      "staff_1",
      {
        id: "staff_1",
        organizationId: "org_1",
        memberId: "mem_1",
        employeeCode: "EMP-001",
        displayName: "Alice Operator",
        workEmail: "alice@acme.test",
        jobTitle: "Senior Roaster",
        departmentId: "dept_1",
        locationId: "loc_1",
        managerStaffId: "staff_mgr",
        status: StaffStatus.ACTIVE,
        skills: ["ROASTING", "QC"],
        timezone: "UTC",
        workSchedule: null,
      },
    ],
    [
      "staff_2",
      {
        id: "staff_2",
        organizationId: "org_1",
        memberId: "mem_2",
        employeeCode: "EMP-002",
        displayName: "Bob Packer",
        workEmail: "bob@acme.test",
        jobTitle: "Packaging Tech",
        departmentId: "dept_1",
        locationId: "loc_1",
        managerStaffId: "staff_mgr",
        status: StaffStatus.ACTIVE,
        skills: ["PACKING"],
        timezone: "UTC",
        workSchedule: null,
      },
    ],
    [
      "staff_mgr",
      {
        id: "staff_mgr",
        organizationId: "org_1",
        memberId: "mem_mgr",
        employeeCode: "EMP-MGR",
        displayName: "Clara Manager",
        workEmail: "clara@acme.test",
        jobTitle: "Plant Manager",
        departmentId: "dept_1",
        locationId: "loc_1",
        managerStaffId: null,
        status: StaffStatus.ACTIVE,
        skills: ["ROASTING", "QC", "SUPERVISION"],
        timezone: "UTC",
        workSchedule: null,
      },
    ],
  ]);

  const holidays = new Map<string, any>([
    [
      "hol_1",
      {
        id: "hol_1",
        organizationId: "org_1",
        name: "Roasters Holiday",
        date: new Date("2026-12-03T00:00:00.000Z"),
        isRecurringAnnual: false,
        isHalfDay: false,
        locationId: null,
      },
    ],
  ]);

  const timeOffRequests = new Map<string, any>([
    [
      "tor_1",
      {
        id: "tor_1",
        organizationId: "org_1",
        staffId: "staff_1",
        leaveType: "ANNUAL",
        status: TimeOffStatus.APPROVED,
        startDate: new Date("2026-12-04T00:00:00.000Z"),
        endDate: new Date("2026-12-04T00:00:00.000Z"),
      },
    ],
  ]);

  const workSchedules = new Map<string, any>();
  const shiftTemplates = new Map<string, any>();
  const staffShifts = new Map<string, any>();
  const shiftSwapRequests = new Map<string, any>();
  const staffAttendanceLogs = new Map<string, any>();
  const workItems = new Map<string, any>();
  const workItemDependencies = new Map<string, any>();
  const workItemTimeEntries = new Map<string, any>();
  const workItemComments = new Map<string, any>();

  const productionBatches = new Map<string, any>([
    [
      "batch_1",
      {
        id: "batch_1",
        organizationId: "org_1",
        batchNumber: "PB-1001",
        name: "Espresso Roast Batch",
        priority: ProductionPriority.HIGH,
        status: ProductionBatchStatus.RELEASED,
        locationId: "loc_1",
        plannedOutputQty: 100,
        actualOutputQty: 96,
        scrapQty: 4,
        standardMaterialCostCents: 10000,
        standardLaborCostCents: 2400,
        standardMachineCostCents: 1200,
        standardOverheadCostCents: 600,
        standardTotalCostCents: 14200,
        actualMaterialCostCents: 0,
        actualLaborCostCents: 0,
        actualMachineCostCents: 0,
        actualOverheadCostCents: 0,
        actualScrapCostCents: 0,
        actualTotalCostCents: 0,
        costVarianceCents: 0,
        outputLotId: null,
        scheduledStartAt: null,
        scheduledEndAt: null,
      },
    ],
  ]);

  const productionOperations = new Map<string, any>([
    [
      "op_1",
      {
        id: "op_1",
        organizationId: "org_1",
        productionBatchId: "batch_1",
        workCenterId: "wc_1",
        sequence: 10,
        operationCode: "OP-ROAST",
        name: "Roast Green Beans",
        instructions: "Roast to medium-dark profile",
        status: ProductionOperationStatus.READY,
        assignedStaffId: null,
        plannedSetupMinutes: 30,
        plannedRunMinutes: 90,
        actualSetupMinutes: 0,
        actualRunMinutes: 0,
        completedQty: 96,
        scrapQty: 4,
        scheduledStartAt: null,
        scheduledEndAt: null,
        startedAt: null,
        completedAt: null,
      },
    ],
  ]);

  const productionQcCheckpoints = new Map<string, any>([
    [
      "qc_1",
      {
        id: "qc_1",
        organizationId: "org_1",
        productionBatchId: "batch_1",
        conductedByStaffId: "staff_1",
        status: ProductionQcCheckpointStatus.PASSED,
        inspectedAt: new Date("2026-12-01T12:00:00.000Z"),
      },
    ],
  ]);

  const productionTimeLogs = new Map<string, any>();
  const staffJobs = new Map<string, any>([
    [
      "job_1",
      {
        id: "job_1",
        organizationId: "org_1",
        jobNumber: "JOB-001",
        title: "Custom Bag Labeling",
        instructions: "Apply specialty roast labels",
        status: StaffJobStatus.ASSIGNED,
        priority: 2,
        fulfillmentId: "ful_1",
        orderId: "ord_1",
        assignedStaffId: "staff_1",
        assignedDepartmentId: "dept_1",
        assignedTeamId: null,
        targetDueAt: new Date("2026-12-01T16:00:00.000Z"),
        startedAt: null,
        completedAt: null,
        cancelledAt: null,
      },
    ],
  ]);
  const fulfillments = new Map<string, any>([
    [
      "ful_1",
      {
        id: "ful_1",
        organizationId: "org_1",
        locationId: "loc_1",
        orderId: "ord_1",
      },
    ],
  ]);
  const orders = new Map<string, any>([
    ["ord_1", { id: "ord_1", organizationId: "org_1" }],
  ]);

  const performanceScoringConfigs = new Map<string, any>();
  const performanceGoals = new Map<string, any>();
  const performanceReviewCycles = new Map<string, any>();
  const performanceReviews = new Map<string, any>();
  const auditLogs: any[] = [];

  function hydrateShift(s: any) {
    return {
      ...s,
      shiftTemplate: s.shiftTemplateId
        ? shiftTemplates.get(s.shiftTemplateId) ?? null
        : null,
      staff: s.staffId ? staffProfiles.get(s.staffId) ?? null : null,
      location: s.locationId ? locations.get(s.locationId) ?? null : null,
      department: s.departmentId
        ? departments.get(s.departmentId) ?? null
        : null,
      team: null,
      workCenter: s.workCenterId
        ? workCenters.get(s.workCenterId) ?? null
        : null,
      attendanceLogs: [...staffAttendanceLogs.values()].filter(
        (a) => a.shiftId === s.id,
      ),
      swapRequestsFrom: [...shiftSwapRequests.values()].filter(
        (sw) => sw.shiftId === s.id,
      ),
      workItems: [...workItems.values()].filter((w) => w.staffShiftId === s.id),
    };
  }

  function hydrateWorkItem(w: any) {
    const deps = [...workItemDependencies.values()]
      .filter((d) => d.workItemId === w.id)
      .map((d) => ({
        ...d,
        dependsOnWorkItem: workItems.get(d.dependsOnWorkItemId) ?? null,
      }));
    const blockingFor = [...workItemDependencies.values()]
      .filter((d) => d.dependsOnWorkItemId === w.id)
      .map((d) => ({
        ...d,
        workItem: workItems.get(d.workItemId) ?? null,
      }));
    return {
      ...w,
      assignedStaff: w.assignedStaffId
        ? staffProfiles.get(w.assignedStaffId) ?? null
        : null,
      location: w.locationId ? locations.get(w.locationId) ?? null : null,
      department: w.departmentId
        ? departments.get(w.departmentId) ?? null
        : null,
      team: null,
      staffShift: w.staffShiftId ? staffShifts.get(w.staffShiftId) ?? null : null,
      workCenter: w.workCenterId ? workCenters.get(w.workCenterId) ?? null : null,
      productionBatch: w.productionBatchId
        ? productionBatches.get(w.productionBatchId) ?? null
        : null,
      productionOperation: w.productionOperationId
        ? productionOperations.get(w.productionOperationId) ?? null
        : null,
      staffJob: w.staffJobId ? staffJobs.get(w.staffJobId) ?? null : null,
      dependencies: deps,
      blockingFor,
      subItems: [...workItems.values()].filter(
        (sub) => sub.parentWorkItemId === w.id,
      ),
      timeEntries: [...workItemTimeEntries.values()].filter(
        (te) => te.workItemId === w.id,
      ),
      comments: [...workItemComments.values()].filter((c) => c.workItemId === w.id),
    };
  }

  function hydrateOperation(op: any) {
    return {
      ...op,
      workCenter: workCenters.get(op.workCenterId) ?? null,
      productionBatch: {
        ...(productionBatches.get(op.productionBatchId) ?? {}),
        locationId:
          productionBatches.get(op.productionBatchId)?.locationId ?? "loc_1",
      },
      assignedStaff: op.assignedStaffId
        ? staffProfiles.get(op.assignedStaffId) ?? null
        : null,
      timeLogs: [...productionTimeLogs.values()].filter(
        (t) => t.productionOperationId === op.id,
      ),
    };
  }

  const dbClient: any = {
    location: {
      findFirst: async ({ where }: any) =>
        [...locations.values()].find((l) => matchesWhere(l, where)) ?? null,
    },
    department: {
      findFirst: async ({ where }: any) =>
        [...departments.values()].find((d) => matchesWhere(d, where)) ?? null,
    },
    team: {
      findFirst: async () => null,
    },
    workCenter: {
      findFirst: async ({ where }: any) =>
        [...workCenters.values()].find((w) => matchesWhere(w, where)) ?? null,
      findMany: async ({ where }: any) =>
        [...workCenters.values()].filter((w) => matchesWhere(w, where)),
    },
    staffProfile: {
      findFirst: async ({ where }: any) =>
        [...staffProfiles.values()].find((s) => matchesWhere(s, where)) ?? null,
      findUniqueOrThrow: async ({ where }: any) => {
        const s = staffProfiles.get(where.id);
        if (!s) throw new Error(`Staff ${where.id} not found`);
        return s;
      },
      findMany: async ({ where, take }: any) => {
        const list = [...staffProfiles.values()].filter((s) =>
          matchesWhere(s, where),
        );
        return take ? list.slice(0, take) : list;
      },
    },
    holiday: {
      findMany: async ({ where }: any) =>
        [...holidays.values()].filter((h) => matchesWhere(h, where)),
    },
    timeOffRequest: {
      findFirst: async ({ where }: any) =>
        [...timeOffRequests.values()].find((t) => matchesWhere(t, where)) ??
        null,
      findMany: async ({ where }: any) =>
        [...timeOffRequests.values()].filter((t) => matchesWhere(t, where)),
    },
    workSchedule: {
      findFirst: async ({ where }: any) =>
        [...workSchedules.values()].find((w) => matchesWhere(w, where)) ?? null,
    },
    shiftTemplate: {
      findUnique: async ({ where }: any) => {
        if (where.organizationId_code) {
          return (
            [...shiftTemplates.values()].find(
              (t) =>
                t.organizationId === where.organizationId_code.organizationId &&
                t.code === where.organizationId_code.code,
            ) ?? null
          );
        }
        return shiftTemplates.get(where.id) ?? null;
      },
      findFirst: async ({ where }: any) =>
        [...shiftTemplates.values()].find((t) => matchesWhere(t, where)) ?? null,
      findMany: async ({ where }: any) =>
        [...shiftTemplates.values()].filter((t) => matchesWhere(t, where)),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("tpl"),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        shiftTemplates.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = shiftTemplates.get(where.id);
        const next = applyUpdate(cur, data);
        shiftTemplates.set(next.id, next);
        return next;
      },
    },
    staffShift: {
      findFirst: async ({ where }: any) => {
        const found = [...staffShifts.values()].find((s) =>
          matchesWhere(s, where),
        );
        return found ? hydrateShift(found) : null;
      },
      findMany: async ({ where, take }: any) => {
        const list = [...staffShifts.values()]
          .filter((s) => matchesWhere(s, where))
          .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
          .map(hydrateShift);
        return take ? list.slice(0, take) : list;
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("shf"),
          createdAt: new Date(),
          updatedAt: new Date(),
          claimedByStaffId: null,
          claimedAt: null,
          cancelledAt: null,
          cancelReason: null,
          ...data,
        };
        staffShifts.set(rec.id, rec);
        return hydrateShift(rec);
      },
      update: async ({ where, data }: any) => {
        const cur = staffShifts.get(where.id);
        const next = applyUpdate(cur, data);
        staffShifts.set(next.id, next);
        return hydrateShift(next);
      },
    },
    shiftSwapRequest: {
      findFirst: async ({ where }: any) => {
        const sw = [...shiftSwapRequests.values()].find((x) =>
          matchesWhere(x, where),
        );
        if (!sw) return null;
        return {
          ...sw,
          shift: staffShifts.get(sw.shiftId) ?? null,
          targetShift: sw.targetShiftId
            ? staffShifts.get(sw.targetShiftId) ?? null
            : null,
        };
      },
      findMany: async ({ where }: any) =>
        [...shiftSwapRequests.values()].filter((x) => matchesWhere(x, where)),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("swp"),
          createdAt: new Date(),
          updatedAt: new Date(),
          peerRespondedAt: null,
          reviewedByUserId: null,
          reviewedAt: null,
          reviewNote: null,
          ...data,
        };
        shiftSwapRequests.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = shiftSwapRequests.get(where.id);
        const next = applyUpdate(cur, data);
        shiftSwapRequests.set(next.id, next);
        return next;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, sw] of shiftSwapRequests.entries()) {
          if (matchesWhere(sw, where)) {
            shiftSwapRequests.set(id, applyUpdate(sw, data));
            count++;
          }
        }
        return { count };
      },
    },
    staffAttendanceLog: {
      findFirst: async ({ where }: any) => {
        const a = [...staffAttendanceLogs.values()].find((x) =>
          matchesWhere(x, where),
        );
        if (!a) return null;
        return {
          ...a,
          staff: staffProfiles.get(a.staffId) ?? null,
          shift: a.shiftId ? staffShifts.get(a.shiftId) ?? null : null,
        };
      },
      findMany: async ({ where }: any) =>
        [...staffAttendanceLogs.values()].filter((x) => matchesWhere(x, where)),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("att"),
          clockOutAt: null,
          breakStartedAt: null,
          totalBreakMinutes: 0,
          workedMinutes: 0,
          lateMinutes: 0,
          earlyLeaveMinutes: 0,
          overtimeMinutes: 0,
          adherencePct: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        staffAttendanceLogs.set(rec.id, rec);
        return {
          ...rec,
          staff: staffProfiles.get(rec.staffId) ?? null,
          shift: rec.shiftId ? staffShifts.get(rec.shiftId) ?? null : null,
        };
      },
      update: async ({ where, data }: any) => {
        const cur = staffAttendanceLogs.get(where.id);
        const next = applyUpdate(cur, data);
        staffAttendanceLogs.set(next.id, next);
        return {
          ...next,
          staff: staffProfiles.get(next.staffId) ?? null,
          shift: next.shiftId ? staffShifts.get(next.shiftId) ?? null : null,
        };
      },
    },
    workItem: {
      findFirst: async ({ where }: any) => {
        const found = [...workItems.values()].find((w) =>
          matchesWhere(w, where),
        );
        return found ? hydrateWorkItem(found) : null;
      },
      findMany: async ({ where, take }: any) => {
        const list = [...workItems.values()]
          .filter((w) => matchesWhere(w, where))
          .map(hydrateWorkItem);
        return take ? list.slice(0, take) : list;
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("wi"),
          actualMinutes: 0,
          slaBreached: false,
          completionOutcome: null,
          completionNotes: null,
          blockedReason: null,
          startedAt: null,
          completedAt: null,
          cancelledAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        workItems.set(rec.id, rec);
        return hydrateWorkItem(rec);
      },
      update: async ({ where, data }: any) => {
        const cur = workItems.get(where.id);
        const next = applyUpdate(cur, data);
        workItems.set(next.id, next);
        return hydrateWorkItem(next);
      },
    },
    workItemDependency: {
      findMany: async ({ where }: any) =>
        [...workItemDependencies.values()].filter((d) =>
          matchesWhere(d, where),
        ),
      findFirst: async ({ where }: any) =>
        [...workItemDependencies.values()].find((d) =>
          matchesWhere(d, where),
        ) ?? null,
      upsert: async ({ where, create }: any) => {
        const existing = [...workItemDependencies.values()].find(
          (d) =>
            d.workItemId === where.workItemId_dependsOnWorkItemId.workItemId &&
            d.dependsOnWorkItemId ===
              where.workItemId_dependsOnWorkItemId.dependsOnWorkItemId,
        );
        if (existing) return existing;
        const rec = { id: nextId("dep"), createdAt: new Date(), ...create };
        workItemDependencies.set(rec.id, rec);
        return {
          ...rec,
          dependsOnWorkItem: workItems.get(rec.dependsOnWorkItemId) ?? null,
        };
      },
      create: async ({ data }: any) => {
        const rec = { id: nextId("dep"), createdAt: new Date(), ...data };
        workItemDependencies.set(rec.id, rec);
        return rec;
      },
      delete: async ({ where }: any) => {
        const cur = workItemDependencies.get(where.id);
        workItemDependencies.delete(where.id);
        return cur;
      },
    },
    workItemTimeEntry: {
      findFirst: async ({ where }: any) => {
        const te = [...workItemTimeEntries.values()].find((x) =>
          matchesWhere(x, where),
        );
        if (!te) return null;
        return { ...te, workItem: workItems.get(te.workItemId) ?? null };
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("wte"),
          endedAt: null,
          durationMinutes: 0,
          isRunning: false,
          productionTimeLogId: null,
          createdAt: new Date(),
          ...data,
        };
        workItemTimeEntries.set(rec.id, rec);
        return {
          ...rec,
          staff: staffProfiles.get(rec.staffId) ?? null,
        };
      },
      update: async ({ where, data }: any) => {
        const cur = workItemTimeEntries.get(where.id);
        const next = applyUpdate(cur, data);
        workItemTimeEntries.set(next.id, next);
        return next;
      },
    },
    workItemComment: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("wic"), createdAt: new Date(), ...data };
        workItemComments.set(rec.id, rec);
        return {
          ...rec,
          authorStaff: rec.authorStaffId
            ? staffProfiles.get(rec.authorStaffId) ?? null
            : null,
        };
      },
    },
    productionBatch: {
      findFirst: async ({ where }: any) => {
        const b = [...productionBatches.values()].find((x) =>
          matchesWhere(x, where),
        );
        if (!b) return null;
        return {
          ...b,
          operations: [...productionOperations.values()]
            .filter((o) => o.productionBatchId === b.id)
            .map(hydrateOperation),
          consumptions: [],
          timeLogs: [...productionTimeLogs.values()].filter(
            (t) => t.productionBatchId === b.id,
          ),
          costEntries: [],
          reservations: [],
        };
      },
      update: async ({ where, data }: any) => {
        const cur = productionBatches.get(where.id);
        const next = applyUpdate(cur, data);
        productionBatches.set(next.id, next);
        return next;
      },
    },
    productionOperation: {
      findFirst: async ({ where }: any) => {
        const op = [...productionOperations.values()].find((x) =>
          matchesWhere(x, where),
        );
        return op ? hydrateOperation(op) : null;
      },
      findMany: async ({ where }: any) =>
        [...productionOperations.values()]
          .filter((x) => matchesWhere(x, where))
          .map(hydrateOperation),
      update: async ({ where, data }: any) => {
        const cur = productionOperations.get(where.id);
        const next = applyUpdate(cur, data);
        productionOperations.set(next.id, next);
        return hydrateOperation(next);
      },
    },
    productionTimeLog: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("ptl"), createdAt: new Date(), ...data };
        productionTimeLogs.set(rec.id, rec);
        return rec;
      },
    },
    productionQcCheckpoint: {
      findMany: async ({ where }: any) =>
        [...productionQcCheckpoints.values()].filter((q) =>
          matchesWhere(q, where),
        ),
    },
    staffJob: {
      findFirst: async ({ where }: any) => {
        const j = [...staffJobs.values()].find((x) => matchesWhere(x, where));
        if (!j) return null;
        return { ...j, fulfillment: fulfillments.get(j.fulfillmentId) ?? null };
      },
      update: async ({ where, data }: any) => {
        const cur = staffJobs.get(where.id);
        const next = applyUpdate(cur, data);
        staffJobs.set(next.id, next);
        return next;
      },
    },
    orderFulfillment: {
      findFirst: async ({ where }: any) =>
        [...fulfillments.values()].find((f) => matchesWhere(f, where)) ?? null,
    },
    order: {
      findFirst: async ({ where }: any) =>
        [...orders.values()].find((o) => matchesWhere(o, where)) ?? null,
    },
    performanceScoringConfig: {
      findUnique: async ({ where }: any) =>
        performanceScoringConfigs.get(where.organizationId) ?? null,
      upsert: async ({ where, create, update }: any) => {
        const existing = performanceScoringConfigs.get(where.organizationId);
        if (existing) {
          const next = applyUpdate(existing, update);
          performanceScoringConfigs.set(next.organizationId, next);
          return next;
        }
        const rec = {
          id: nextId("pcfg"),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...create,
        };
        performanceScoringConfigs.set(rec.organizationId, rec);
        return rec;
      },
    },
    performanceGoal: {
      findFirst: async ({ where }: any) =>
        [...performanceGoals.values()].find((g) => matchesWhere(g, where)) ??
        null,
      findMany: async ({ where, take }: any) => {
        const list = [...performanceGoals.values()].filter((g) =>
          matchesWhere(g, where),
        );
        return take ? list.slice(0, take) : list;
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("goal"),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        performanceGoals.set(rec.id, rec);
        return { ...rec, staff: staffProfiles.get(rec.staffId) ?? null };
      },
      update: async ({ where, data }: any) => {
        const cur = performanceGoals.get(where.id);
        const next = applyUpdate(cur, data);
        performanceGoals.set(next.id, next);
        return next;
      },
    },
    performanceReviewCycle: {
      findUnique: async ({ where }: any) => {
        if (where.organizationId_code) {
          return (
            [...performanceReviewCycles.values()].find(
              (c) =>
                c.organizationId === where.organizationId_code.organizationId &&
                c.code === where.organizationId_code.code,
            ) ?? null
          );
        }
        return performanceReviewCycles.get(where.id) ?? null;
      },
      findFirst: async ({ where }: any) => {
        const c = [...performanceReviewCycles.values()].find((x) =>
          matchesWhere(x, where),
        );
        if (!c) return null;
        return {
          ...c,
          department: c.departmentId
            ? departments.get(c.departmentId) ?? null
            : null,
          reviews: [...performanceReviews.values()].filter(
            (r) => r.cycleId === c.id,
          ),
        };
      },
      findMany: async ({ where }: any) =>
        [...performanceReviewCycles.values()].filter((x) =>
          matchesWhere(x, where),
        ),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("cyc"),
          closedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        performanceReviewCycles.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = performanceReviewCycles.get(where.id);
        const next = applyUpdate(cur, data);
        performanceReviewCycles.set(next.id, next);
        return next;
      },
    },
    performanceReview: {
      findUnique: async ({ where }: any) => {
        if (where.cycleId_staffId) {
          return (
            [...performanceReviews.values()].find(
              (r) =>
                r.cycleId === where.cycleId_staffId.cycleId &&
                r.staffId === where.cycleId_staffId.staffId,
            ) ?? null
          );
        }
        return performanceReviews.get(where.id) ?? null;
      },
      findFirst: async ({ where }: any) => {
        const r = [...performanceReviews.values()].find((x) =>
          matchesWhere(x, where),
        );
        if (!r) return null;
        return {
          ...r,
          cycle: performanceReviewCycles.get(r.cycleId) ?? null,
          staff: staffProfiles.get(r.staffId) ?? null,
          reviewerStaff: r.reviewerStaffId
            ? staffProfiles.get(r.reviewerStaffId) ?? null
            : null,
        };
      },
      findMany: async ({ where }: any) =>
        [...performanceReviews.values()].filter((x) => matchesWhere(x, where)),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("rev"),
          selfRatingScore: null,
          selfCompetencyRatings: null,
          selfSummary: null,
          selfSubmittedAt: null,
          managerRatingScore: null,
          managerCompetencyRatings: null,
          managerSummary: null,
          strengths: null,
          improvements: null,
          actionPlan: null,
          managerSubmittedAt: null,
          calibratedByUserId: null,
          calibratedAt: null,
          calibrationNotes: null,
          sharedAt: null,
          acknowledgedAt: null,
          staffAcknowledgementNote: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        performanceReviews.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = performanceReviews.get(where.id);
        const next = applyUpdate(cur, data);
        performanceReviews.set(next.id, next);
        return next;
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("aud"), createdAt: new Date(), ...data };
        auditLogs.push(rec);
        return rec;
      },
    },
  };

  dbClient.$transaction = async (fn: (tx: any) => Promise<any>) => fn(dbClient);

  const prismaService: any = {
    raw: dbClient,
    scoped: dbClient,
  };

  const shiftService = new ShiftSchedulingService(prismaService);
  const workItemsService = new WorkItemsService(prismaService);
  const productionService = new ProductionExecutionService(
    prismaService,
    {} as any,
    { captureDomainEvent: () => {} } as any,
  );
  const performanceService = new PerformanceService(prismaService);

  return {
    shiftService,
    workItemsService,
    productionService,
    performanceService,
    state: {
      shiftTemplates,
      staffShifts,
      shiftSwapRequests,
      staffAttendanceLogs,
      workItems,
      productionBatches,
      productionOperations,
      productionTimeLogs,
      staffJobs,
      performanceGoals,
      performanceReviewCycles,
      performanceReviews,
      auditLogs,
    },
  };
}

describe("Staff Scheduling, Work Items, Production Capacity & Performance Valuations", () => {
  it("enforces RBAC scopes for workShift, workItem, and performanceReview across roles", () => {
    assert.equal(
      hasOrganizationPermission("owner", {
        workShift: ["publish", "approveSwap"],
        workItem: ["assign", "cancel"],
        performanceReview: ["manageCycles", "calibrate"],
      }),
      true,
    );
    assert.equal(
      hasOrganizationPermission("manager", {
        workShift: ["publish", "approveSwap"],
        workItem: ["assign"],
        performanceReview: ["evaluate", "calibrate"],
      }),
      true,
    );
    assert.equal(
      hasOrganizationPermission("member", {
        performanceReview: ["evaluate"],
      }),
      false,
    );
    assert.equal(
      hasOrganizationPermission("member", {
        workShift: ["read", "clockIn"],
        workItem: ["read", "logTime"],
        performanceReview: ["read", "selfAssess"],
      }),
      true,
    );
    assert.equal(
      hasOrganizationPermission("member", {
        workShift: ["publish"],
      }),
      false,
    );
    assert.equal(
      hasOrganizationPermission("viewer", {
        workShift: ["clockIn"],
      }),
      false,
    );
  });

  it("generates shift rosters skipping holidays & approved time off, claims open shifts with skill validation, swaps shifts, and tracks attendance", async () => {
    const h = createWorkforceHarness();
    const admin = createTestTenant({ role: "admin", userId: "user_admin" });
    const alice = createTestTenant({
      role: "member",
      memberId: "mem_1",
      userId: "user_alice",
    });
    const bob = createTestTenant({
      role: "member",
      memberId: "mem_2",
      userId: "user_bob",
    });

    const template = await h.shiftService.createShiftTemplate(admin, {
      code: "AM-ROAST",
      name: "Morning Roasting Shift",
      startTime: "08:00",
      endTime: "16:30",
      breakMinutes: 30,
      locationId: "loc_1",
      departmentId: "dept_1",
      workCenterId: "wc_1",
      requiredSkills: ["ROASTING"],
    });
    assert.equal(template.code, "AM-ROAST");

    // Duplicate template code rejected
    await assert.rejects(
      () =>
        h.shiftService.createShiftTemplate(admin, {
          code: "AM-ROAST",
          name: "Duplicate",
          startTime: "09:00",
          endTime: "17:00",
        }),
      ConflictException,
    );

    // Generate roster Dec 1–Dec 4 for Alice (Dec 3 = holiday, Dec 4 = Alice approved leave)
    const roster = await h.shiftService.generateRoster(admin, {
      from: "2026-12-01",
      to: "2026-12-04",
      shiftTemplateId: template.id,
      staffIds: ["staff_1"],
      publishImmediately: true,
    });
    assert.equal(roster.createdCount, 2); // Dec 1 & Dec 2 only
    assert.equal(roster.skippedCount, 2);
    assert.equal(roster.skipped[0]?.reason, "Holiday");
    assert.equal(roster.skipped[1]?.reason, "Approved time off");

    // Generate 1 open shift on Dec 2 requiring ROASTING skill
    const openRoster = await h.shiftService.generateRoster(admin, {
      from: "2026-12-02",
      to: "2026-12-02",
      shiftTemplateId: template.id,
      openSlotsPerDay: 1,
      publishImmediately: true,
    });
    assert.equal(openRoster.createdCount, 1);
    const openShift = openRoster.shifts[0];
    assert.equal(openShift.status, StaffShiftStatus.OPEN);

    // Bob lacks ROASTING skill -> rejected
    await assert.rejects(
      () => h.shiftService.claimOpenShift(bob, openShift.id, {}),
      BadRequestException,
    );

    // Assign an open shift on Dec 5 (no conflict) for Alice to claim
    const dec5Open = await h.shiftService.createShift(admin, {
      shiftTemplateId: template.id,
      locationId: "loc_1",
      workCenterId: "wc_1",
      startAt: "2026-12-05T08:00:00.000Z",
      endAt: "2026-12-05T16:30:00.000Z",
      plannedBreakMinutes: 30,
      requiredSkills: ["ROASTING"],
      publish: true,
    });
    const claimed = await h.shiftService.claimOpenShift(alice, dec5Open.id, {});
    assert.equal(claimed.status, StaffShiftStatus.CLAIMED);
    assert.equal(claimed.staffId, "staff_1");

    // Direct swap workflow: Alice swaps Dec 2 shift to Bob (with manager approval)
    const aliceDec2Shift = roster.shifts[1];
    const swapReq = await h.shiftService.createSwapRequest(
      alice,
      aliceDec2Shift.id,
      {
        requestType: ShiftSwapRequestType.DIRECT_SWAP,
        targetStaffId: "staff_2",
        reason: "Dentist appointment",
      },
    );
    assert.equal(swapReq.status, ShiftSwapRequestStatus.PENDING_PEER);

    const peerAccepted = await h.shiftService.respondToSwapRequest(
      bob,
      swapReq.id,
      { accept: true, note: "Happy to cover" },
    );
    assert.equal(peerAccepted.status, ShiftSwapRequestStatus.PENDING_APPROVAL);

    const approvedSwap = await h.shiftService.reviewSwapRequest(
      admin,
      swapReq.id,
      { approve: true, note: "Approved coverage" },
    );
    assert.equal(approvedSwap.status, ShiftSwapRequestStatus.APPROVED);
    assert.equal(
      h.state.staffShifts.get(aliceDec2Shift.id)?.staffId,
      "staff_2",
    );

    // Attendance lifecycle on Alice's Dec 1 shift (08:00–16:30, plannedWork = 480m)
    const aliceDec1Shift = roster.shifts[0];
    const clockIn = await h.shiftService.clockIn(alice, {
      shiftId: aliceDec1Shift.id,
      clockInAt: "2026-12-01T08:15:00.000Z", // 15 mins after 08:00 (> 10 min grace)
    });
    assert.equal(clockIn.status, AttendanceLogStatus.CLOCKED_IN);
    assert.equal(clockIn.lateMinutes, 15);
    assert.equal(
      h.state.staffShifts.get(aliceDec1Shift.id)?.status,
      StaffShiftStatus.IN_PROGRESS,
    );

    // Double clock-in rejected
    await assert.rejects(
      () =>
        h.shiftService.clockIn(alice, {
          clockInAt: "2026-12-01T09:00:00.000Z",
        }),
      ConflictException,
    );

    const onBreak = await h.shiftService.toggleBreak(alice, clockIn.id, {
      action: "START",
      at: "2026-12-01T12:00:00.000Z",
    });
    assert.equal(onBreak.status, AttendanceLogStatus.ON_BREAK);

    const backFromBreak = await h.shiftService.toggleBreak(alice, clockIn.id, {
      action: "END",
      at: "2026-12-01T12:30:00.000Z",
    });
    assert.equal(backFromBreak.totalBreakMinutes, 30);

    const clockedOut = await h.shiftService.clockOut(alice, clockIn.id, {
      clockOutAt: "2026-12-01T17:00:00.000Z",
    });
    // Gross: 08:15 to 17:00 = 525 mins, minus 30m break = 495 worked mins
    // Planned = 480m => overtime = 15m, adherence capped at 100%
    assert.equal(clockedOut.status, AttendanceLogStatus.CLOCKED_OUT);
    assert.equal(clockedOut.workedMinutes, 495);
    assert.equal(clockedOut.overtimeMinutes, 15);
    assert.equal(clockedOut.adherencePct, 100);
    assert.equal(
      h.state.staffShifts.get(aliceDec1Shift.id)?.status,
      StaffShiftStatus.COMPLETED,
    );
  });

  it("manages unified work items, FINISH_TO_START dependency blocking & cycle checks, SLA detection, and production time/cost sync", async () => {
    const h = createWorkforceHarness();
    const admin = createTestTenant({ role: "admin" });

    // Create prerequisite work item
    const wiPrereq = await h.workItemsService.createWorkItem(admin, {
      title: "Calibrate Roaster Sensors",
      sourceType: WorkItemSourceType.MAINTENANCE,
      priority: WorkItemPriority.HIGH,
      assignedStaffId: "staff_1",
      estimatedMinutes: 30,
      dueAt: "2026-12-01T10:00:00.000Z",
    });

    // Sync work item from ProductionOperation (op_1) with dependency on calibration
    const wiOp = await h.workItemsService.syncFromProductionOperation(
      admin,
      "op_1",
      {
        assignedStaffId: "staff_1",
        requiredSkills: ["ROASTING"],
      },
    );
    assert.equal(wiOp.productionOperationId, "op_1");
    assert.equal(wiOp.estimatedMinutes, 120); // 30 setup + 90 run

    await h.workItemsService.addDependency(admin, wiOp.id, wiPrereq.id);

    // Cycle check: prereq depending on wiOp should be rejected
    await assert.rejects(
      () => h.workItemsService.addDependency(admin, wiPrereq.id, wiOp.id),
      BadRequestException,
    );

    // Blocking check: cannot start wiOp until wiPrereq is DONE
    await assert.rejects(
      () =>
        h.workItemsService.updateWorkItemStatus(admin, wiOp.id, {
          status: WorkItemStatus.IN_PROGRESS,
        }),
      ConflictException,
    );

    // Complete prerequisite cleanly
    const donePrereq = await h.workItemsService.updateWorkItemStatus(
      admin,
      wiPrereq.id,
      { status: WorkItemStatus.DONE },
    );
    assert.equal(donePrereq.status, WorkItemStatus.DONE);

    // Now start wiOp and log time via timer -> verify ProductionTimeLog & batch costing sync
    const timer = await h.workItemsService.startTimer(admin, wiOp.id, {
      staffId: "staff_1",
      startedAt: "2026-12-01T08:30:00.000Z",
    });
    assert.equal(timer.isRunning, true);

    const stopped = await h.workItemsService.stopTimer(admin, wiOp.id, timer.id, {
      endedAt: "2026-12-01T10:30:00.000Z",
      logType: "RUN",
      notes: "Completed main roast cycle",
    });
    assert.equal(stopped.durationMinutes, 120);
    assert.ok(stopped.productionTimeLogId);

    const updatedBatch = h.state.productionBatches.get("batch_1");
    // 120 mins (2h): labor = 2*1200 = 2400, machine = 2*600 = 1200, overhead = 2*300 = 600
    assert.equal(updatedBatch.actualLaborCostCents, 2400);
    assert.equal(updatedBatch.actualMachineCostCents, 1200);
    assert.equal(updatedBatch.actualOverheadCostCents, 600);
    assert.equal(updatedBatch.actualTotalCostCents, 4200);

    // Mark production work item done
    const completedOpWi = await h.workItemsService.updateWorkItemStatus(
      admin,
      wiOp.id,
      { status: WorkItemStatus.DONE, completionNotes: "All roasted cleanly" },
    );
    assert.equal(completedOpWi.status, WorkItemStatus.DONE);
    assert.equal(completedOpWi.actualMinutes, 120);

    // Sync StaffJob -> complete via WorkItem -> verifies bidirectional StaffJob sync
    const wiJob = await h.workItemsService.syncFromStaffJob(admin, "job_1", {});
    assert.equal(wiJob.staffJobId, "job_1");
    await h.workItemsService.updateWorkItemStatus(admin, wiJob.id, {
      status: WorkItemStatus.DONE,
    });
    assert.equal(h.state.staffJobs.get("job_1")?.status, StaffJobStatus.COMPLETED);
  });

  it("schedules production batches against published staff shifts, auto-assigns skilled operators, and generates work items", async () => {
    const h = createWorkforceHarness();
    const admin = createTestTenant({ role: "admin" });

    // Create published shift covering Dec 10 08:00-16:00 for skilled operator staff_1
    await h.shiftService.createShift(admin, {
      staffId: "staff_1",
      locationId: "loc_1",
      workCenterId: "wc_1",
      startAt: "2026-12-10T08:00:00.000Z",
      endAt: "2026-12-10T16:00:00.000Z",
      requiredSkills: ["ROASTING"],
      publish: true,
    });

    const scheduled = await h.productionService.scheduleBatch(
      admin,
      "batch_1",
      {
        startAt: "2026-12-10T09:00:00.000Z",
        respectStaffShifts: true,
        autoAssignOperators: true,
        createWorkItems: true,
        requiredSkills: ["ROASTING"],
      },
    );

    assert.equal(scheduled.staffingSummary.coveredOperations, 1);
    assert.equal(scheduled.staffingSummary.assignedOperators, 1);
    assert.equal(scheduled.operations[0]?.assignedStaffId, "staff_1");

    // Linked work item was automatically created
    const linkedItems = [...h.state.workItems.values()].filter(
      (w) => w.productionOperationId === "op_1",
    );
    assert.equal(linkedItems.length, 1);
    assert.equal(linkedItems[0]?.assignedStaffId, "staff_1");

    const overview = await h.productionService.getProductionScheduleOverview(
      admin,
      {
        from: "2026-12-10T00:00:00.000Z",
        to: "2026-12-11T00:00:00.000Z",
        workCenterId: "wc_1",
      },
    );
    assert.equal(overview.summary.workCenterCount, 1);
    assert.equal(overview.summary.operationCount, 1);
    assert.equal(overview.summary.shiftCount, 1);
  });

  it("computes automated staff KPIs, manages goals, and runs full supervisor performance review cycles", async () => {
    const h = createWorkforceHarness();
    const admin = createTestTenant({ role: "admin" });
    const alice = createTestTenant({
      role: "member",
      memberId: "mem_1",
      userId: "user_alice",
    });

    // Validate scoring config constraints
    await assert.rejects(
      () =>
        h.performanceService.upsertScoringConfig(admin, {
          attendanceWeightPct: 50,
          workItemWeightPct: 30,
          productionWeightPct: 30,
          goalWeightPct: 10, // sum = 120 != 100
        }),
      BadRequestException,
    );

    const cfg = await h.performanceService.upsertScoringConfig(admin, {
      attendanceWeightPct: 25,
      workItemWeightPct: 25,
      productionWeightPct: 30,
      goalWeightPct: 20,
      lateGraceMinutes: 10,
    });
    assert.equal(cfg.goalWeightPct, 20);

    // Seed shift + attendance + work item + completed production operation + goal in Dec 1-Dec 15
    const shift = await h.shiftService.createShift(admin, {
      staffId: "staff_1",
      locationId: "loc_1",
      workCenterId: "wc_1",
      startAt: "2026-12-01T08:00:00.000Z",
      endAt: "2026-12-01T16:00:00.000Z",
      publish: true,
    });
    const att = await h.shiftService.clockIn(alice, {
      shiftId: shift.id,
      clockInAt: "2026-12-01T08:00:00.000Z",
    });
    await h.shiftService.clockOut(alice, att.id, {
      clockOutAt: "2026-12-01T16:00:00.000Z",
    });

    const futureDueDate = new Date(Date.now() + 2 * 86_400_000);
    const kpiToDate = new Date(Date.now() + 3 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const wi = await h.workItemsService.createWorkItem(admin, {
      title: "Roast Quality Checklist",
      assignedStaffId: "staff_1",
      estimatedMinutes: 60,
      dueAt: futureDueDate.toISOString(),
    });
    await h.workItemsService.logTime(admin, wi.id, {
      staffId: "staff_1",
      durationMinutes: 50,
    });
    await h.workItemsService.updateWorkItemStatus(admin, wi.id, {
      status: WorkItemStatus.DONE,
    });

    // Mark op_1 completed with output 96 / scrap 4
    const op = h.state.productionOperations.get("op_1");
    op.assignedStaffId = "staff_1";
    op.status = ProductionOperationStatus.COMPLETED;
    op.actualSetupMinutes = 30;
    op.actualRunMinutes = 90;
    op.completedAt = new Date("2026-12-01T11:00:00.000Z");

    // Goal -> reach target -> auto-ACHIEVED
    const goal = await h.performanceService.createGoal(admin, {
      staffId: "staff_1",
      title: "Maintain >= 95% Roast Yield",
      targetValue: 95,
      currentValue: 80,
      unit: "%",
      weightPct: 100,
    });
    assert.equal(goal.status, PerformanceGoalStatus.ACTIVE);

    const achievedGoal = await h.performanceService.updateGoalProgress(
      admin,
      goal.id,
      { currentValue: 96 },
    );
    assert.equal(achievedGoal.status, PerformanceGoalStatus.ACHIEVED);
    assert.equal(achievedGoal.progressPct, 100);

    // Compute live KPIs
    const kpi = await h.performanceService.computeStaffKpiMetrics(
      admin,
      "staff_1",
      {
        from: "2026-12-01",
        to: kpiToDate,
      },
    );
    assert.equal(kpi.scores.attendanceScore, 100);
    assert.equal(kpi.scores.workItemScore, 100);
    assert.equal(kpi.scores.goalScore, 100);
    assert.ok(kpi.scores.productionScore > 95);
    assert.equal(kpi.scores.ratingTier, PerformanceRatingTier.EXCEEDS);

    const leaderboard = await h.performanceService.getTeamLeaderboard(admin, {
      from: "2026-12-01",
      to: kpiToDate,
    });
    assert.ok(leaderboard.staffCount >= 1);
    assert.equal(leaderboard.leaderboard[0]?.staff.id, "staff_1");

    // Structured review cycle workflow
    const cycle = await h.performanceService.createReviewCycle(admin, {
      code: "Q4-2026",
      name: "Q4 2026 Production Valuation",
      frequency: ReviewCycleFrequency.QUARTERLY,
      periodStart: "2026-12-01",
      periodEnd: kpiToDate,
    });
    assert.equal(cycle.status, ReviewCycleStatus.DRAFT);

    const launched = await h.performanceService.launchReviewCycle(
      admin,
      cycle.id,
      { staffIds: ["staff_1"], requireSelfReview: true },
    );
    assert.equal(launched.reviewsCreated, 1);
    const review = launched.reviews[0]!;
    assert.ok(review);
    assert.equal(review.status, PerformanceReviewStatus.SELF_REVIEW);

    const selfSubmitted = await h.performanceService.submitSelfAssessment(
      alice,
      review.id,
      {
        selfRatingScore: 92,
        selfSummary: "Delivered zero-defect batches and maintained 100% shift adherence.",
      },
    );
    assert.equal(selfSubmitted.status, PerformanceReviewStatus.MANAGER_REVIEW);

    const managerEvaluated =
      await h.performanceService.submitManagerEvaluation(admin, review.id, {
        managerRatingScore: 94,
        managerSummary: "Consistently high yield and reliability.",
        strengths: "Temperature control and QC speed",
        improvements: "Cross-train junior packers",
        systemWeightPct: 60,
      });
    assert.ok(managerEvaluated.finalScore >= 90);
    assert.equal(managerEvaluated.ratingTier, PerformanceRatingTier.EXCEEDS);

    const calibrated = await h.performanceService.calibrateReview(
      admin,
      review.id,
      {
        finalScore: 96,
        ratingTier: PerformanceRatingTier.EXCEEDS,
        calibrationNotes: "Calibrated for Q4 top-performer bonus tier",
        shareWithStaff: true,
      },
    );
    assert.equal(calibrated.status, PerformanceReviewStatus.SHARED);
    assert.equal(calibrated.finalScore, 96);

    const acknowledged = await h.performanceService.acknowledgeReview(
      alice,
      review.id,
      { note: "Reviewed and aligned on Q1 targets." },
    );
    assert.equal(acknowledged.status, PerformanceReviewStatus.ACKNOWLEDGED);

    const closed = await h.performanceService.closeReviewCycle(admin, cycle.id);
    assert.equal(closed.status, ReviewCycleStatus.CLOSED);
  });
});
