import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import {
  AttendanceApprovalStatus,
  AttendanceLogStatus,
  DeviceCheckInStatus,
  GeofenceEnforcementMode,
  RegisteredDeviceStatus,
  ShiftHandoverStatus,
  ShiftSwapRequestStatus,
  ShiftSwapRequestType,
  StaffJobStatus,
  StaffShiftStatus,
  StaffStatus,
  TimesheetPeriodStatus,
  UnclosedTimerBehavior,
  WorkItemPriority,
  WorkItemSourceType,
  WorkItemStatus,
  withOrganizationIsolation,
  type PrismaClient,
} from "@scace/db";
import { auth } from "../auth/auth.config.js";
import { OAuthClientsService } from "../auth/oauth-clients.service.js";
import { OAuthProviderService } from "../auth/oauth-provider.service.js";
import { PatService } from "../auth/pat.service.js";
import {
  ALL_ERP_SCOPES,
  getResolvedPermissionsForRole,
} from "../auth/permissions.js";
import { sha256Hex } from "../auth/crypto.utils.js";
import { UnifiedAuthGuard } from "../auth/unified-auth.guard.js";
import { BillingEnforcementService } from "../billing/billing-enforcement.service.js";
import { CommunicationOutboxService } from "../communications/communication-outbox.service.js";
import { CrmBridgeService } from "../crm/crm-bridge.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { ExpiryService } from "../expiry/expiry.service.js";
import { FulfillmentNotificationsService } from "../fulfillments/fulfillment-notifications.service.js";
import { StaffJobsService } from "../fulfillments/staff-jobs.service.js";
import { InventoryService } from "../locations/inventory.service.js";
import { LocationsController } from "../locations/locations.controller.js";
import { LocationsService } from "../locations/locations.service.js";
import { McpController } from "../mcp/mcp.controller.js";
import { McpPolicyService } from "../mcp/mcp-policy.service.js";
import { McpProtocolController } from "../mcp/mcp-protocol.controller.js";
import { McpService } from "../mcp/mcp.service.js";
import { McpToolsService } from "../mcp/mcp-tools.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { EnterpriseExceptionFilter } from "../observability/enterprise-exception.filter.js";
import { SentryService } from "../observability/sentry.service.js";
import { OrderPlanningService } from "../order-planning/order-planning.service.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { PricingEngineService } from "../pricing/pricing-engine.service.js";
import { ProductionEngineeringService } from "../production/engineering.service.js";
import { ProductionExecutionService } from "../production/production-execution.service.js";
import { ProductionService } from "../production/production.service.js";
import { RedisService } from "../redis/redis.service.js";
import { ReportsService } from "../reports/reports.service.js";
import { AttachmentsService } from "../storage/attachments.service.js";
import { TemporalActivitiesService } from "../temporal/temporal-activities.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import { WorkItemsController } from "../work-items/work-items.controller.js";
import { WorkItemsService } from "../work-items/work-items.service.js";
import { AvailabilityService } from "./availability.service.js";
import { ManagerApprovalsController } from "./manager-approvals.controller.js";
import { ManagerApprovalsService } from "./manager-approvals.service.js";
import { ShiftSchedulingService } from "./shift-scheduling.service.js";
import { WorkShiftsController } from "./work-shifts.controller.js";

function createEnterpriseShiftStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const now = new Date();
  // Active shift starting 5 mins ago and ending in 4 hours (so +60m window works & overtime can be tested easily via explicit clockOutAt)
  const shift1Start = new Date(now.getTime() - 5 * 60_000);
  const shift1End = new Date(shift1Start.getTime() + 4 * 3_600_000);
  const shift2Start = new Date(shift1End.getTime());
  const shift2End = new Date(shift2Start.getTime() + 4 * 3_600_000);

  const organizations = new Map<string, any>([
    ["org_1", { id: "org_1", name: "Scace Roasters", slug: "scace-roasters" }],
    ["org_2", { id: "org_2", name: "Other Org", slug: "other-org" }],
  ]);

  const users = new Map<string, any>([
    [
      "user_admin",
      {
        id: "user_admin",
        email: "admin@scace.test",
        name: "Ops Admin",
        emailVerified: true,
        role: "admin",
      },
    ],
    [
      "user_manager",
      {
        id: "user_manager",
        email: "manager@scace.test",
        name: "Floor Manager",
        emailVerified: true,
        role: "manager",
      },
    ],
    [
      "user_member",
      {
        id: "user_member",
        email: "barista@scace.test",
        name: "Alex Staff",
        emailVerified: true,
        role: "member",
      },
    ],
    [
      "user_org2",
      {
        id: "user_org2",
        email: "owner@org2.test",
        name: "Org2 Owner",
        emailVerified: true,
        role: "admin",
      },
    ],
  ]);

  const members = new Map<string, any>([
    [
      "mem_admin",
      {
        id: "mem_admin",
        organizationId: "org_1",
        userId: "user_admin",
        role: "admin",
        permissions: getResolvedPermissionsForRole("admin"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "mem_manager",
      {
        id: "mem_manager",
        organizationId: "org_1",
        userId: "user_manager",
        role: "manager",
        permissions: getResolvedPermissionsForRole("manager"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "mem_member",
      {
        id: "mem_member",
        organizationId: "org_1",
        userId: "user_member",
        role: "member",
        permissions: getResolvedPermissionsForRole("member"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "mem_org2",
      {
        id: "mem_org2",
        organizationId: "org_2",
        userId: "user_org2",
        role: "owner",
        permissions: getResolvedPermissionsForRole("owner"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
  ]);

  const sessions = new Map<string, any>([
    [
      "tok_admin",
      {
        id: "sess_admin",
        token: "tok_admin",
        userId: "user_admin",
        activeOrganizationId: "org_1",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
    [
      "tok_manager",
      {
        id: "sess_manager",
        token: "tok_manager",
        userId: "user_manager",
        activeOrganizationId: "org_1",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
    [
      "tok_member",
      {
        id: "sess_member",
        token: "tok_member",
        userId: "user_member",
        activeOrganizationId: "org_1",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
    [
      "tok_org2",
      {
        id: "sess_org2",
        token: "tok_org2",
        userId: "user_org2",
        activeOrganizationId: "org_2",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
  ]);

  const pats = new Map<string, any>([
    [
      "pat_org1_mcp",
      {
        id: "pat_org1_mcp",
        organizationId: "org_1",
        userId: "user_manager",
        name: "Shift Ops Agent",
        tokenPrefix: "scace_pat_ops",
        tokenHash: sha256Hex("scace_pat_ops_secret"),
        scopes: [...ALL_ERP_SCOPES],
        ipAllowlist: [],
        revokedAt: null,
        expiresAt: new Date(Date.now() + 30 * 86_400_000),
        lastUsedAt: null,
        lastUsedIp: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  ]);

  const locations = new Map<string, any>([
    [
      "loc_main",
      {
        id: "loc_main",
        organizationId: "org_1",
        code: "LOC-MAIN",
        name: "Downtown Flagship",
        type: "RETAIL_STORE",
        status: "ACTIVE",
        isDefault: true,
        latitude: -1.2921,
        longitude: 36.8219,
        geofenceRadiusMeters: 200,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  ]);

  const departments = new Map<string, any>([
    [
      "dept_floor",
      {
        id: "dept_floor",
        organizationId: "org_1",
        code: "FLOOR",
        name: "Store Floor",
      },
    ],
  ]);

  const teams = new Map<string, any>();
  const workCenters = new Map<string, any>([
    [
      "wc_bar",
      {
        id: "wc_bar",
        organizationId: "org_1",
        code: "WC-BAR",
        name: "Espresso Bar",
        hourlyLaborRateCents: 2000,
        hourlyMachineRateCents: 500,
        overheadRateCents: 200,
        overheadType: "FIXED_PER_HOUR",
      },
    ],
  ]);

  const staffProfiles = new Map<string, any>([
    [
      "staff_alex",
      {
        id: "staff_alex",
        organizationId: "org_1",
        memberId: "mem_member",
        userId: "user_member",
        employeeCode: "EMP-101",
        displayName: "Alex Staff",
        jobTitle: "Lead Barista",
        status: StaffStatus.ACTIVE,
        locationId: "loc_main",
        departmentId: "dept_floor",
        teamId: null,
        skills: ["espresso", "opening"],
        weeklyMaxHours: 40,
      },
    ],
    [
      "staff_jordan",
      {
        id: "staff_jordan",
        organizationId: "org_1",
        memberId: "mem_manager",
        userId: "user_manager",
        employeeCode: "EMP-102",
        displayName: "Jordan Manager",
        jobTitle: "Floor Manager",
        status: StaffStatus.ACTIVE,
        locationId: "loc_main",
        departmentId: "dept_floor",
        teamId: null,
        skills: ["espresso", "closing", "qa"],
        weeklyMaxHours: 40,
      },
    ],
  ]);

  const registeredDevices = new Map<string, any>([
    [
      "dev_pos_1",
      {
        id: "dev_pos_1",
        organizationId: "org_1",
        locationId: "loc_main",
        deviceCode: "KIOSK-01",
        name: "Front Kiosk",
        status: RegisteredDeviceStatus.ACTIVE,
      },
    ],
  ]);

  const deviceCheckInSessions = new Map<string, any>();
  const shiftAttendancePolicies = new Map<string, any>();
  const staffShifts = new Map<string, any>([
    [
      "shift_morning",
      {
        id: "shift_morning",
        organizationId: "org_1",
        shiftNumber: "SHF-MORN-01",
        shiftTemplateId: null,
        staffId: "staff_alex",
        locationId: "loc_main",
        departmentId: "dept_floor",
        teamId: null,
        workCenterId: "wc_bar",
        title: "Morning Bar Shift",
        shiftDate: new Date(shift1Start.toISOString().slice(0, 10) + "T00:00:00.000Z"),
        startAt: shift1Start,
        endAt: shift1End,
        plannedBreakMinutes: 0,
        plannedWorkMinutes: 240,
        timezone: "UTC",
        requiredSkills: ["espresso"],
        status: StaffShiftStatus.PUBLISHED,
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    [
      "shift_afternoon",
      {
        id: "shift_afternoon",
        organizationId: "org_1",
        shiftNumber: "SHF-AFT-01",
        shiftTemplateId: null,
        staffId: "staff_jordan",
        locationId: "loc_main",
        departmentId: "dept_floor",
        teamId: null,
        workCenterId: "wc_bar",
        title: "Afternoon Bar Shift",
        shiftDate: new Date(shift2Start.toISOString().slice(0, 10) + "T00:00:00.000Z"),
        startAt: shift2Start,
        endAt: shift2End,
        plannedBreakMinutes: 0,
        plannedWorkMinutes: 240,
        timezone: "UTC",
        requiredSkills: ["closing"],
        status: StaffShiftStatus.PUBLISHED,
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  ]);

  const staffAttendanceLogs = new Map<string, any>();
  const shiftHandovers = new Map<string, any>();
  const timesheetPeriods = new Map<string, any>();
  const staffJobs = new Map<string, any>([
    [
      "job_1",
      {
        id: "job_1",
        organizationId: "org_1",
        jobNumber: "JOB-001",
        title: "Roast Calibration",
        status: StaffJobStatus.ASSIGNED,
        assignedStaffId: "staff_alex",
        priority: 2,
        startedAt: null,
        completedAt: null,
      },
    ],
  ]);

  const workItems = new Map<string, any>([
    [
      "wi_1",
      {
        id: "wi_1",
        organizationId: "org_1",
        itemNumber: "WI-001",
        title: "Calibrate Espresso Grinders",
        description: "Dial in morning shot weights",
        sourceType: WorkItemSourceType.STAFF_JOB,
        priority: WorkItemPriority.HIGH,
        status: WorkItemStatus.TODO,
        locationId: "loc_main",
        departmentId: "dept_floor",
        teamId: null,
        assignedStaffId: "staff_alex",
        staffShiftId: null,
        workCenterId: "wc_bar",
        productionBatchId: null,
        productionOperationId: null,
        staffJobId: "job_1",
        fulfillmentId: null,
        orderId: null,
        parentWorkItemId: null,
        requiredSkills: ["espresso"],
        tags: [],
        checklist: [
          { id: "c1", label: "Purge hoppers", done: false },
          { id: "c2", label: "Verify 18g dose / 36g yield", done: false },
        ],
        estimatedMinutes: 30,
        actualMinutes: 0,
        reworkCount: 0,
        scheduledStartAt: null,
        scheduledEndAt: null,
        dueAt: new Date(Date.now() + 2 * 3_600_000),
        startedAt: null,
        completedAt: null,
        cancelledAt: null,
        slaBreached: false,
        completionOutcome: null,
        completionNotes: null,
        submittedForReviewAt: null,
        submittedByStaffId: null,
        reviewedByUserId: null,
        reviewedAt: null,
        reviewDecision: null,
        reviewNote: null,
        blockedReason: null,
        metadata: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    [
      "wi_carryover",
      {
        id: "wi_carryover",
        organizationId: "org_1",
        itemNumber: "WI-002",
        title: "Deep Clean Milk Steamer Lines",
        description: "End-of-shift hygiene task",
        sourceType: WorkItemSourceType.GENERAL,
        priority: WorkItemPriority.NORMAL,
        status: WorkItemStatus.TODO,
        locationId: "loc_main",
        departmentId: "dept_floor",
        teamId: null,
        assignedStaffId: "staff_alex",
        staffShiftId: "shift_morning",
        workCenterId: "wc_bar",
        productionBatchId: null,
        productionOperationId: null,
        staffJobId: null,
        fulfillmentId: null,
        orderId: null,
        parentWorkItemId: null,
        requiredSkills: [],
        tags: [],
        checklist: null,
        estimatedMinutes: 20,
        actualMinutes: 0,
        reworkCount: 0,
        scheduledStartAt: null,
        scheduledEndAt: null,
        dueAt: new Date(Date.now() + 5 * 3_600_000),
        startedAt: null,
        completedAt: null,
        cancelledAt: null,
        slaBreached: false,
        completionOutcome: null,
        completionNotes: null,
        submittedForReviewAt: null,
        submittedByStaffId: null,
        reviewedByUserId: null,
        reviewedAt: null,
        reviewDecision: null,
        reviewNote: null,
        blockedReason: null,
        metadata: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  ]);

  const workItemTimeEntries = new Map<string, any>();
  const workItemComments = new Map<string, any>();
  const workItemDependencies = new Map<string, any>();
  const shiftSwapRequests = new Map<string, any>([
    [
      "swap_pending",
      {
        id: "swap_pending",
        organizationId: "org_1",
        shiftId: "shift_afternoon",
        requesterStaffId: "staff_jordan",
        targetStaffId: "staff_alex",
        targetShiftId: null,
        requestType: ShiftSwapRequestType.DIRECT_SWAP,
        status: ShiftSwapRequestStatus.PENDING_APPROVAL,
        reason: "Need coverage",
        peerRespondedAt: new Date(Date.now() - 400 * 60_000),
        reviewedByUserId: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: new Date(Date.now() - 400 * 60_000),
        updatedAt: new Date(Date.now() - 400 * 60_000),
      },
    ],
  ]);
  const mcpSecurityPolicies = new Map<string, any>();
  const mcpClientRules = new Map<string, any>();
  const mcpActionRecords = new Map<string, any>();
  const auditLogs: any[] = [];

  const matchesFilter = (val: any, cond: any): boolean => {
    if (cond === undefined) return true;
    if (cond === null || typeof cond !== "object" || cond instanceof Date) {
      if (cond instanceof Date && val instanceof Date) {
        return cond.getTime() === val.getTime();
      }
      return val === cond;
    }
    if ("equals" in cond) return matchesFilter(val, cond.equals);
    if ("not" in cond) return !matchesFilter(val, cond.not);
    if ("in" in cond) return Array.isArray(cond.in) && cond.in.includes(val);
    if ("notIn" in cond) return Array.isArray(cond.notIn) && !cond.notIn.includes(val);
    if ("gt" in cond) {
      if (val == null) return false;
      return val instanceof Date && cond.gt instanceof Date
        ? val.getTime() > cond.gt.getTime()
        : val > cond.gt;
    }
    if ("gte" in cond) {
      if (val == null) return false;
      return val instanceof Date && cond.gte instanceof Date
        ? val.getTime() >= cond.gte.getTime()
        : val >= cond.gte;
    }
    if ("lt" in cond) {
      if (val == null) return false;
      return val instanceof Date && cond.lt instanceof Date
        ? val.getTime() < cond.lt.getTime()
        : val < cond.lt;
    }
    if ("lte" in cond) {
      if (val == null) return false;
      return val instanceof Date && cond.lte instanceof Date
        ? val.getTime() <= cond.lte.getTime()
        : val <= cond.lte;
    }
    if ("contains" in cond && typeof val === "string") {
      return val.toLowerCase().includes(String(cond.contains).toLowerCase());
    }
    if ("hasEvery" in cond) {
      return Array.isArray(val) && cond.hasEvery.every((item: any) => val.includes(item));
    }
    return true;
  };

  const matchRow = (row: any, where: any): boolean => {
    if (!where) return true;
    if (Array.isArray(where.AND) && !where.AND.every((s: any) => matchRow(row, s))) {
      return false;
    }
    if (Array.isArray(where.OR) && !where.OR.some((s: any) => matchRow(row, s))) {
      return false;
    }
    for (const [k, v] of Object.entries(where)) {
      if (k === "AND" || k === "OR") continue;
      if (k === "organizationId_userId" && v && typeof v === "object") {
        if (
          row.organizationId !== (v as any).organizationId ||
          row.userId !== (v as any).userId
        ) {
          return false;
        }
        continue;
      }
      if (k === "organizationId_patId" && v && typeof v === "object") {
        if (
          row.organizationId !== (v as any).organizationId ||
          row.patId !== (v as any).patId
        ) {
          return false;
        }
        continue;
      }
      if (k === "staff" && v && typeof v === "object") {
        const st = staffProfiles.get(row.staffId);
        if (!st || !matchRow(st, v)) return false;
        continue;
      }
      if (k === "shift" && v && typeof v === "object") {
        const sh = staffShifts.get(row.shiftId);
        if (!sh || !matchRow(sh, v)) return false;
        continue;
      }
      if (!matchesFilter(row[k], v)) return false;
    }
    return true;
  };

  const applyData = (existing: any, data: Record<string, any>) => {
    const copy = { ...existing };
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && "increment" in v) {
        copy[k] = Number(copy[k] ?? 0) + Number((v as any).increment);
      } else if (v !== undefined) {
        copy[k] = v;
      }
    }
    copy.updatedAt = new Date();
    return copy;
  };

  const hydrateShift = (row: any, include?: any) => {
    if (!row) return null;
    const copy: any = { ...row };
    if (include?.staff) copy.staff = row.staffId ? staffProfiles.get(row.staffId) ?? null : null;
    if (include?.location) copy.location = row.locationId ? locations.get(row.locationId) ?? null : null;
    if (include?.department) copy.department = row.departmentId ? departments.get(row.departmentId) ?? null : null;
    if (include?.team) copy.team = row.teamId ? teams.get(row.teamId) ?? null : null;
    if (include?.workCenter) copy.workCenter = row.workCenterId ? workCenters.get(row.workCenterId) ?? null : null;
    return copy;
  };

  const hydrateWorkItem = (row: any, include?: any) => {
    if (!row) return null;
    const copy: any = { ...row };
    if (include?.assignedStaff) {
      copy.assignedStaff = row.assignedStaffId ? staffProfiles.get(row.assignedStaffId) ?? null : null;
    }
    if (include?.location) copy.location = row.locationId ? locations.get(row.locationId) ?? null : null;
    if (include?.department) copy.department = row.departmentId ? departments.get(row.departmentId) ?? null : null;
    if (include?.staffShift) copy.staffShift = row.staffShiftId ? staffShifts.get(row.staffShiftId) ?? null : null;
    if (include?.workCenter) copy.workCenter = row.workCenterId ? workCenters.get(row.workCenterId) ?? null : null;
    if (include?.staffJob) copy.staffJob = row.staffJobId ? staffJobs.get(row.staffJobId) ?? null : null;
    if (include?.dependencies) {
      copy.dependencies = Array.from(workItemDependencies.values())
        .filter((d) => d.workItemId === row.id)
        .map((d) => ({
          ...d,
          dependsOnWorkItem: workItems.get(d.dependsOnWorkItemId) ?? null,
        }));
    }
    if (include?.timeEntries) {
      copy.timeEntries = Array.from(workItemTimeEntries.values()).filter(
        (te) => te.workItemId === row.id,
      );
    }
    if (include?.comments) {
      copy.comments = Array.from(workItemComments.values()).filter(
        (c) => c.workItemId === row.id,
      );
    }
    return copy;
  };

  const hydrateAttendance = (row: any, include?: any) => {
    if (!row) return null;
    const copy: any = { ...row };
    if (include?.staff) copy.staff = staffProfiles.get(row.staffId) ?? null;
    if (include?.shift) copy.shift = row.shiftId ? staffShifts.get(row.shiftId) ?? null : null;
    if (include?.location) copy.location = row.locationId ? locations.get(row.locationId) ?? null : null;
    if (include?.workCenter) copy.workCenter = row.workCenterId ? workCenters.get(row.workCenterId) ?? null : null;
    return copy;
  };

  const rawClient: any = {
    organization: {
      findUnique: async ({ where }: any) => {
        if (where.id) return organizations.get(where.id) ?? null;
        return Array.from(organizations.values()).find((o) => o.slug === where.slug) ?? null;
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id) return users.get(where.id) ?? null;
        return Array.from(users.values()).find((u) => u.email === where.email) ?? null;
      },
    },
    member: {
      findUnique: async ({ where }: any) =>
        Array.from(members.values()).find((m) => matchRow(m, where)) ?? null,
      findFirst: async ({ where }: any) =>
        Array.from(members.values()).find((m) => matchRow(m, where)) ?? null,
      findMany: async ({ where, include }: any) =>
        Array.from(members.values())
          .filter((m) => matchRow(m, where))
          .map((m) => (include?.user ? { ...m, user: users.get(m.userId) ?? null } : m)),
    },
    session: {
      findUnique: async ({ where, include }: any) => {
        const s = sessions.get(where.token) ?? null;
        if (!s) return null;
        return include?.user ? { ...s, user: users.get(s.userId) ?? null } : s;
      },
    },
    personalAccessToken: {
      findUnique: async ({ where, include, select }: any) => {
        const found = where.id
          ? pats.get(where.id) ?? null
          : Array.from(pats.values()).find((p) => p.tokenHash === where.tokenHash) ?? null;
        if (!found) return null;
        return include?.user || select?.user
          ? { ...found, user: users.get(found.userId) ?? null }
          : found;
      },
      update: async ({ where, data }: any) => {
        const upd = applyData(pats.get(where.id), data);
        pats.set(where.id, upd);
        return upd;
      },
    },
    location: {
      findFirst: async ({ where }: any) =>
        Array.from(locations.values()).find((l) => matchRow(l, where)) ?? null,
      findMany: async ({ where }: any) =>
        Array.from(locations.values()).filter((l) => matchRow(l, where)),
      update: async ({ where, data }: any) => {
        const upd = applyData(locations.get(where.id), data);
        locations.set(where.id, upd);
        return upd;
      },
    },
    department: {
      findFirst: async ({ where }: any) =>
        Array.from(departments.values()).find((d) => matchRow(d, where)) ?? null,
    },
    team: {
      findFirst: async ({ where }: any) =>
        Array.from(teams.values()).find((t) => matchRow(t, where)) ?? null,
    },
    workCenter: {
      findFirst: async ({ where }: any) =>
        Array.from(workCenters.values()).find((w) => matchRow(w, where)) ?? null,
    },
    staffProfile: {
      findFirst: async ({ where }: any) =>
        Array.from(staffProfiles.values()).find((s) => matchRow(s, where)) ?? null,
      findMany: async ({ where }: any) =>
        Array.from(staffProfiles.values()).filter((s) => matchRow(s, where)),
    },
    registeredDevice: {
      findFirst: async ({ where }: any) =>
        Array.from(registeredDevices.values()).find((d) => matchRow(d, where)) ?? null,
    },
    deviceCheckInSession: {
      findFirst: async ({ where, include }: any) => {
        const found =
          Array.from(deviceCheckInSessions.values()).find((s) => matchRow(s, where)) ?? null;
        if (!found) return null;
        return include?.device
          ? { ...found, device: registeredDevices.get(found.deviceId) ?? null }
          : found;
      },
    },
    shiftAttendancePolicy: {
      findUnique: async ({ where }: any) =>
        Array.from(shiftAttendancePolicies.values()).find((p) => matchRow(p, where)) ?? null,
      upsert: async ({ where, create, update }: any) => {
        const existing = Array.from(shiftAttendancePolicies.values()).find((p) =>
          matchRow(p, where),
        );
        if (existing) {
          const upd = applyData(existing, update);
          shiftAttendancePolicies.set(existing.id, upd);
          return upd;
        }
        const rec = {
          id: nextId("pol"),
          ...create,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        shiftAttendancePolicies.set(rec.id, rec);
        return rec;
      },
    },
    staffShift: {
      findFirst: async ({ where, include }: any) =>
        hydrateShift(
          Array.from(staffShifts.values()).find((s) => matchRow(s, where)) ?? null,
          include,
        ),
      findMany: async ({ where, include }: any) =>
        Array.from(staffShifts.values())
          .filter((s) => matchRow(s, where))
          .map((s) => hydrateShift(s, include)),
      update: async ({ where, data, include }: any) => {
        const upd = applyData(staffShifts.get(where.id), data);
        staffShifts.set(where.id, upd);
        return hydrateShift(upd, include);
      },
    },
    staffAttendanceLog: {
      findFirst: async ({ where, include }: any) =>
        hydrateAttendance(
          Array.from(staffAttendanceLogs.values()).find((l) => matchRow(l, where)) ?? null,
          include,
        ),
      findMany: async ({ where, include }: any) =>
        Array.from(staffAttendanceLogs.values())
          .filter((l) => matchRow(l, where))
          .map((l) => hydrateAttendance(l, include)),
      count: async ({ where }: any) =>
        Array.from(staffAttendanceLogs.values()).filter((l) => matchRow(l, where)).length,
      create: async ({ data, include }: any) => {
        const rec = {
          id: nextId("att"),
          breakStartedAt: null,
          totalBreakMinutes: 0,
          workedMinutes: 0,
          lateMinutes: 0,
          earlyLeaveMinutes: 0,
          overtimeMinutes: 0,
          approvedOvertimeMinutes: null,
          adherencePct: null,
          reviewedByUserId: null,
          reviewedAt: null,
          reviewNote: null,
          adjustmentReason: null,
          adjustedByUserId: null,
          clockOutAt: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        staffAttendanceLogs.set(rec.id, rec);
        return hydrateAttendance(rec, include);
      },
      update: async ({ where, data, include }: any) => {
        const upd = applyData(staffAttendanceLogs.get(where.id), data);
        staffAttendanceLogs.set(where.id, upd);
        return hydrateAttendance(upd, include);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, row] of staffAttendanceLogs.entries()) {
          if (matchRow(row, where)) {
            staffAttendanceLogs.set(id, applyData(row, data));
            count++;
          }
        }
        return { count };
      },
    },
    shiftHandover: {
      findFirst: async ({ where }: any) =>
        Array.from(shiftHandovers.values()).find((h) => matchRow(h, where)) ?? null,
      findMany: async ({ where, include }: any) =>
        Array.from(shiftHandovers.values())
          .filter((h) => matchRow(h, where))
          .map((h) => ({
            ...h,
            ...(include?.shift ? { shift: staffShifts.get(h.shiftId) ?? null } : {}),
            ...(include?.submittedByStaff
              ? { submittedByStaff: staffProfiles.get(h.submittedByStaffId) ?? null }
              : {}),
            ...(include?.acknowledgedByStaff
              ? {
                  acknowledgedByStaff: h.acknowledgedByStaffId
                    ? staffProfiles.get(h.acknowledgedByStaffId) ?? null
                    : null,
                }
              : {}),
            ...(include?.targetNextShift
              ? {
                  targetNextShift: h.targetNextShiftId
                    ? staffShifts.get(h.targetNextShiftId) ?? null
                    : null,
                }
              : {}),
          })),
      count: async ({ where }: any) =>
        Array.from(shiftHandovers.values()).filter((h) => matchRow(h, where)).length,
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("hnd"),
          submittedAt: new Date(),
          acknowledgedByUserId: null,
          acknowledgedByStaffId: null,
          acknowledgedAt: null,
          acknowledgmentNote: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        shiftHandovers.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data, include }: any) => {
        const upd = applyData(shiftHandovers.get(where.id), data);
        shiftHandovers.set(where.id, upd);
        return {
          ...upd,
          ...(include?.shift ? { shift: staffShifts.get(upd.shiftId) ?? null } : {}),
          ...(include?.submittedByStaff
            ? { submittedByStaff: staffProfiles.get(upd.submittedByStaffId) ?? null }
            : {}),
        };
      },
    },
    shiftSwapRequest: {
      findFirst: async ({ where, include }: any) => {
        const row = Array.from(shiftSwapRequests.values()).find((r) => matchRow(r, where)) ?? null;
        if (!row) return null;
        return {
          ...row,
          ...(include?.shift ? { shift: staffShifts.get(row.shiftId) ?? null } : {}),
        };
      },
      findMany: async ({ where, include }: any) =>
        Array.from(shiftSwapRequests.values())
          .filter((r) => matchRow(r, where))
          .map((r) => ({
            ...r,
            ...(include?.shift ? { shift: staffShifts.get(r.shiftId) ?? null } : {}),
            ...(include?.requesterStaff
              ? { requesterStaff: staffProfiles.get(r.requesterStaffId) ?? null }
              : {}),
            ...(include?.targetStaff
              ? {
                  targetStaff: r.targetStaffId
                    ? staffProfiles.get(r.targetStaffId) ?? null
                    : null,
                }
              : {}),
          })),
      count: async ({ where }: any) =>
        Array.from(shiftSwapRequests.values()).filter((r) => matchRow(r, where)).length,
      update: async ({ where, data }: any) => {
        const upd = applyData(shiftSwapRequests.get(where.id), data);
        shiftSwapRequests.set(where.id, upd);
        return upd;
      },
    },
    timesheetPeriod: {
      findFirst: async ({ where, include }: any) => {
        const found =
          Array.from(timesheetPeriods.values()).find((p) => matchRow(p, where)) ?? null;
        if (!found) return null;
        return {
          ...found,
          ...(include?.location
            ? { location: found.locationId ? locations.get(found.locationId) ?? null : null }
            : {}),
          ...(include?.department
            ? {
                department: found.departmentId
                  ? departments.get(found.departmentId) ?? null
                  : null,
              }
            : {}),
          ...(include?.attendanceLogs
            ? {
                attendanceLogs: Array.from(staffAttendanceLogs.values())
                  .filter((l) => l.timesheetPeriodId === found.id)
                  .map((l) => hydrateAttendance(l, include.attendanceLogs.include)),
              }
            : {}),
        };
      },
      findMany: async ({ where, include }: any) =>
        Array.from(timesheetPeriods.values())
          .filter((p) => matchRow(p, where))
          .map((p) => ({
            ...p,
            ...(include?.location
              ? { location: p.locationId ? locations.get(p.locationId) ?? null : null }
              : {}),
            ...(include?.department
              ? { department: p.departmentId ? departments.get(p.departmentId) ?? null : null }
              : {}),
          })),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("tsp"),
          submittedByUserId: null,
          submittedAt: null,
          approvedByUserId: null,
          approvedAt: null,
          approvalNote: null,
          lockedByUserId: null,
          lockedAt: null,
          unlockedByUserId: null,
          unlockedAt: null,
          unlockReason: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        timesheetPeriods.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const upd = applyData(timesheetPeriods.get(where.id), data);
        timesheetPeriods.set(where.id, upd);
        return upd;
      },
    },
    staffJob: {
      findFirst: async ({ where }: any) =>
        Array.from(staffJobs.values()).find((j) => matchRow(j, where)) ?? null,
      update: async ({ where, data }: any) => {
        const upd = applyData(staffJobs.get(where.id), data);
        staffJobs.set(where.id, upd);
        return upd;
      },
    },
    workItem: {
      findFirst: async ({ where, include }: any) =>
        hydrateWorkItem(
          Array.from(workItems.values()).find((w) => matchRow(w, where)) ?? null,
          include,
        ),
      findMany: async ({ where, include }: any) =>
        Array.from(workItems.values())
          .filter((w) => matchRow(w, where))
          .map((w) => hydrateWorkItem(w, include)),
      count: async ({ where }: any) =>
        Array.from(workItems.values()).filter((w) => matchRow(w, where)).length,
      update: async ({ where, data, include }: any) => {
        const upd = applyData(workItems.get(where.id), data);
        workItems.set(where.id, upd);
        return hydrateWorkItem(upd, include);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, row] of workItems.entries()) {
          if (matchRow(row, where)) {
            workItems.set(id, applyData(row, data));
            count++;
          }
        }
        return { count };
      },
    },
    workItemTimeEntry: {
      findFirst: async ({ where, include }: any) => {
        const found =
          Array.from(workItemTimeEntries.values()).find((e) => matchRow(e, where)) ?? null;
        if (!found) return null;
        return {
          ...found,
          ...(include?.workItem ? { workItem: workItems.get(found.workItemId) ?? null } : {}),
          ...(include?.staff ? { staff: staffProfiles.get(found.staffId) ?? null } : {}),
        };
      },
      findMany: async ({ where, include }: any) =>
        Array.from(workItemTimeEntries.values())
          .filter((e) => matchRow(e, where))
          .map((e) => ({
            ...e,
            ...(include?.workItem ? { workItem: workItems.get(e.workItemId) ?? null } : {}),
          })),
      create: async ({ data, include }: any) => {
        const rec = {
          id: nextId("wite"),
          endedAt: null,
          durationMinutes: null,
          productionTimeLogId: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        workItemTimeEntries.set(rec.id, rec);
        return {
          ...rec,
          ...(include?.staff ? { staff: staffProfiles.get(rec.staffId) ?? null } : {}),
        };
      },
      update: async ({ where, data }: any) => {
        const upd = applyData(workItemTimeEntries.get(where.id), data);
        workItemTimeEntries.set(where.id, upd);
        return upd;
      },
    },
    workItemComment: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("wic"), ...data, createdAt: new Date() };
        workItemComments.set(rec.id, rec);
        return rec;
      },
    },
    performanceScoringConfig: {
      findUnique: async () => null,
      findFirst: async () => null,
    },
    mcpSecurityPolicy: {
      findUnique: async ({ where }: any) =>
        Array.from(mcpSecurityPolicies.values()).find((p) => matchRow(p, where)) ?? null,
      create: async ({ data }: any) => {
        const rec = { id: nextId("mcpol"), ...data, createdAt: new Date(), updatedAt: new Date() };
        mcpSecurityPolicies.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const upd = applyData(mcpSecurityPolicies.get(where.id), data);
        mcpSecurityPolicies.set(where.id, upd);
        return upd;
      },
    },
    mcpClientRule: {
      findMany: async () => [],
      findFirst: async () => null,
      findUnique: async () => null,
    },
    mcpActionRecord: {
      findMany: async ({ where }: any) =>
        Array.from(mcpActionRecords.values()).filter((r) => matchRow(r, where)),
      findFirst: async ({ where }: any) =>
        Array.from(mcpActionRecords.values()).find((r) => matchRow(r, where)) ?? null,
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("mcpa"),
          targetEntityIds: [],
          beforeSnapshot: null,
          afterSnapshot: null,
          rollbackStrategy: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mcpActionRecords.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const upd = applyData(mcpActionRecords.get(where.id), data);
        mcpActionRecords.set(where.id, upd);
        return upd;
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("aud"), ...data, createdAt: new Date() };
        auditLogs.push(rec);
        return rec;
      },
    },
  };

  rawClient.$transaction = async (fn: any) => fn(rawClient);

  const scopedClient = withOrganizationIsolation({
    ...rawClient,
    $extends(ext: any) {
      const handler = ext?.query?.$allModels?.$allOperations;
      return new Proxy(rawClient, {
        get(target, prop: string) {
          const del = target[prop];
          if (!del || typeof prop !== "string" || prop.startsWith("$")) return del;
          const model = prop.charAt(0).toUpperCase() + prop.slice(1);
          return new Proxy(del, {
            get(dTarget, opProp: string) {
              const fn = dTarget[opProp];
              if (typeof fn !== "function" || !handler) return fn;
              return (args: unknown) =>
                handler({
                  model,
                  operation: opProp,
                  args,
                  query: (nextArgs: unknown) => fn(nextArgs),
                });
            },
          });
        },
      });
    },
  } as unknown as PrismaClient);

  return {
    raw: rawClient,
    scoped: scopedClient,
    locations,
    deviceCheckInSessions,
    shiftAttendancePolicies,
    staffShifts,
    staffAttendanceLogs,
    shiftHandovers,
    shiftSwapRequests,
    timesheetPeriods,
    staffJobs,
    workItems,
    workItemTimeEntries,
    workItemComments,
    auditLogs,
    shift1Start,
    shift1End,
  };
}

describe("Enterprise Shift Check-In, Work Items Execution & Manager Approvals E2E", () => {
  const store = createEnterpriseShiftStore();
  let app: NestFastifyApplication;
  let baseUrl = "";
  let temporalActivitiesService: TemporalActivitiesService;
  const sentEmails: Array<{ to: string; subject: string; text?: string }> = [];
  const temporalEscalationStarts: Array<Record<string, unknown>> = [];
  const temporalApprovalResolutions: Array<Record<string, unknown>> = [];

  const adminHeaders = { authorization: "Bearer tok_admin", "x-organization-id": "org_1" };
  const managerHeaders = { authorization: "Bearer tok_manager", "x-organization-id": "org_1" };
  const memberHeaders = { authorization: "Bearer tok_member", "x-organization-id": "org_1" };
  const org2Headers = { authorization: "Bearer tok_org2", "x-organization-id": "org_2" };
  const patMcpHeaders = {
    authorization: "Bearer scace_pat_ops_secret",
    "x-organization-id": "org_1",
  };

  async function reqJson(
    method: string,
    path: string,
    opts?: { headers?: Record<string, string>; body?: unknown },
  ) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(opts?.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(opts?.headers ?? {}),
      },
      body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, json };
  }

  before(async () => {
    const temporalStub = {
      startApprovalEscalationWorkflow: async (input: Record<string, unknown>) => {
        temporalEscalationStarts.push(input);
        return { workflowId: `wf_esc_${input.entityId}` };
      },
      signalApprovalResolved: async (
        organizationId: string,
        entityType: string,
        entityId: string,
      ) => {
        temporalApprovalResolutions.push({ organizationId, entityType, entityId });
      },
      signalWorkItemCompleted: async () => undefined,
      scheduleWorkItemSlaWorkflow: async () => undefined,
    };

    const kv = new Map<string, string>();
    const redisMock = {
      getClient: () => ({
        get: async (k: string) => kv.get(k) ?? null,
        set: async (k: string, v: string) => {
          kv.set(k, v);
          return "OK";
        },
        del: async (k: string) => (kv.delete(k) ? 1 : 0),
      }),
      isAvailable: () => true,
      getJson: async <T>(k: string): Promise<T | null> => {
        const v = kv.get(k);
        return v ? (JSON.parse(v) as T) : null;
      },
      setJson: async (k: string, v: unknown) => {
        kv.set(k, JSON.stringify(v));
      },
    };

    @Module({
      imports: [
        AuthModule.forRoot({
          auth,
          isGlobal: true,
          disableGlobalAuthGuard: true,
          disableTrustedOriginsCors: true,
        }),
      ],
      controllers: [
        LocationsController,
        WorkShiftsController,
        WorkItemsController,
        ManagerApprovalsController,
        McpController,
        McpProtocolController,
      ],
      providers: [
        { provide: PrismaService, useValue: store },
        { provide: RedisService, useValue: redisMock },
        {
          provide: EmailService,
          useValue: {
            isEnabled: () => true,
            sendEmail: async (msg: { to: string; subject: string; text?: string }) => {
              sentEmails.push(msg);
              return { ok: true };
            },
          },
        },
        {
          provide: AnalyticsService,
          useValue: {
            capture: () => undefined,
            identify: () => undefined,
            captureDomainEvent: () => undefined,
          },
        },
        {
          provide: SentryService,
          useValue: { captureException: () => null, captureMessage: () => null },
        },
        { provide: TemporalService, useValue: temporalStub },
        {
          provide: BillingEnforcementService,
          useValue: {
            evaluateOrganizationEntitlement: async () => ({
              status: "ACTIVE",
              planCode: "ENTERPRISE",
              planId: "plan_ent",
              isLockedOut: false,
              inGracePeriod: false,
              isExempt: true,
              trialEndsAt: null,
              gracePeriodEndsAt: null,
              currentPeriodEnd: null,
              features: {},
            }),
            assertNotLocked: () => undefined,
            assertFeatureEnabled: () => undefined,
          },
        },
        { provide: CommunicationOutboxService, useValue: {} },
        { provide: ExpiryService, useValue: {} },
        { provide: ReportsService, useValue: {} },
        { provide: OrganizationsService, useValue: {} },
        { provide: CrmBridgeService, useValue: {} },
        { provide: AttachmentsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: InventoryService, useValue: {} },
        { provide: ProductionEngineeringService, useValue: {} },
        { provide: ProductionService, useValue: {} },
        { provide: ProductionExecutionService, useValue: {} },
        { provide: StaffJobsService, useValue: {} },
        { provide: FulfillmentNotificationsService, useValue: {} },
        PatService,
        OAuthClientsService,
        OAuthProviderService,
        LocationsService,
        AvailabilityService,
        ShiftSchedulingService,
        WorkItemsService,
        ManagerApprovalsService,
        OrderPlanningService,
        McpPolicyService,
        McpToolsService,
        McpService,
        TemporalActivitiesService,
        { provide: APP_GUARD, useClass: UnifiedAuthGuard },
        { provide: APP_FILTER, useClass: EnterpriseExceptionFilter },
      ],
    })
    class EnterpriseShiftSpecModule {}

    app = await NestFactory.create<NestFastifyApplication>(
      EnterpriseShiftSpecModule,
      new FastifyAdapter(),
      { logger: false },
    );
    await app.init();
    await app.listen(0, "127.0.0.1");
    const addr = app.getHttpServer().address();
    baseUrl =
      typeof addr === "string" ? addr : `http://127.0.0.1:${addr?.port ?? 3000}`;

    temporalActivitiesService = app.get(TemporalActivitiesService);
  });

  after(async () => {
    await app.close();
  });

  let createdAttendanceId = "";
  let runningTimerId = "";
  let createdHandoverId = "";
  let createdTimesheetPeriodId = "";

  it("1. Enforces policy RBAC and configures enterprise geofence, device, work-item, and approval policy", async () => {
    // Member cannot mutate org policy
    const memberAttempt = await reqJson("PUT", "/api/v1/work-shifts/policy", {
      headers: memberHeaders,
      body: { geofenceEnforcementMode: GeofenceEnforcementMode.OFF },
    });
    assert.equal(memberAttempt.status, 403);

    // Admin updates Location coordinates & geofence radius
    const locPatch = await reqJson("PATCH", "/api/v1/locations/loc_main", {
      headers: adminHeaders,
      body: {
        latitude: -1.2921,
        longitude: 36.8219,
        geofenceRadiusMeters: 150,
      },
    });
    assert.equal(locPatch.status, 200);
    assert.equal(locPatch.json.geofenceRadiusMeters, 150);

    // Admin enables strict enterprise shift policy
    const policyPut = await reqJson("PUT", "/api/v1/work-shifts/policy", {
      headers: adminHeaders,
      body: {
        earlyCheckInWindowMinutes: 15,
        lateCheckInCutoffMinutes: 60,
        requireScheduledShiftForClockIn: true,
        requireLocationMatch: true,
        geofenceEnforcementMode: GeofenceEnforcementMode.STRICT,
        requireRegisteredDeviceCheckIn: true,
        requireActiveClockInForWorkItems: true,
        requireChecklistCompletionForReview: true,
        requireManagerApprovalForWorkItems: true,
        unclosedTimerBehavior: UnclosedTimerBehavior.BLOCK,
        requireHandoverOnIncompleteShift: true,
        lateApprovalThresholdMinutes: 10,
        overtimeApprovalThresholdMinutes: 15,
        requireManagerApprovalForExceptions: true,
        approvalEscalationMinutes: 60,
      },
    });
    assert.equal(policyPut.status, 200);
    assert.equal(policyPut.json.geofenceEnforcementMode, "STRICT");
    assert.equal(policyPut.json.requireRegisteredDeviceCheckIn, true);
    assert.equal(policyPut.json.requireActiveClockInForWorkItems, true);
    assert.equal(policyPut.json.requireManagerApprovalForWorkItems, true);
  });

  it("2. Reports shift readiness and blocks clock-in on early window, missing device session, and outside geofence", async () => {
    const tooEarlyAt = new Date(store.shift1Start.getTime() - 45 * 60_000).toISOString();
    const wsEarly = await reqJson(
      "GET",
      `/api/v1/work-shifts/my-workspace?at=${encodeURIComponent(tooEarlyAt)}`,
      { headers: memberHeaders },
    );
    assert.equal(wsEarly.status, 200);
    assert.equal(wsEarly.json.checkInReadiness.canClockIn, false);
    assert.equal(wsEarly.json.checkInReadiness.deviceCheckInRequired, true);
    assert.equal(wsEarly.json.checkInReadiness.geofenceRequired, true);

    // Fails before early check-in window opens
    const earlyPunch = await reqJson("POST", "/api/v1/work-shifts/attendance/clock-in", {
      headers: memberHeaders,
      body: {
        shiftId: "shift_morning",
        clockInAt: tooEarlyAt,
        latitude: -1.2921,
        longitude: 36.8219,
      },
    });
    assert.equal(earlyPunch.status, 400);
    assert.equal(earlyPunch.json.code, "CHECK_IN_WINDOW_NOT_OPEN");

    // Fails without active registered device check-in session
    const noDevicePunch = await reqJson("POST", "/api/v1/work-shifts/attendance/clock-in", {
      headers: memberHeaders,
      body: {
        shiftId: "shift_morning",
        clockInAt: store.shift1Start.toISOString(),
        latitude: -1.2921,
        longitude: 36.8219,
      },
    });
    assert.equal(noDevicePunch.status, 400);
    assert.equal(noDevicePunch.json.code, "DEVICE_CHECK_IN_REQUIRED");

    // Seed active device check-in session for Alex
    store.deviceCheckInSessions.set("dcs_alex", {
      id: "dcs_alex",
      organizationId: "org_1",
      staffId: "staff_alex",
      deviceId: "dev_pos_1",
      status: DeviceCheckInStatus.ACTIVE,
      checkedInAt: new Date(store.shift1Start.getTime() - 2 * 60_000),
      expiresAt: new Date(Date.now() + 8 * 3_600_000),
      createdAt: new Date(),
    });

    // Fails outside geofence (>150m away)
    const farPunch = await reqJson("POST", "/api/v1/work-shifts/attendance/clock-in", {
      headers: memberHeaders,
      body: {
        shiftId: "shift_morning",
        clockInAt: store.shift1Start.toISOString(),
        latitude: -1.305, // >1.4km away
        longitude: 36.8219,
      },
    });
    assert.equal(farPunch.status, 403);
    assert.equal(farPunch.json.code, "OUTSIDE_GEOFENCE");
  });

  it("3. Enforces active clock-in gate on work items, auto-links shift, and validates checklist review gate", async () => {
    // Member cannot start work item or timer before clocking in
    const blockedStart = await reqJson("PATCH", "/api/v1/work-items/wi_1/status", {
      headers: memberHeaders,
      body: { status: WorkItemStatus.IN_PROGRESS },
    });
    assert.equal(blockedStart.status, 403);
    assert.equal(blockedStart.json.code, "ACTIVE_CLOCK_IN_REQUIRED");

    const blockedTimer = await reqJson("POST", "/api/v1/work-items/wi_1/time-entries/start", {
      headers: memberHeaders,
      body: {},
    });
    assert.equal(blockedTimer.status, 403);
    assert.equal(blockedTimer.json.code, "ACTIVE_CLOCK_IN_REQUIRED");

    // Valid geofenced + device-verified clock-in succeeds
    const validPunch = await reqJson("POST", "/api/v1/work-shifts/attendance/clock-in", {
      headers: memberHeaders,
      body: {
        shiftId: "shift_morning",
        clockInAt: store.shift1Start.toISOString(),
        latitude: -1.29215,
        longitude: 36.82195,
      },
    });
    assert.equal(validPunch.status, 201);
    createdAttendanceId = validPunch.json.id;
    assert.equal(validPunch.json.geofenceStatus, "INSIDE");
    assert.equal(validPunch.json.deviceCheckInSessionId, "dcs_alex");
    assert.equal(validPunch.json.registeredDeviceId, "dev_pos_1");

    // Starting work item & timer now succeeds and binds work item to shift_morning
    const timerStart = await reqJson("POST", "/api/v1/work-items/wi_1/time-entries/start", {
      headers: memberHeaders,
      body: { startedAt: new Date(store.shift1Start.getTime() + 60_000).toISOString() },
    });
    assert.equal(timerStart.status, 201);
    runningTimerId = timerStart.json.id;
    assert.equal(store.workItems.get("wi_1").staffShiftId, "shift_morning");
    assert.equal(store.workItems.get("wi_1").status, WorkItemStatus.IN_PROGRESS);

    // Member cannot bypass review directly to DONE
    const directDone = await reqJson("PATCH", "/api/v1/work-items/wi_1/status", {
      headers: memberHeaders,
      body: { status: WorkItemStatus.DONE },
    });
    assert.equal(directDone.status, 403);
    assert.equal(directDone.json.code, "MANAGER_APPROVAL_REQUIRED");

    // Submitting for review fails while checklist has undone items
    const incompleteSubmit = await reqJson("POST", "/api/v1/work-items/wi_1/submit-review", {
      headers: memberHeaders,
      body: {},
    });
    assert.equal(incompleteSubmit.status, 400);
    assert.equal(incompleteSubmit.json.code, "CHECKLIST_INCOMPLETE");

    // Complete checklist and submit for review -> IN_REVIEW + escalation triggered
    const patchChecklist = await reqJson("PATCH", "/api/v1/work-items/wi_1", {
      headers: memberHeaders,
      body: {
        checklist: [
          { id: "c1", label: "Purge hoppers", done: true },
          { id: "c2", label: "Verify 18g dose / 36g yield", done: true },
        ],
      },
    });
    assert.equal(patchChecklist.status, 200);

    const submitOk = await reqJson("POST", "/api/v1/work-items/wi_1/submit-review", {
      headers: memberHeaders,
      body: { completionNotes: "Shots dialed at 9 bar." },
    });
    assert.equal(submitOk.status, 201);
    assert.equal(submitOk.json.status, WorkItemStatus.IN_REVIEW);
    assert.ok(
      temporalEscalationStarts.some(
        (e) => e.entityType === "WORK_ITEM_REVIEW" && e.entityId === "wi_1",
      ),
    );
  });

  it("4. Blocks clock-out on open timer when BLOCK, then auto-stops under AUTO_STOP_AND_LOG and enforces handover on carryover items", async () => {
    const overtimeClockOutAt = new Date(
      store.shift1Start.getTime() + 285 * 60_000,
    ).toISOString(); // 285m worked vs 240m planned = 45m overtime (> 15m threshold)

    // Blocked due to running timer wi_1
    const blockedClockOut = await reqJson(
      "POST",
      `/api/v1/work-shifts/attendance/${createdAttendanceId}/clock-out`,
      {
        headers: memberHeaders,
        body: { clockOutAt: overtimeClockOutAt, latitude: -1.2921, longitude: 36.8219 },
      },
    );
    assert.equal(blockedClockOut.status, 409);
    assert.equal(blockedClockOut.json.code, "UNCLOSED_WORK_ITEM_TIMERS");

    // Switch timer policy to AUTO_STOP_AND_LOG
    const switchPolicy = await reqJson("PUT", "/api/v1/work-shifts/policy", {
      headers: adminHeaders,
      body: { unclosedTimerBehavior: UnclosedTimerBehavior.AUTO_STOP_AND_LOG },
    });
    assert.equal(switchPolicy.status, 200);

    // Now fails because wi_carryover is still TODO on shift_morning and handover payload is missing
    const handoverRequired = await reqJson(
      "POST",
      `/api/v1/work-shifts/attendance/${createdAttendanceId}/clock-out`,
      {
        headers: memberHeaders,
        body: { clockOutAt: overtimeClockOutAt, latitude: -1.2921, longitude: 36.8219 },
      },
    );
    assert.equal(handoverRequired.status, 400);
    assert.equal(handoverRequired.json.code, "SHIFT_HANDOVER_REQUIRED");
    assert.ok(handoverRequired.json.message.includes("remain incomplete"));

    // Provide handover + reassign carryover to shift_afternoon -> succeeds, auto-stops timer, creates handover & flags overtime PENDING_APPROVAL
    const clockOutOk = await reqJson(
      "POST",
      `/api/v1/work-shifts/attendance/${createdAttendanceId}/clock-out`,
      {
        headers: memberHeaders,
        body: {
          clockOutAt: overtimeClockOutAt,
          latitude: -1.2921,
          longitude: 36.8219,
          handoverNotes: "Steamer wand soaked; afternoon crew to flush before peak.",
          handoverChecklist: [{ id: "hc1", label: "Bar wiped down", done: true }],
          carryOverWorkItemIds: ["wi_carryover"],
          targetNextShiftId: "shift_afternoon",
          reassignCarryOverToNextShift: true,
        },
      },
    );
    assert.equal(clockOutOk.status, 201);
    assert.equal(clockOutOk.json.status, AttendanceLogStatus.CLOCKED_OUT);
    assert.equal(clockOutOk.json.overtimeMinutes, 45);
    assert.equal(clockOutOk.json.approvalStatus, AttendanceApprovalStatus.PENDING_APPROVAL);
    assert.equal(clockOutOk.json.autoStoppedTimersCount, 1);
    assert.ok(clockOutOk.json.handover?.id);
    createdHandoverId = clockOutOk.json.handover.id;

    // Timer stopped & carryover item reassigned to next shift
    assert.equal(store.workItemTimeEntries.get(runningTimerId).isRunning, false);
    assert.equal(store.workItems.get("wi_carryover").staffShiftId, "shift_afternoon");
    assert.equal(store.workItems.get("wi_carryover").assignedStaffId, "staff_jordan");
  });

  it("5. Unified Manager Approvals Inbox: rejects work item with rework tracking, then batch-decides approvals", async () => {
    // Inbox shows overtime attendance, IN_REVIEW work item, submitted handover, and pending shift swap
    const inboxRes = await reqJson("GET", "/api/v1/manager-approvals", {
      headers: managerHeaders,
    });
    assert.equal(inboxRes.status, 200);
    assert.equal(inboxRes.json.summary.byType.ATTENDANCE_APPROVAL, 1);
    assert.equal(inboxRes.json.summary.byType.WORK_ITEM_REVIEW, 1);
    assert.equal(inboxRes.json.summary.byType.SHIFT_HANDOVER, 1);
    assert.equal(inboxRes.json.summary.byType.SHIFT_SWAP, 1);

    // Member is forbidden from manager batch decisions
    const memberBatch = await reqJson("POST", "/api/v1/manager-approvals/batch-decide", {
      headers: memberHeaders,
      body: {
        decisions: [
          {
            entityType: "WORK_ITEM_REVIEW",
            entityId: "wi_1",
            decision: "APPROVE",
          },
        ],
      },
    });
    assert.equal(memberBatch.status, 403);

    // Manager rejects wi_1 review -> reworkCount = 1, status = IN_PROGRESS, rework comment appended
    const rejectRes = await reqJson("POST", "/api/v1/work-items/wi_1/review", {
      headers: managerHeaders,
      body: {
        decision: "REJECT",
        note: "Please recalibrate decaf hopper too.",
        targetStatus: "IN_PROGRESS",
      },
    });
    assert.equal(rejectRes.status, 201);
    assert.equal(rejectRes.json.status, WorkItemStatus.IN_PROGRESS);
    assert.equal(rejectRes.json.reworkCount, 1);
    assert.equal(store.workItemComments.size, 1);

    // Staff resubmits for review (member clocks back in or manager sets requireActiveClockIn false briefly - or staff uses existing session)
    // Re-open morning shift punch not needed if policy toggle or staff already finished? Wait: requireActiveClockInForWorkItems requires CLOCKED_IN!
    // Admin relaxes requireScheduledShift & deviceCheckIn or waives? Better: allow active clock-in for rework or verify policy toggle cleanly via member clocking into shift_morning? shift_morning is COMPLETED.
    // Update wi_1 directly as manager OR update policy for second shift / unscheduled? Let's test manager unscheduled clock-in or relax policy toggle for rework test, wait: member can resubmit if we temporarily update shift or relax activeClockIn; even cleaner: let's test that member re-submitting after clock-out is gated, then admin grants shift_rework or toggles policy:
    const gatedResubmit = await reqJson("POST", "/api/v1/work-items/wi_1/submit-review", {
      headers: memberHeaders,
      body: { completionNotes: "Tried submitting off-shift" },
    });
    assert.equal(gatedResubmit.status, 403);
    assert.equal(gatedResubmit.json.code, "ACTIVE_CLOCK_IN_REQUIRED");

    // Relax active clock-in gate temporarily so member can resubmit for manager approval
    await reqJson("PUT", "/api/v1/work-shifts/policy", {
      headers: adminHeaders,
      body: { requireActiveClockInForWorkItems: false },
    });
    const resubmitOk = await reqJson("POST", "/api/v1/work-items/wi_1/submit-review", {
      headers: memberHeaders,
      body: { completionNotes: "Decaf hopper calibrated too." },
    });
    assert.equal(resubmitOk.status, 201);
    assert.equal(resubmitOk.json.status, WorkItemStatus.IN_REVIEW);

    // Manager batch-decides attendance overtime (partial overtime approval 30m), work item approval (syncs StaffJob COMPLETED), and handover acknowledgment
    const batchRes = await reqJson("POST", "/api/v1/manager-approvals/batch-decide", {
      headers: managerHeaders,
      body: {
        decisions: [
          {
            entityType: "ATTENDANCE_APPROVAL",
            entityId: createdAttendanceId,
            decision: "APPROVE",
            approvedOvertimeMinutes: 30,
            note: "Approved 30m closing cleanup overtime.",
          },
          {
            entityType: "WORK_ITEM_REVIEW",
            entityId: "wi_1",
            decision: "APPROVE",
            note: "Looks good",
          },
          {
            entityType: "SHIFT_HANDOVER",
            entityId: createdHandoverId,
            decision: "APPROVE",
            note: "Noted for afternoon crew.",
          },
        ],
      },
    });
    assert.equal(batchRes.status, 201);
    assert.equal(batchRes.json.succeeded, 3);
    assert.equal(batchRes.json.failed, 0);

    assert.equal(
      store.staffAttendanceLogs.get(createdAttendanceId).approvalStatus,
      AttendanceApprovalStatus.APPROVED,
    );
    assert.equal(
      store.staffAttendanceLogs.get(createdAttendanceId).approvedOvertimeMinutes,
      30,
    );
    assert.equal(store.workItems.get("wi_1").status, WorkItemStatus.DONE);
    assert.equal(store.staffJobs.get("job_1").status, StaffJobStatus.COMPLETED);
    assert.equal(
      store.shiftHandovers.get(createdHandoverId).status,
      ShiftHandoverStatus.ACKNOWLEDGED,
    );
    assert.ok(
      temporalApprovalResolutions.some(
        (r) => r.entityType === "ATTENDANCE_APPROVAL" && r.entityId === createdAttendanceId,
      ),
    );
  });

  it("6. Payroll TimesheetPeriod lifecycle blocks locked adjustments & Temporal sweep escalates overdue approvals", async () => {
    const todayStr = store.shift1Start.toISOString().slice(0, 10);
    const tomorrowStr = new Date(store.shift1Start.getTime() + 86_400_000)
      .toISOString()
      .slice(0, 10);

    const createPeriod = await reqJson("POST", "/api/v1/work-shifts/timesheet-periods", {
      headers: managerHeaders,
      body: {
        code: "PAY-2026-W49",
        name: "Week 49 Payroll",
        fromDate: todayStr,
        toDate: tomorrowStr,
        locationId: "loc_main",
      },
    });
    assert.equal(createPeriod.status, 201);
    createdTimesheetPeriodId = createPeriod.json.id;
    assert.equal(createPeriod.json.status, TimesheetPeriodStatus.OPEN);
    assert.equal(createPeriod.json.totalLogsCount, 1);

    const submitPeriod = await reqJson(
      "POST",
      `/api/v1/work-shifts/timesheet-periods/${createdTimesheetPeriodId}/submit`,
      { headers: managerHeaders },
    );
    assert.equal(submitPeriod.status, 201);
    assert.equal(submitPeriod.json.status, TimesheetPeriodStatus.SUBMITTED);

    const approvePeriod = await reqJson(
      "POST",
      `/api/v1/work-shifts/timesheet-periods/${createdTimesheetPeriodId}/approve`,
      { headers: managerHeaders, body: { note: "All punches verified." } },
    );
    assert.equal(approvePeriod.status, 201);
    assert.equal(approvePeriod.json.status, TimesheetPeriodStatus.APPROVED);

    const lockPeriod = await reqJson(
      "POST",
      `/api/v1/work-shifts/timesheet-periods/${createdTimesheetPeriodId}/lock`,
      { headers: adminHeaders },
    );
    assert.equal(lockPeriod.status, 201);
    assert.equal(lockPeriod.json.status, TimesheetPeriodStatus.LOCKED);

    // Attendance log inside a LOCKED timesheet period cannot be retroactively edited
    const blockedAdjust = await reqJson(
      "PATCH",
      `/api/v1/work-shifts/attendance/${createdAttendanceId}/adjust`,
      {
        headers: adminHeaders,
        body: {
          totalBreakMinutes: 30,
          adjustmentReason: "Should be blocked",
        },
      },
    );
    assert.equal(blockedAdjust.status, 409);
    assert.equal(blockedAdjust.json.code, "TIMESHEET_PERIOD_LOCKED");

    // Admin unlocks with explicit reason -> adjustments succeed again
    const unlockPeriod = await reqJson(
      "POST",
      `/api/v1/work-shifts/timesheet-periods/${createdTimesheetPeriodId}/unlock`,
      {
        headers: adminHeaders,
        body: { reason: "Correction requested by payroll audit" },
      },
    );
    assert.equal(unlockPeriod.status, 201);
    assert.equal(unlockPeriod.json.status, TimesheetPeriodStatus.APPROVED);

    const allowedAdjust = await reqJson(
      "PATCH",
      `/api/v1/work-shifts/attendance/${createdAttendanceId}/adjust`,
      {
        headers: adminHeaders,
        body: {
          totalBreakMinutes: 15,
          adjustmentReason: "Approved 15m break adjustment",
        },
      },
    );
    assert.equal(allowedAdjust.status, 200);
    assert.equal(allowedAdjust.json.totalBreakMinutes, 15);
    assert.equal(allowedAdjust.json.approvalStatus, AttendanceApprovalStatus.PENDING_APPROVAL);

    // Manager re-approves adjusted attendance record before payroll lock
    const reApproveRes = await reqJson(
      "POST",
      `/api/v1/work-shifts/attendance/${createdAttendanceId}/review`,
      {
        headers: managerHeaders,
        body: { approve: true, approvedOvertimeMinutes: 30, note: "Verified break correction" },
      },
    );
    assert.equal(reApproveRes.status, 201);
    assert.equal(reApproveRes.json.approvalStatus, AttendanceApprovalStatus.APPROVED);

    // Temporal overdue approval sweep detects aged swap_pending (>60m policy SLA) and notifies managers
    const sweep = await temporalActivitiesService.sweepOverdueApprovalsActivity({
      organizationId: "org_1",
      escalateAfterMinutes: 60,
    });
    assert.equal(sweep.overdueCount, 1);
    assert.equal(sweep.byType.SHIFT_SWAP, 1);
    assert.ok(
      sentEmails.some((e) => e.subject.includes("overdue manager approval")),
    );
  });

  it("7. Enforces MCP tool execution + snapshot undo for lock & enforces strict cross-organization tenant isolation", async () => {
    // Org 2 cannot read org 1 timesheet period, handover, or approval inbox items
    const crossPeriod = await reqJson(
      "GET",
      `/api/v1/work-shifts/timesheet-periods/${createdTimesheetPeriodId}`,
      { headers: org2Headers },
    );
    assert.equal(crossPeriod.status, 404);

    const crossInbox = await reqJson("GET", "/api/v1/manager-approvals", {
      headers: org2Headers,
    });
    assert.equal(crossInbox.status, 200);
    assert.equal(crossInbox.json.summary.total, 0);

    // MCP agent queries unified approvals & locks timesheet period, then manager publishes & undoes via snapshot rollback
    const mcpList = await reqJson("POST", "/mcp", {
      headers: patMcpHeaders,
      body: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "manager_list_approvals",
          arguments: { executionMode: "EXECUTE" },
        },
      },
    });
    assert.equal(mcpList.status, 200);
    const listText = mcpList.json?.result?.content?.[0]?.text;
    assert.ok(listText && listText.includes("swap_pending"));

    // timesheet_lock_period is high-risk, so calling tools/call stages a draft action
    const mcpLockStage = await reqJson("POST", "/mcp", {
      headers: patMcpHeaders,
      body: {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "timesheet_lock_period",
          arguments: {
            periodId: createdTimesheetPeriodId,
          },
        },
      },
    });
    assert.equal(mcpLockStage.status, 200);
    const lockStagePayload = JSON.parse(mcpLockStage.json.result.content[0].text);
    const stagedActionId = lockStagePayload.action?.id;
    assert.equal(lockStagePayload.outcome, "STAGED_DRAFT");
    assert.ok(stagedActionId);

    // Publish the staged action as org admin -> period transitions to LOCKED
    const publishRes = await reqJson(
      "POST",
      `/api/v1/mcp/actions/${stagedActionId}/publish`,
      {
        headers: adminHeaders,
        body: { note: "Approved payroll close via MCP" },
      },
    );
    assert.equal(publishRes.status, 201);
    assert.equal(
      store.timesheetPeriods.get(createdTimesheetPeriodId).status,
      TimesheetPeriodStatus.LOCKED,
    );

    // Undo the published action -> snapshot rollback restores APPROVED status
    const undoRes = await reqJson(
      "POST",
      `/api/v1/mcp/actions/${stagedActionId}/undo`,
      {
        headers: adminHeaders,
        body: { reason: "Undo test payroll lock" },
      },
    );
    assert.equal(undoRes.status, 201);
    assert.equal(
      store.timesheetPeriods.get(createdTimesheetPeriodId).status,
      TimesheetPeriodStatus.APPROVED,
    );
  });

  it("8. Supports manager branch GPS/radius edits, WARN geofence clock-in review routing, and enriched approvals evidence", async () => {
    // Manager can update branch GPS coordinates & geofence radius directly
    const mgrLocPatch = await reqJson("PATCH", "/api/v1/locations/loc_main", {
      headers: managerHeaders,
      body: {
        latitude: -1.2921,
        longitude: 36.8219,
        geofenceRadiusMeters: 180,
      },
    });
    assert.equal(mgrLocPatch.status, 200);
    assert.equal(mgrLocPatch.json.geofenceRadiusMeters, 180);

    // Switch geofence enforcement to WARN mode and disable scheduled shift & device gate for mobile GPS test
    const warnPolicy = await reqJson("PUT", "/api/v1/work-shifts/policy", {
      headers: adminHeaders,
      body: {
        geofenceEnforcementMode: GeofenceEnforcementMode.WARN,
        requireScheduledShiftForClockIn: false,
        requireRegisteredDeviceCheckIn: false,
        requireManagerApprovalForExceptions: true,
      },
    });
    assert.equal(warnPolicy.status, 200);
    assert.equal(warnPolicy.json.geofenceEnforcementMode, GeofenceEnforcementMode.WARN);

    // Workspace readiness exposes targetLocation + effectiveGeofenceRadiusMeters
    const ws = await reqJson("GET", "/api/v1/work-shifts/my-workspace", {
      headers: memberHeaders,
    });
    assert.equal(ws.status, 200);
    assert.equal(ws.json.checkInReadiness.geofenceEnforcementMode, "WARN");
    assert.equal(ws.json.checkInReadiness.geofenceConfigured, true);
    assert.equal(ws.json.checkInReadiness.effectiveGeofenceRadiusMeters, 180);
    assert.equal(ws.json.checkInReadiness.targetLocation?.id, "loc_main");

    // Out-of-geofence mobile GPS clock-in succeeds under WARN mode and enters manager review queue
    const warnPunch = await reqJson("POST", "/api/v1/work-shifts/attendance/clock-in", {
      headers: memberHeaders,
      body: {
        locationId: "loc_main",
        latitude: -1.3005, // ~935m south of loc_main
        longitude: 36.8219,
        verificationMethod: "GEO",
        notes: "Covering urgent delivery outside shop perimeter",
      },
    });
    assert.equal(warnPunch.status, 201);
    const geoAttId = warnPunch.json.id;
    assert.equal(warnPunch.json.geofenceStatus, "OUTSIDE_GEOFENCE");
    assert.equal(warnPunch.json.approvalStatus, AttendanceApprovalStatus.PENDING_APPROVAL);
    assert.ok(warnPunch.json.checkInDistanceMeters > 500);
    assert.equal(warnPunch.json.effectiveGeofenceRadiusMeters, 180);
    assert.ok(Array.isArray(warnPunch.json.exceptionReasons));
    assert.ok(warnPunch.json.exceptionReasons.includes("OUTSIDE_GEOFENCE"));

    // Manager approvals inbox exposes structured geofence evidence for verification
    const attInbox = await reqJson(
      "GET",
      "/api/v1/manager-approvals?entityType=ATTENDANCE_APPROVAL",
      { headers: managerHeaders },
    );
    assert.equal(attInbox.status, 200);
    const geoItem = attInbox.json.items.find((i: any) => i.entityId === geoAttId);
    assert.ok(geoItem, "Out-of-geofence clock-in should appear in manager approvals inbox");
    assert.equal(geoItem.details.locationCode, "LOC-MAIN");
    assert.equal(geoItem.details.locationName, "Downtown Flagship");
    assert.equal(geoItem.details.geofenceRadiusMeters, 180);
    assert.equal(geoItem.details.geofenceStatus, "OUTSIDE_GEOFENCE");
    assert.ok(geoItem.details.checkInDistanceMeters > 500);
    assert.ok(geoItem.details.exceptionReasons.includes("OUTSIDE_GEOFENCE"));

    // Attendance exceptions endpoint also lists geofenceExceptions & pendingApprovals
    const excRes = await reqJson("GET", "/api/v1/work-shifts/attendance/exceptions", {
      headers: managerHeaders,
    });
    assert.equal(excRes.status, 200);
    assert.ok(excRes.json.summaryCounts.geofenceExceptions >= 1);
    assert.ok(excRes.json.summaryCounts.pendingApprovals >= 1);
    assert.ok(
      excRes.json.geofenceExceptions.some((e: any) => e.attendanceId === geoAttId),
    );

    // Manager approves the out-of-geofence check-in with note
    const approveGeo = await reqJson(
      "POST",
      `/api/v1/work-shifts/attendance/${geoAttId}/review`,
      {
        headers: managerHeaders,
        body: {
          approve: true,
          note: "Verified remote unloading check-in",
        },
      },
    );
    assert.equal(approveGeo.status, 201);
    assert.equal(approveGeo.json.approvalStatus, AttendanceApprovalStatus.APPROVED);
    assert.equal(approveGeo.json.reviewNote, "Verified remote unloading check-in");
    assert.equal(approveGeo.json.location?.code, "LOC-MAIN");
  });
});

