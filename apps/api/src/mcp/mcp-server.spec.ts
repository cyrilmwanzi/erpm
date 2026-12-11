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
  AttendanceLogStatus,
  McpActionStatus,
  McpExecutionMode,
  McpPrincipalType,
  ProductionBatchStatus,
  ProductionOperationStatus,
  ShiftSwapRequestStatus,
  ShiftSwapRequestType,
  StaffJobStatus,
  StaffShiftStatus,
  StaffStatus,
  TimeOffStatus,
  withOrganizationIsolation,
  type PrismaClient,
} from "@scace/db";
import { auth } from "../auth/auth.config.js";
import {
  encryptAuthSecret,
  generateAsymmetricKeyPair,
  sha256Hex,
  signJwt,
} from "../auth/crypto.utils.js";
import { getEnv } from "../config/env.js";
import { OAuthClientsService } from "../auth/oauth-clients.service.js";
import { OAuthProviderService } from "../auth/oauth-provider.service.js";
import { PatService } from "../auth/pat.service.js";
import {
  ALL_ERP_SCOPES,
  getResolvedPermissionsForRole,
} from "../auth/permissions.js";
import { UnifiedAuthGuard } from "../auth/unified-auth.guard.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { FulfillmentNotificationsService } from "../fulfillments/fulfillment-notifications.service.js";
import { StaffJobsService } from "../fulfillments/staff-jobs.service.js";
import { InventoryService } from "../locations/inventory.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { EnterpriseExceptionFilter } from "../observability/enterprise-exception.filter.js";
import { SentryService } from "../observability/sentry.service.js";
import { OrderPlanningService } from "../order-planning/order-planning.service.js";
import { PricingEngineService } from "../pricing/pricing-engine.service.js";
import { ProductionEngineeringService } from "../production/engineering.service.js";
import { ProductionExecutionService } from "../production/production-execution.service.js";
import { ProductionService } from "../production/production.service.js";
import { RedisService } from "../redis/redis.service.js";
import { AvailabilityService } from "../staff/availability.service.js";
import { ShiftSchedulingService } from "../staff/shift-scheduling.service.js";
import { WorkShiftsController } from "../staff/work-shifts.controller.js";
import { AttachmentsService } from "../storage/attachments.service.js";
import { createServer } from "node:http";
import { gunzipSync } from "node:zlib";
import { resetEnvCacheForTesting } from "../config/env.js";
import { McpAnalyticsService } from "./mcp-analytics.service.js";
import { McpController } from "./mcp.controller.js";
import { McpPolicyService } from "./mcp-policy.service.js";
import { McpProtocolController } from "./mcp-protocol.controller.js";
import { McpService } from "./mcp.service.js";
import { McpToolsService } from "./mcp-tools.service.js";

function createInMemoryMcpStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const now = new Date();
  const yesterday = new Date(now.getTime() - 86_400_000);
  const pastShiftStart = new Date(yesterday.getTime());
  pastShiftStart.setUTCHours(8, 0, 0, 0);
  const pastShiftEnd = new Date(pastShiftStart.getTime() + 8 * 3_600_000);

  const day3 = new Date(now.getTime() + 3 * 86_400_000);
  day3.setUTCHours(8, 0, 0, 0);
  const day3End = new Date(day3.getTime() + 8 * 3_600_000);

  const day4 = new Date(now.getTime() + 4 * 86_400_000);
  day4.setUTCHours(8, 0, 0, 0);
  const day4End = new Date(day4.getTime() + 8 * 3_600_000);

  const day5 = new Date(now.getTime() + 5 * 86_400_000);
  day5.setUTCHours(0, 0, 0, 0);

  const organizations = new Map<string, any>([
    ["org_alpha", { id: "org_alpha", name: "Alpha Bakery", slug: "alpha-bakery" }],
    ["org_beta", { id: "org_beta", name: "Beta Roastery", slug: "beta-roastery" }],
  ]);

  const users = new Map<string, any>([
    [
      "user_alpha_owner",
      {
        id: "user_alpha_owner",
        email: "owner@alpha.test",
        name: "Alpha Owner",
        emailVerified: true,
        role: "admin",
      },
    ],
    [
      "user_beta_owner",
      {
        id: "user_beta_owner",
        email: "owner@beta.test",
        name: "Beta Owner",
        emailVerified: true,
        role: "admin",
      },
    ],
  ]);

  const members = new Map<string, any>([
    [
      "mem_alpha_owner",
      {
        id: "mem_alpha_owner",
        organizationId: "org_alpha",
        userId: "user_alpha_owner",
        role: "owner",
        permissions: getResolvedPermissionsForRole("owner"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "mem_beta_owner",
      {
        id: "mem_beta_owner",
        organizationId: "org_beta",
        userId: "user_beta_owner",
        role: "owner",
        permissions: getResolvedPermissionsForRole("owner"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
  ]);

  const sessions = new Map<string, any>([
    [
      "tok_alpha_owner",
      {
        id: "sess_alpha_owner",
        token: "tok_alpha_owner",
        userId: "user_alpha_owner",
        activeOrganizationId: "org_alpha",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
    [
      "tok_beta_owner",
      {
        id: "sess_beta_owner",
        token: "tok_beta_owner",
        userId: "user_beta_owner",
        activeOrganizationId: "org_beta",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
  ]);

  const generatedSigningKey = generateAsymmetricKeyPair("ES256", "kid_mcp_spec");
  const authSigningKeys: any[] = [
    {
      id: "ask_1",
      kid: generatedSigningKey.kid,
      algorithm: generatedSigningKey.algorithm,
      publicJwk: generatedSigningKey.publicJwk,
      encryptedPrivateKeyPem: encryptAuthSecret(generatedSigningKey.privateKeyPem),
      isPrimary: true,
      isActive: true,
      expiresAt: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
  ];
  const oauthClients = new Map<string, any>([
    [
      "oac_planner",
      {
        id: "oac_planner",
        organizationId: "org_alpha",
        clientId: "cli_shift_agent",
        name: "Shift Planner Agent",
        clientType: "CONFIDENTIAL",
        status: "ACTIVE",
        serviceRole: "admin",
        ipAllowlist: [],
        locationId: null,
        allowedScopes: [...ALL_ERP_SCOPES],
        redirectUris: [],
        createdAt: new Date(),
      },
    ],
    [
      "oac_readonly",
      {
        id: "oac_readonly",
        organizationId: "org_alpha",
        clientId: "cli_readonly_agent",
        name: "Auditor Agent",
        clientType: "CONFIDENTIAL",
        status: "ACTIVE",
        serviceRole: "manager",
        ipAllowlist: [],
        locationId: null,
        allowedScopes: [
          "mcp:read",
          "mcp:execute",
          "mcp:stageDraft",
          "staff:read",
          "timeOff:read",
          "workShift:read",
          "workShift:create",
          "workShift:update",
        ],
        redirectUris: [],
        createdAt: new Date(),
      },
    ],
  ]);
  const oauthClientKeys = new Map<string, any>();
  const oauthAuthCodes = new Map<string, any>();
  const oauthDeviceCodes = new Map<string, any>();
  const oauthRefreshTokens = new Map<string, any>();
  const pats = new Map<string, any>([
    [
      "pat_alpha_agent",
      {
        id: "pat_alpha_agent",
        organizationId: "org_alpha",
        userId: "user_alpha_owner",
        name: "Alpha Shift Agent PAT",
        tokenPrefix: "scace_pat_agent",
        tokenHash: sha256Hex("scace_pat_agent_secret_token"),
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

  const mcpSecurityPolicies = new Map<string, any>();
  const mcpClientRules = new Map<string, any>();
  const mcpActionRecords = new Map<string, any>();

  const locations = new Map<string, any>([
    [
      "loc_alpha_1",
      {
        id: "loc_alpha_1",
        organizationId: "org_alpha",
        code: "HQ-BAKERY",
        name: "HQ Bakery",
        isActive: true,
      },
    ],
  ]);

  const departments = new Map<string, any>([
    [
      "dept_ops",
      {
        id: "dept_ops",
        organizationId: "org_alpha",
        code: "OPS",
        name: "Operations",
      },
    ],
  ]);

  const teams = new Map<string, any>();
  const workCenters = new Map<string, any>([
    [
      "wc_oven",
      {
        id: "wc_oven",
        organizationId: "org_alpha",
        code: "OVEN-01",
        name: "Deck Oven Line",
        locationId: "loc_alpha_1",
        isActive: true,
      },
    ],
  ]);

  const staffProfiles = new Map<string, any>([
    [
      "staff_1",
      {
        id: "staff_1",
        organizationId: "org_alpha",
        userId: "user_alpha_owner",
        employeeCode: "EMP-001",
        displayName: "Alice Baker",
        email: "alice@alpha.test",
        phone: null,
        status: StaffStatus.ACTIVE,
        departmentId: "dept_ops",
        locationId: "loc_alpha_1",
        skills: ["baking", "decorating"],
        timezone: "UTC",
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "staff_2",
      {
        id: "staff_2",
        organizationId: "org_alpha",
        userId: null,
        employeeCode: "EMP-002",
        displayName: "Bob Decorator",
        email: "bob@alpha.test",
        phone: null,
        status: StaffStatus.ACTIVE,
        departmentId: "dept_ops",
        locationId: "loc_alpha_1",
        skills: ["baking", "decorating"],
        timezone: "UTC",
        createdAt: new Date("2026-01-02T00:00:00Z"),
        updatedAt: new Date("2026-01-02T00:00:00Z"),
      },
    ],
    [
      "staff_3_leave",
      {
        id: "staff_3_leave",
        organizationId: "org_alpha",
        userId: null,
        employeeCode: "EMP-003",
        displayName: "Cara OnLeave",
        email: "cara@alpha.test",
        phone: null,
        status: StaffStatus.ACTIVE,
        departmentId: "dept_ops",
        locationId: "loc_alpha_1",
        skills: ["baking"],
        timezone: "UTC",
        createdAt: new Date("2026-01-03T00:00:00Z"),
        updatedAt: new Date("2026-01-03T00:00:00Z"),
      },
    ],
  ]);

  const workSchedules = new Map<string, any>([
    [
      "sched_1",
      {
        id: "sched_1",
        organizationId: "org_alpha",
        staffId: "staff_1",
        name: "Standard Week",
        effectiveFrom: new Date("2026-01-01T00:00:00Z"),
        effectiveTo: null,
        timezone: "UTC",
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        dailyMinutes: 480,
        isActive: true,
      },
    ],
    [
      "sched_2",
      {
        id: "sched_2",
        organizationId: "org_alpha",
        staffId: "staff_2",
        name: "Standard Week",
        effectiveFrom: new Date("2026-01-01T00:00:00Z"),
        effectiveTo: null,
        timezone: "UTC",
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        dailyMinutes: 480,
        isActive: true,
      },
    ],
  ]);

  const holidays = new Map<string, any>([
    [
      "hol_1",
      {
        id: "hol_1",
        organizationId: "org_alpha",
        name: "Founders Day",
        date: day5,
        isHalfDay: false,
        halfDayHours: 0,
        isRecurringAnnual: false,
        locationId: null,
      },
    ],
  ]);

  const timeOffRequests = new Map<string, any>([
    [
      "leave_1",
      {
        id: "leave_1",
        organizationId: "org_alpha",
        staffId: "staff_3_leave",
        leaveType: "ANNUAL",
        status: TimeOffStatus.APPROVED,
        startDate: new Date(day3.toISOString().slice(0, 10) + "T00:00:00.000Z"),
        endDate: new Date(day3.toISOString().slice(0, 10) + "T00:00:00.000Z"),
        hours: 8,
      },
    ],
  ]);

  const shiftTemplates = new Map<string, any>([
    [
      "tpl_morning",
      {
        id: "tpl_morning",
        organizationId: "org_alpha",
        code: "AM-BAKE",
        name: "Morning Bake",
        description: "08:00 - 16:00 bake shift",
        startTime: "08:00",
        endTime: "16:00",
        breakMinutes: 30,
        crossesMidnight: false,
        colorHex: "#D97706",
        locationId: "loc_alpha_1",
        departmentId: "dept_ops",
        teamId: null,
        workCenterId: "wc_oven",
        requiredSkills: ["baking"],
        isActive: true,
      },
    ],
  ]);

  const staffShifts = new Map<string, any>([
    [
      "shift_day3_alice",
      {
        id: "shift_day3_alice",
        organizationId: "org_alpha",
        shiftNumber: "SHF-1001",
        shiftTemplateId: "tpl_morning",
        staffId: "staff_1",
        locationId: "loc_alpha_1",
        departmentId: "dept_ops",
        teamId: null,
        workCenterId: "wc_oven",
        title: "Morning Bake",
        shiftDate: new Date(day3.toISOString().slice(0, 10) + "T00:00:00.000Z"),
        startAt: day3,
        endAt: day3End,
        plannedBreakMinutes: 30,
        plannedWorkMinutes: 450,
        timezone: "UTC",
        status: StaffShiftStatus.PUBLISHED,
        requiredSkills: ["baking"],
        notes: "Initial shift for Alice",
        publishedAt: new Date("2026-11-25T08:00:00Z"),
        publishedByUserId: "user_alpha_owner",
        claimedAt: null,
        claimedByStaffId: null,
        cancelledAt: null,
        cancelReason: null,
        createdByUserId: "user_alpha_owner",
        updatedByUserId: "user_alpha_owner",
        createdAt: new Date("2026-11-25T08:00:00Z"),
        updatedAt: new Date("2026-11-25T08:00:00Z"),
      },
    ],
    [
      "shift_day4_alice",
      {
        id: "shift_day4_alice",
        organizationId: "org_alpha",
        shiftNumber: "SHF-1002",
        shiftTemplateId: "tpl_morning",
        staffId: "staff_1",
        locationId: "loc_alpha_1",
        departmentId: "dept_ops",
        teamId: null,
        workCenterId: "wc_oven",
        title: "Day 4 Morning Bake",
        shiftDate: new Date(day4.toISOString().slice(0, 10) + "T00:00:00.000Z"),
        startAt: day4,
        endAt: day4End,
        plannedBreakMinutes: 30,
        plannedWorkMinutes: 450,
        timezone: "UTC",
        status: StaffShiftStatus.PUBLISHED,
        requiredSkills: ["baking"],
        notes: "Swap candidate",
        publishedAt: new Date("2026-11-25T08:00:00Z"),
        publishedByUserId: "user_alpha_owner",
        claimedAt: null,
        claimedByStaffId: null,
        cancelledAt: null,
        cancelReason: null,
        createdByUserId: "user_alpha_owner",
        updatedByUserId: "user_alpha_owner",
        createdAt: new Date("2026-11-25T08:00:00Z"),
        updatedAt: new Date("2026-11-25T08:00:00Z"),
      },
    ],
    [
      "shift_past_missed",
      {
        id: "shift_past_missed",
        organizationId: "org_alpha",
        shiftNumber: "SHF-0900",
        shiftTemplateId: "tpl_morning",
        staffId: "staff_2",
        locationId: "loc_alpha_1",
        departmentId: "dept_ops",
        teamId: null,
        workCenterId: "wc_oven",
        title: "Yesterday Bake (Missed)",
        shiftDate: new Date(pastShiftStart.toISOString().slice(0, 10) + "T00:00:00.000Z"),
        startAt: pastShiftStart,
        endAt: pastShiftEnd,
        plannedBreakMinutes: 30,
        plannedWorkMinutes: 450,
        timezone: "UTC",
        status: StaffShiftStatus.PUBLISHED,
        requiredSkills: ["baking"],
        notes: null,
        publishedAt: yesterday,
        publishedByUserId: "user_alpha_owner",
        claimedAt: null,
        claimedByStaffId: null,
        cancelledAt: null,
        cancelReason: null,
        createdByUserId: "user_alpha_owner",
        updatedByUserId: "user_alpha_owner",
        createdAt: yesterday,
        updatedAt: yesterday,
      },
    ],
  ]);

  const shiftSwapRequests = new Map<string, any>([
    [
      "swap_1",
      {
        id: "swap_1",
        organizationId: "org_alpha",
        shiftId: "shift_day4_alice",
        requesterStaffId: "staff_1",
        targetStaffId: "staff_2",
        targetShiftId: null,
        requestType: ShiftSwapRequestType.DIRECT_SWAP,
        status: ShiftSwapRequestStatus.PENDING_APPROVAL,
        reason: "Dentist appointment",
        peerRespondedAt: new Date("2026-11-26T09:00:00Z"),
        reviewedByUserId: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: new Date("2026-11-26T08:00:00Z"),
        updatedAt: new Date("2026-11-26T09:00:00Z"),
      },
    ],
  ]);

  const staffAttendanceLogs = new Map<string, any>([
    [
      "att_late_unclosed",
      {
        id: "att_late_unclosed",
        organizationId: "org_alpha",
        shiftId: null,
        staffId: "staff_1",
        locationId: "loc_alpha_1",
        workCenterId: "wc_oven",
        status: AttendanceLogStatus.CLOCKED_IN,
        clockInAt: new Date(now.getTime() - 14 * 3_600_000),
        clockOutAt: null,
        breakStartAt: null,
        totalBreakMinutes: 0,
        workedMinutes: 0,
        lateMinutes: 25,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 60,
        notes: null,
        createdAt: yesterday,
        updatedAt: yesterday,
      },
    ],
  ]);

  const productionBatches = new Map<string, any>([
    [
      "batch_1",
      {
        id: "batch_1",
        organizationId: "org_alpha",
        batchNumber: "PB-100",
        orderId: "ord_custom_1",
        status: ProductionBatchStatus.RELEASED,
      },
    ],
  ]);

  const productionOperations = new Map<string, any>([
    [
      "op_bake_1",
      {
        id: "op_bake_1",
        organizationId: "org_alpha",
        productionBatchId: "batch_1",
        workCenterId: "wc_oven",
        operationName: "Artisan Bake",
        requiredSkills: ["baking"],
        assignedStaffId: null,
        plannedSetupMinutes: 15,
        plannedRunMinutes: 90,
        status: ProductionOperationStatus.READY,
      },
    ],
  ]);

  const staffJobs = new Map<string, any>();
  const workItems = new Map<string, any>();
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
    if ("hasEvery" in cond) {
      return (
        Array.isArray(val) &&
        cond.hasEvery.every((item: any) => val.includes(item))
      );
    }
    return true;
  };

  const matchRow = (row: any, where: any): boolean => {
    if (!where) return true;
    if (Array.isArray(where.AND) && !where.AND.every((sub: any) => matchRow(row, sub))) {
      return false;
    }
    if (Array.isArray(where.OR) && !where.OR.some((sub: any) => matchRow(row, sub))) {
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
      if (k === "organizationId_oauthClientId" && v && typeof v === "object") {
        if (
          row.organizationId !== (v as any).organizationId ||
          row.oauthClientId !== (v as any).oauthClientId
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
      if (k === "productionBatch" && v && typeof v === "object") {
        const b = productionBatches.get(row.productionBatchId);
        if (!b || !matchRow(b, v)) return false;
        continue;
      }
      if (k === "attendanceLogs" && v && typeof v === "object") {
        const logs = Array.from(staffAttendanceLogs.values()).filter(
          (l) => l.shiftId === row.id,
        );
        if ("some" in v && !logs.some((l) => matchRow(l, (v as any).some))) return false;
        if ("none" in v && logs.some((l) => matchRow(l, (v as any).none))) return false;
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
    if (include?.staff) {
      copy.staff = row.staffId ? staffProfiles.get(row.staffId) ?? null : null;
    }
    if (include?.location) {
      copy.location = row.locationId ? locations.get(row.locationId) ?? null : null;
    }
    if (include?.department) {
      copy.department = row.departmentId
        ? departments.get(row.departmentId) ?? null
        : null;
    }
    if (include?.team) {
      copy.team = row.teamId ? teams.get(row.teamId) ?? null : null;
    }
    if (include?.workCenter) {
      copy.workCenter = row.workCenterId
        ? workCenters.get(row.workCenterId) ?? null
        : null;
    }
    if (include?.shiftTemplate) {
      copy.shiftTemplate = row.shiftTemplateId
        ? shiftTemplates.get(row.shiftTemplateId) ?? null
        : null;
    }
    if (include?.attendanceLogs) {
      copy.attendanceLogs = Array.from(staffAttendanceLogs.values()).filter(
        (l) => l.shiftId === row.id,
      );
    }
    return copy;
  };

  const hydrateSwap = (row: any, include?: any) => {
    if (!row) return null;
    const copy: any = { ...row };
    if (include?.shift) {
      const sh = staffShifts.get(row.shiftId);
      copy.shift = sh ? hydrateShift(sh, include.shift.include ?? include.shift) : null;
    }
    if (include?.targetShift) {
      const tsh = row.targetShiftId ? staffShifts.get(row.targetShiftId) : null;
      copy.targetShift = tsh
        ? hydrateShift(tsh, include.targetShift.include ?? include.targetShift)
        : null;
    }
    if (include?.requesterStaff) {
      copy.requesterStaff = staffProfiles.get(row.requesterStaffId) ?? null;
    }
    if (include?.targetStaff) {
      copy.targetStaff = row.targetStaffId
        ? staffProfiles.get(row.targetStaffId) ?? null
        : null;
    }
    return copy;
  };

  const hydrateClientRule = (row: any, include?: any) => {
    if (!row) return null;
    const copy: any = { ...row };
    if (include?.oauthClient) {
      copy.oauthClient = row.oauthClientId
        ? oauthClients.get(row.oauthClientId) ?? null
        : null;
    }
    if (include?.pat) {
      copy.pat = row.patId ? pats.get(row.patId) ?? null : null;
    }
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
    },
    session: {
      findUnique: async ({ where, include }: any) => {
        const s = sessions.get(where.token) ?? null;
        if (!s) return null;
        return include?.user ? { ...s, user: users.get(s.userId) ?? null } : s;
      },
    },
    authSigningKey: {
      findMany: async ({ where }: any) =>
        authSigningKeys.filter((k) => matchRow(k, where)),
      findFirst: async ({ where }: any) =>
        authSigningKeys.find((k) => matchRow(k, where)) ?? null,
      create: async ({ data }: any) => {
        const rec = { id: nextId("key"), ...data, createdAt: new Date() };
        authSigningKeys.push(rec);
        return rec;
      },
    },
    oAuthClient: {
      findUnique: async ({ where }: any) => {
        if (where.id) return oauthClients.get(where.id) ?? null;
        return (
          Array.from(oauthClients.values()).find(
            (c) => c.clientId === where.clientId,
          ) ?? null
        );
      },
      findFirst: async ({ where }: any) =>
        Array.from(oauthClients.values()).find((c) => matchRow(c, where)) ?? null,
    },
    oAuthClientKey: {
      findMany: async ({ where }: any) =>
        Array.from(oauthClientKeys.values()).filter((k) => matchRow(k, where)),
    },
    oAuthAuthorizationCode: {
      findUnique: async ({ where }: any) =>
        Array.from(oauthAuthCodes.values()).find((c) => matchRow(c, where)) ?? null,
    },
    oAuthDeviceCode: {
      findUnique: async ({ where }: any) =>
        Array.from(oauthDeviceCodes.values()).find((c) => matchRow(c, where)) ?? null,
    },
    oAuthRefreshToken: {
      findUnique: async ({ where }: any) =>
        Array.from(oauthRefreshTokens.values()).find((c) => matchRow(c, where)) ?? null,
    },
    personalAccessToken: {
      findUnique: async ({ where, include, select }: any) => {
        const found = where.id
          ? pats.get(where.id) ?? null
          : Array.from(pats.values()).find((p) => p.tokenHash === where.tokenHash) ??
            null;
        if (!found) return null;
        return include?.user || select?.user
          ? { ...found, user: users.get(found.userId) ?? null }
          : found;
      },
      findFirst: async ({ where }: any) =>
        Array.from(pats.values()).find((p) => matchRow(p, where)) ?? null,
      update: async ({ where, data }: any) => {
        const cur = pats.get(where.id);
        const upd = applyData(cur, data);
        pats.set(where.id, upd);
        return upd;
      },
    },
    mcpSecurityPolicy: {
      findUnique: async ({ where }: any) =>
        Array.from(mcpSecurityPolicies.values()).find((r) => matchRow(r, where)) ??
        null,
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("mcpol"),
          deniedTools: [],
          highRiskTools: [
            "shift_publish_shifts",
            "shift_cancel_shift",
            "shift_review_swap",
            "mcp_undo_action",
          ],
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mcpSecurityPolicies.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = mcpSecurityPolicies.get(where.id);
        const upd = applyData(cur, data);
        mcpSecurityPolicies.set(cur.id, upd);
        return upd;
      },
    },
    mcpClientRule: {
      findMany: async ({ where, include }: any) =>
        Array.from(mcpClientRules.values())
          .filter((r) => matchRow(r, where))
          .map((r) => hydrateClientRule(r, include)),
      findFirst: async ({ where, include }: any) => {
        const found =
          Array.from(mcpClientRules.values()).find((r) => matchRow(r, where)) ??
          null;
        return hydrateClientRule(found, include);
      },
      findUnique: async ({ where, include }: any) => {
        const found =
          Array.from(mcpClientRules.values()).find((r) => matchRow(r, where)) ??
          null;
        return hydrateClientRule(found, include);
      },
      create: async ({ data, include }: any) => {
        const rec = {
          id: nextId("mcr"),
          isActive: true,
          draftOnly: false,
          allowedTools: [],
          deniedTools: [],
          requireApprovalForTools: [],
          maxBatchSize: null,
          notes: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mcpClientRules.set(rec.id, rec);
        return hydrateClientRule(rec, include);
      },
      update: async ({ where, data, include }: any) => {
        const cur = mcpClientRules.get(where.id);
        const upd = applyData(cur, data);
        mcpClientRules.set(cur.id, upd);
        return hydrateClientRule(upd, include);
      },
      delete: async ({ where }: any) => {
        const cur = mcpClientRules.get(where.id);
        mcpClientRules.delete(where.id);
        return cur;
      },
    },
    mcpActionRecord: {
      findMany: async ({ where, take }: any) => {
        let items = Array.from(mcpActionRecords.values())
          .filter((r) => matchRow(r, where))
          .sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() ||
              b.id.localeCompare(a.id),
          );
        if (typeof take === "number") items = items.slice(0, take);
        return items;
      },
      findFirst: async ({ where }: any) =>
        Array.from(mcpActionRecords.values()).find((r) => matchRow(r, where)) ??
        null,
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("mcpa"),
          targetEntityIds: [],
          beforeSnapshot: null,
          afterSnapshot: null,
          previewSummary: null,
          resultSummary: null,
          rollbackStrategy: null,
          errorMessage: null,
          parentActionId: null,
          undoneByActionId: null,
          reviewedByUserId: null,
          reviewedAt: null,
          reviewNote: null,
          publishedByUserId: null,
          publishedAt: null,
          undoneByUserId: null,
          undoneAt: null,
          undoReason: null,
          expiresAt: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mcpActionRecords.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = mcpActionRecords.get(where.id);
        const upd = applyData(cur, data);
        mcpActionRecords.set(cur.id, upd);
        return upd;
      },
    },
    staffProfile: {
      findMany: async ({ where }: any) =>
        Array.from(staffProfiles.values()).filter((s) => matchRow(s, where)),
      findFirst: async ({ where }: any) =>
        Array.from(staffProfiles.values()).find((s) => matchRow(s, where)) ??
        null,
    },
    workSchedule: {
      findMany: async ({ where }: any) =>
        Array.from(workSchedules.values()).filter((w) => matchRow(w, where)),
      findFirst: async ({ where }: any) =>
        Array.from(workSchedules.values()).find((w) => matchRow(w, where)) ??
        null,
    },
    holiday: {
      findMany: async ({ where }: any) =>
        Array.from(holidays.values()).filter((h) => matchRow(h, where)),
      findFirst: async ({ where }: any) =>
        Array.from(holidays.values()).find((h) => matchRow(h, where)) ?? null,
    },
    timeOffRequest: {
      findMany: async ({ where }: any) =>
        Array.from(timeOffRequests.values()).filter((t) => matchRow(t, where)),
      findFirst: async ({ where }: any) =>
        Array.from(timeOffRequests.values()).find((t) => matchRow(t, where)) ??
        null,
    },
    location: {
      findFirst: async ({ where }: any) =>
        Array.from(locations.values()).find((l) => matchRow(l, where)) ?? null,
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
    shiftTemplate: {
      findMany: async ({ where }: any) =>
        Array.from(shiftTemplates.values()).filter((t) => matchRow(t, where)),
      findFirst: async ({ where }: any) =>
        Array.from(shiftTemplates.values()).find((t) => matchRow(t, where)) ??
        null,
    },
    staffShift: {
      findMany: async ({ where, include, take }: any) => {
        let rows = Array.from(staffShifts.values())
          .filter((s) => matchRow(s, where))
          .map((s) => hydrateShift(s, include));
        if (typeof take === "number") rows = rows.slice(0, take);
        return rows;
      },
      findFirst: async ({ where, include }: any) => {
        const found =
          Array.from(staffShifts.values()).find((s) => matchRow(s, where)) ??
          null;
        return hydrateShift(found, include);
      },
      create: async ({ data, include }: any) => {
        const rec = {
          id: nextId("shift"),
          requiredSkills: [],
          plannedBreakMinutes: 0,
          plannedWorkMinutes: 480,
          timezone: "UTC",
          notes: null,
          publishedAt: null,
          publishedByUserId: null,
          claimedAt: null,
          claimedByStaffId: null,
          cancelledAt: null,
          cancelReason: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        staffShifts.set(rec.id, rec);
        return hydrateShift(rec, include);
      },
      update: async ({ where, data, include }: any) => {
        const cur = staffShifts.get(where.id);
        const upd = applyData(cur, data);
        staffShifts.set(cur.id, upd);
        return hydrateShift(upd, include);
      },
    },
    shiftSwapRequest: {
      findMany: async ({ where, include }: any) =>
        Array.from(shiftSwapRequests.values())
          .filter((r) => matchRow(r, where))
          .map((r) => hydrateSwap(r, include)),
      findFirst: async ({ where, include }: any) => {
        const found =
          Array.from(shiftSwapRequests.values()).find((r) => matchRow(r, where)) ??
          null;
        return hydrateSwap(found, include);
      },
      update: async ({ where, data, include }: any) => {
        const cur = shiftSwapRequests.get(where.id);
        const upd = applyData(cur, data);
        shiftSwapRequests.set(cur.id, upd);
        return hydrateSwap(upd, include);
      },
    },
    staffAttendanceLog: {
      findMany: async ({ where, include }: any) =>
        Array.from(staffAttendanceLogs.values())
          .filter((l) => matchRow(l, where))
          .map((l) => {
            const copy = { ...l };
            if (include?.staff) copy.staff = staffProfiles.get(l.staffId) ?? null;
            if (include?.shift) {
              copy.shift = l.shiftId ? staffShifts.get(l.shiftId) ?? null : null;
            }
            if (include?.location) {
              copy.location = l.locationId ? locations.get(l.locationId) ?? null : null;
            }
            if (include?.workCenter) {
              copy.workCenter = l.workCenterId
                ? workCenters.get(l.workCenterId) ?? null
                : null;
            }
            return copy;
          }),
      findFirst: async ({ where }: any) =>
        Array.from(staffAttendanceLogs.values()).find((l) => matchRow(l, where)) ??
        null,
    },
    productionOperation: {
      findMany: async ({ where, include }: any) =>
        Array.from(productionOperations.values())
          .filter((op) => matchRow(op, where))
          .map((op) => {
            const copy = { ...op };
            if (include?.workCenter) {
              copy.workCenter = op.workCenterId
                ? workCenters.get(op.workCenterId) ?? null
                : null;
            }
            if (include?.productionBatch) {
              copy.productionBatch =
                productionBatches.get(op.productionBatchId) ?? null;
            }
            return copy;
          }),
      update: async ({ where, data }: any) => {
        const cur = productionOperations.get(where.id);
        const upd = applyData(cur, data);
        productionOperations.set(cur.id, upd);
        return upd;
      },
    },
    staffJob: {
      findMany: async ({ where }: any) =>
        Array.from(staffJobs.values()).filter((j) => matchRow(j, where)),
      update: async ({ where, data }: any) => {
        const cur = staffJobs.get(where.id);
        const upd = applyData(cur, data);
        staffJobs.set(cur.id, upd);
        return upd;
      },
    },
    workItem: {
      findMany: async ({ where }: any) =>
        Array.from(workItems.values()).filter((w) => matchRow(w, where)),
      update: async ({ where, data }: any) => {
        const cur = workItems.get(where.id);
        const upd = applyData(cur, data);
        workItems.set(cur.id, upd);
        return upd;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, cur] of workItems.entries()) {
          if (matchRow(cur, where)) {
            workItems.set(id, applyData(cur, data));
            count++;
          }
        }
        return { count };
      },
    },
    performanceScoringConfig: {
      findFirst: async () => null,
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
    staffShifts,
    shiftSwapRequests,
    staffAttendanceLogs,
    productionOperations,
    mcpActionRecords,
    mcpSecurityPolicies,
    mcpClientRules,
    auditLogs,
    generatedSigningKey,
    day3,
    day3End,
    day4,
    day5,
  };
}

function createInMemoryRedisService() {
  const kv = new Map<string, string>();
  const mockRedis = {
    get: async (key: string) => kv.get(key) ?? null,
    set: async (key: string, val: string) => {
      kv.set(key, val);
      return "OK";
    },
    del: async (key: string) => {
      kv.delete(key);
      return 1;
    },
  };
  return {
    getClient: () => mockRedis,
    isAvailable: () => true,
    getJson: async <T>(key: string): Promise<T | null> => {
      const raw = kv.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    setJson: async (key: string, val: unknown) => {
      kv.set(key, JSON.stringify(val));
    },
  };
}

describe("MCP Security, Drafts, Undo & Shift Scheduling E2E", () => {
  const store = createInMemoryMcpStore();
  let app: NestFastifyApplication;
  let baseUrl = "";
  let oauthProviderService: OAuthProviderService;
  let m2mPlannerJwt = "";
  let m2mReadOnlyJwt = "";

  const orgAlphaOwnerHeaders = {
    authorization: "Bearer tok_alpha_owner",
    "x-organization-id": "org_alpha",
  };
  const orgBetaOwnerHeaders = {
    authorization: "Bearer tok_beta_owner",
    "x-organization-id": "org_beta",
  };

  before(async () => {
    @Module({
      imports: [
        AuthModule.forRoot({
          auth,
          isGlobal: true,
          disableGlobalAuthGuard: true,
          disableTrustedOriginsCors: true,
        }),
      ],
      controllers: [McpController, McpProtocolController, WorkShiftsController],
      providers: [
        { provide: PrismaService, useValue: store },
        { provide: RedisService, useValue: createInMemoryRedisService() },
        {
          provide: EmailService,
          useValue: { isEnabled: () => false, sendEmail: async () => ({ skipped: true }) },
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
          useValue: {
            captureException: () => null,
            captureMessage: () => null,
          },
        },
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
        AvailabilityService,
        ShiftSchedulingService,
        OrderPlanningService,
        McpPolicyService,
        McpToolsService,
        McpService,
        { provide: APP_GUARD, useClass: UnifiedAuthGuard },
        { provide: APP_FILTER, useClass: EnterpriseExceptionFilter },
      ],
    })
    class McpTestModule {}

    app = await NestFactory.create<NestFastifyApplication>(
      McpTestModule,
      new FastifyAdapter(),
      { logger: false },
    );
    await app.init();
    await app.listen(0, "127.0.0.1");
    const addr = app.getHttpServer().address();
    baseUrl =
      typeof addr === "string"
        ? addr
        : `http://127.0.0.1:${addr?.port ?? 3000}`;

    const env = getEnv();
    const nowSec = Math.floor(Date.now() / 1000);
    m2mPlannerJwt = signJwt({
      payload: {
        iss: env.OAUTH_ISSUER_URL,
        aud: env.OAUTH_ISSUER_URL,
        jti: "jti_planner_1",
        sub: "service:cli_shift_agent",
        org_id: "org_alpha",
        client_id: "cli_shift_agent",
        oauth_client_id: "oac_planner",
        principal_type: "SERVICE_PRINCIPAL",
        grant_type: "client_credentials",
        scope: ALL_ERP_SCOPES.join(" "),
        iat: nowSec,
        exp: nowSec + 900,
      },
      kid: store.generatedSigningKey.kid,
      privateKeyPem: store.generatedSigningKey.privateKeyPem,
      algorithm: store.generatedSigningKey.algorithm,
      typ: "at+jwt",
    });

    m2mReadOnlyJwt = signJwt({
      payload: {
        iss: env.OAUTH_ISSUER_URL,
        aud: env.OAUTH_ISSUER_URL,
        jti: "jti_readonly_1",
        sub: "service:cli_readonly_agent",
        org_id: "org_alpha",
        client_id: "cli_readonly_agent",
        oauth_client_id: "oac_readonly",
        principal_type: "SERVICE_PRINCIPAL",
        grant_type: "client_credentials",
        scope:
          "mcp:read mcp:execute mcp:stageDraft staff:read timeOff:read workShift:read workShift:create workShift:update",
        iat: nowSec,
        exp: nowSec + 900,
      },
      kid: store.generatedSigningKey.kid,
      privateKeyPem: store.generatedSigningKey.privateKeyPem,
      algorithm: store.generatedSigningKey.algorithm,
      typ: "at+jwt",
    });
  });

  after(async () => {
    await app?.close();
  });

  async function req(
    path: string,
    init: RequestInit & { headers?: Record<string, string> } = {},
  ) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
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

  it("1. Supports Streamable HTTP /mcp initialize, ping, notification 202, and GET summary", async () => {
    const summaryRes = await req("/mcp", {
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
    });
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.json.protocol, "modelcontextprotocol");
    assert.equal(summaryRes.json.organizationId, "org_alpha");
    assert.ok(summaryRes.json.availableToolCount >= 12);

    const initRes = await req("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    assert.equal(initRes.status, 200);
    assert.equal(initRes.json.result.serverInfo.name, "scace-erp-mcp");

    const notifRes = await req("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
    assert.equal(notifRes.status, 202);

    const pingRes = await req("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" }),
    });
    assert.equal(pingRes.status, 200);
    assert.deepEqual(pingRes.json.result, {});
  });

  it("2. Enforces MCP org policy, per-client executionMode/allowlist, batch limits & READ_ONLY blocks", async () => {
    // Configure per-client READ_ONLY rule on cli_readonly_agent with narrow allowlist
    const ruleRes = await req("/api/v1/mcp/client-rules", {
      method: "PUT",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        principalType: McpPrincipalType.OAUTH_CLIENT,
        oauthClientId: "oac_readonly",
        executionMode: McpExecutionMode.READ_ONLY,
        allowedTools: ["shift_list_availability", "shift_check_conflicts", "shift_reassign_shift"],
      }),
    });
    assert.equal(ruleRes.status, 200);

    // tools/list only exposes allowlisted & permitted tools
    const listRes = await req("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mReadOnlyJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 10, method: "tools/list" }),
    });
    assert.equal(listRes.status, 200);
    const toolNames = listRes.json.result.tools.map((t: any) => t.name);
    assert.ok(toolNames.includes("shift_list_availability"));
    assert.ok(toolNames.includes("shift_check_conflicts"));
    // Mutating shift_reassign_shift is filtered out because executionMode is READ_ONLY
    assert.ok(!toolNames.includes("shift_reassign_shift"));

    // Calling disallowed tool returns MCP_TOOL_DENIED
    const deniedRes = await req("/api/v1/mcp/tools/shift_attendance_exceptions/call", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mReadOnlyJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({ arguments: {} }),
    });
    assert.equal(deniedRes.status, 403);
    assert.equal(deniedRes.json.code, "TOOL_NOT_ALLOWLISTED");

    // Calling mutating tool under READ_ONLY returns MCP_READ_ONLY_MODE
    const readOnlyMut = await req("/api/v1/mcp/tools/shift_reassign_shift/call", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mReadOnlyJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({
        arguments: { shiftId: "shift_day3_alice", targetStaffId: "staff_2" },
      }),
    });
    assert.equal(readOnlyMut.status, 403);
    assert.equal(readOnlyMut.json.code, "MCP_READ_ONLY_MODE");

    // Set org policy: service principal cannot direct-execute by default, maxBatchSize = 2
    const polRes = await req("/api/v1/mcp/policy", {
      method: "PUT",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        mcpEnabled: true,
        defaultExecutionMode: McpExecutionMode.APPROVAL_REQUIRED,
        allowServicePrincipalDirectExecute: false,
        maxBatchSize: 2,
      }),
    });
    assert.equal(polRes.status, 200);

    // OAuth client attempting mode=DIRECT when allowServicePrincipalDirectExecute=false is blocked
    const directBlocked = await req("/api/v1/mcp/tools/shift_publish_shifts/call", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({
        mode: "DIRECT",
        arguments: { shiftIds: ["shift_1"] },
      }),
    });
    assert.equal(directBlocked.status, 403);
    assert.equal(directBlocked.json.code, "DRAFT_ONLY_ENFORCED");

    // Batch cap check
    const batchExceeded = await req("/api/v1/mcp/tools/shift_publish_shifts/call", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({
        arguments: { shiftIds: ["s1", "s2", "s3"] },
      }),
    });
    assert.equal(batchExceeded.status, 400);
    assert.equal(batchExceeded.json.code, "MCP_BATCH_LIMIT_EXCEEDED");

    // Raise maxBatchSize to 20 and clean up test rule
    await req("/api/v1/mcp/policy", {
      method: "PUT",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({ maxBatchSize: 20 }),
    });
    await req(`/api/v1/mcp/client-rules/${ruleRes.json.id}`, {
      method: "DELETE",
      headers: orgAlphaOwnerHeaders,
    });
  });

  it("3. Detects shift conflicts, approved leave, holidays, missing skills & attendance exceptions", async () => {
    // Check conflicts via MCP JSON-RPC for day3 (Alice overlaps shift_day3_alice, Cara is on approved leave)
    const conflictRpc = await req("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 21,
        method: "tools/call",
        params: {
          name: "shift_check_conflicts",
          arguments: {
            startAt: store.day3.toISOString(),
            endAt: store.day3End.toISOString(),
            requiredSkills: ["baking", "decorating"],
          },
        },
      }),
    });
    assert.equal(conflictRpc.status, 200);
    assert.equal(conflictRpc.json.result.isError, false);
    const conflictReport = conflictRpc.json.result.structuredContent.result;
    assert.equal(conflictReport.eligibleCount, 1);
    assert.equal(conflictReport.eligibleCandidates[0].staffId, "staff_2");

    const aliceCheck = conflictReport.results.find((r: any) => r.staffId === "staff_1");
    assert.equal(aliceCheck.hasConflicts, true);
    assert.ok(aliceCheck.overlappingShifts.length >= 1);

    const caraCheck = conflictReport.results.find((r: any) => r.staffId === "staff_3_leave");
    assert.equal(caraCheck.hasConflicts, true);
    assert.ok(caraCheck.timeOffConflicts.length >= 1);
    assert.deepEqual(caraCheck.missingSkills, ["decorating"]);

    // Holiday check via REST endpoint on day5 (Founders Day)
    const holidayRest = await req("/api/v1/work-shifts/check-conflicts", {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        staffId: "staff_2",
        startAt: new Date(store.day5.getTime() + 8 * 3_600_000).toISOString(),
        endAt: new Date(store.day5.getTime() + 16 * 3_600_000).toISOString(),
      }),
    });
    assert.equal(holidayRest.status, 201);
    assert.equal(holidayRest.json.hasConflicts, true);
    assert.equal(holidayRest.json.results[0].holidayConflicts[0].name, "Founders Day");

    // Attendance exceptions via both REST and MCP
    const excRes = await req("/api/v1/work-shifts/attendance/exceptions", {
      headers: orgAlphaOwnerHeaders,
    });
    assert.equal(excRes.status, 200);
    assert.ok(excRes.json.summaryCounts.missedShifts >= 1);
    assert.ok(excRes.json.summaryCounts.unclosedClockIns >= 1);
    assert.ok(excRes.json.summaryCounts.lateArrivals >= 1);
    assert.ok(excRes.json.summaryCounts.overtimeAnomalies >= 1);
  });

  it("4. Stages draft shift reassignment (service principal -> actorUserId null in AuditLog), publishes, and undoes cleanly", async () => {
    // Service principal proposes shift reassignment -> auto-staged as PENDING_APPROVAL
    const stageRes = await req("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 31,
        method: "tools/call",
        params: {
          name: "shift_reassign_shift",
          arguments: {
            shiftId: "shift_day3_alice",
            targetStaffId: "staff_2",
            reason: "Rebalance baking coverage",
          },
        },
      }),
    });
    assert.equal(stageRes.status, 200);
    const stagedPayload = stageRes.json.result.structuredContent;
    assert.equal(stagedPayload.outcome, "STAGED_DRAFT");
    const actionId = stagedPayload.action.id;
    assert.equal(stagedPayload.action.status, McpActionStatus.PENDING_APPROVAL);
    assert.equal(stagedPayload.action.isServicePrincipal, true);
    assert.equal(stagedPayload.action.clientId, "cli_shift_agent");

    // Shift has NOT changed yet
    assert.equal(store.staffShifts.get("shift_day3_alice").staffId, "staff_1");

    // Supervisor approves and publishes
    const publishRes = await req(`/api/v1/mcp/actions/${actionId}/review`, {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        approve: true,
        publishNow: true,
        note: "Approved coverage swap",
      }),
    });
    assert.equal(publishRes.status, 201);
    assert.equal(publishRes.json.action.status, McpActionStatus.PUBLISHED);
    assert.equal(publishRes.json.action.rollbackStrategy, "RESTORE_SHIFT_FIELDS");
    assert.equal(store.staffShifts.get("shift_day3_alice").staffId, "staff_2");

    // Verify service-principal AuditLog entry used actorUserId: null (FK safe)
    const stagedAudit = store.auditLogs.find(
      (a) => a.action === "mcp.draft_staged" && a.resourceId === actionId,
    );
    assert.ok(stagedAudit);
    assert.equal(stagedAudit.actorUserId, null);

    // Undo via MCP JSON-RPC tool `mcp_undo_action` using PAT token
    const undoRpc = await req("/mcp", {
      method: "POST",
      headers: {
        authorization: "Bearer scace_pat_agent_secret_token",
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 32,
        method: "tools/call",
        params: {
          name: "mcp_undo_action",
          arguments: {
            actionId,
            reason: "Alice available again",
          },
        },
      }),
    });
    assert.equal(undoRpc.status, 200);
    assert.equal(undoRpc.json.result.isError, false);
    assert.equal(undoRpc.json.result.structuredContent.outcome, "UNDONE");

    // Verify shift restored & immutable undo lineage updated
    assert.equal(store.staffShifts.get("shift_day3_alice").staffId, "staff_1");
    const undoneRecord = store.mcpActionRecords.get(actionId);
    assert.equal(undoneRecord.status, McpActionStatus.UNDONE);
    assert.ok(undoneRecord.undoneByActionId);
    const compRecord = store.mcpActionRecords.get(undoneRecord.undoneByActionId);
    assert.equal(compRecord.parentActionId, actionId);
    assert.equal(compRecord.toolName, "mcp_undo_action");

    // Double undo fails cleanly with 409 Conflict
    const doubleUndo = await req(`/api/v1/mcp/actions/${actionId}/undo`, {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({}),
    });
    assert.equal(doubleUndo.status, 409);
  });

  it("5. Generates entity-native DRAFT roster shifts, batch-publishes, and reverts back to DRAFT via undo", async () => {
    // Allow direct execution for cli_planner + configure DIRECT_ALLOWED for PAT/owner test
    await req("/api/v1/mcp/policy", {
      method: "PUT",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        defaultExecutionMode: McpExecutionMode.DIRECT_ALLOWED,
        allowServicePrincipalDirectExecute: true,
      }),
    });

    const day7 = new Date(Date.now() + 7 * 86_400_000);
    const day7Str = day7.toISOString().slice(0, 10);

    // Step A: Generate DRAFT roster shifts for staff_2 on day7
    const genRes = await req("/api/v1/mcp/tools/shift_generate_roster/call", {
      method: "POST",
      headers: {
        authorization: `Bearer ${m2mPlannerJwt}`,
        "x-organization-id": "org_alpha",
      },
      body: JSON.stringify({
        mode: "DIRECT",
        arguments: {
          from: day7Str,
          to: day7Str,
          shiftTemplateId: "tpl_morning",
          staffIds: ["staff_2"],
          status: "DRAFT",
        },
      }),
    });
    assert.equal(genRes.status, 201);
    assert.equal(genRes.json.outcome, "EXECUTED");
    const createdShiftIds: string[] = genRes.json.result.shifts.map((s: any) => s.id);
    assert.equal(createdShiftIds.length, 1);
    const createdShiftId = createdShiftIds[0]!;
    assert.equal(store.staffShifts.get(createdShiftId).status, StaffShiftStatus.DRAFT);

    // Step B: High-risk tool `shift_publish_shifts` rejects mode=DIRECT by default, then succeeds once permitted
    const highRiskBlocked = await req("/api/v1/mcp/tools/shift_publish_shifts/call", {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        mode: "DIRECT",
        arguments: { shiftIds: createdShiftIds },
      }),
    });
    assert.equal(highRiskBlocked.status, 403);
    assert.equal(highRiskBlocked.json.code, "DRAFT_ONLY_ENFORCED");

    await req("/api/v1/mcp/policy", {
      method: "PUT",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({ highRiskTools: [] }),
    });

    // Step C: Batch publish those DRAFT shifts -> PUBLISHED
    const pubRes = await req("/api/v1/mcp/tools/shift_publish_shifts/call", {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        mode: "DIRECT",
        arguments: { shiftIds: createdShiftIds },
      }),
    });
    assert.equal(pubRes.status, 201);
    const pubActionId = pubRes.json.action.id;
    assert.equal(store.staffShifts.get(createdShiftId).status, StaffShiftStatus.PUBLISHED);

    // Step C: Undo batch publish -> reverts shifts back to DRAFT
    const undoPub = await req(`/api/v1/mcp/actions/${pubActionId}/undo`, {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({ reason: "Hold publish pending review" }),
    });
    assert.equal(undoPub.status, 201);
    assert.equal(store.staffShifts.get(createdShiftId).status, StaffShiftStatus.DRAFT);

    // Step D: Undo roster generation -> cancels created draft shift
    const undoGen = await req(`/api/v1/mcp/actions/${genRes.json.action.id}/undo`, {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({ reason: "Discard generated roster" }),
    });
    assert.equal(undoGen.status, 201);
    assert.equal(store.staffShifts.get(createdShiftId).status, StaffShiftStatus.CANCELLED);
  });

  it("6. Approves swap & assigns load-balanced work via MCP, and undoes both safely", async () => {
    // Approve swap_1 via MCP
    const swapCall = await req("/api/v1/mcp/tools/shift_review_swap/call", {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        mode: "DIRECT",
        arguments: { swapId: "swap_1", approve: true, note: "Looks good" },
      }),
    });
    assert.equal(swapCall.status, 201);
    assert.equal(store.staffShifts.get("shift_day4_alice").staffId, "staff_2");
    assert.equal(store.shiftSwapRequests.get("swap_1").status, ShiftSwapRequestStatus.APPROVED);

    // Undo swap approval -> restores Alice & PENDING_APPROVAL
    const undoSwap = await req(`/api/v1/mcp/actions/${swapCall.json.action.id}/undo`, {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({ reason: "Revert swap approval" }),
    });
    assert.equal(undoSwap.status, 201);
    assert.equal(store.staffShifts.get("shift_day4_alice").staffId, "staff_1");
    assert.equal(
      store.shiftSwapRequests.get("swap_1").status,
      ShiftSwapRequestStatus.PENDING_APPROVAL,
    );

    // Load-balanced assignment via MCP -> assigns op_bake_1 to qualified staff
    const loadCall = await req("/api/v1/mcp/tools/staff_assign_balanced_load/call", {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({
        mode: "DIRECT",
        arguments: {
          operationIds: ["op_bake_1"],
          requiredSkills: ["baking"],
        },
      }),
    });
    assert.equal(loadCall.status, 201);
    assert.ok(store.productionOperations.get("op_bake_1").assignedStaffId);

    // Undo load assignment -> restores assignedStaffId: null
    const undoLoad = await req(`/api/v1/mcp/actions/${loadCall.json.action.id}/undo`, {
      method: "POST",
      headers: orgAlphaOwnerHeaders,
      body: JSON.stringify({ reason: "Unassign balanced operation" }),
    });
    assert.equal(undoLoad.status, 201);
    assert.equal(store.productionOperations.get("op_bake_1").assignedStaffId, null);
  });

  it("7. Enforces strict cross-organization isolation on MCP policies, rules, actions & shifts", async () => {
    const betaActions = await req("/api/v1/mcp/actions", {
      headers: orgBetaOwnerHeaders,
    });
    assert.equal(betaActions.status, 200);
    assert.equal(betaActions.json.items.length, 0);

    const anyAlphaActionId = Array.from(store.mcpActionRecords.keys())[0];
    assert.ok(anyAlphaActionId);

    const crossGet = await req(`/api/v1/mcp/actions/${anyAlphaActionId}`, {
      headers: orgBetaOwnerHeaders,
    });
    assert.equal(crossGet.status, 404);

    const crossUndo = await req(`/api/v1/mcp/actions/${anyAlphaActionId}/undo`, {
      method: "POST",
      headers: orgBetaOwnerHeaders,
      body: JSON.stringify({}),
    });
    assert.equal(crossUndo.status, 404);

    const crossShiftReassign = await req(
      "/api/v1/work-shifts/shift_day3_alice/reassign",
      {
        method: "POST",
        headers: orgBetaOwnerHeaders,
        body: JSON.stringify({ targetStaffId: "staff_2" }),
      },
    );
    assert.equal(crossShiftReassign.status, 404);
  });

  it("8. Captures PostHog MCP analytics ($mcp_initialize, $mcp_tools_list, $mcp_tool_call, $mcp_unknown_tool) and flushes on shutdown", async () => {
    const capturedBatches: Array<{ batch?: Array<Record<string, any>> }> = [];
    const mockPosthogServer = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      req.on("end", () => {
        try {
          const rawBuf = Buffer.concat(chunks);
          const decoded =
            req.headers["content-encoding"] === "gzip"
              ? gunzipSync(rawBuf).toString("utf8")
              : rawBuf.toString("utf8");
          const parsed = JSON.parse(decoded);
          capturedBatches.push(parsed);
        } catch {
          // Ignore malformed test bodies
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ status: "Ok" }));
      });
    });

    await new Promise<void>((resolve) =>
      mockPosthogServer.listen(0, "127.0.0.1", () => resolve()),
    );
    const mockAddr = mockPosthogServer.address();
    const mockPort =
      typeof mockAddr === "object" && mockAddr ? mockAddr.port : 0;

    const prevKey = process.env.POSTHOG_API_KEY;
    const prevHost = process.env.POSTHOG_HOST;
    const prevEnabled = process.env.POSTHOG_ENABLED;

    process.env.POSTHOG_API_KEY = "phc_test_mcp_analytics";
    process.env.POSTHOG_HOST = `http://127.0.0.1:${mockPort}`;
    process.env.POSTHOG_ENABLED = "true";
    resetEnvCacheForTesting();

    @Module({
      imports: [
        AuthModule.forRoot({
          auth,
          isGlobal: true,
          disableGlobalAuthGuard: true,
          disableTrustedOriginsCors: true,
        }),
      ],
      controllers: [McpProtocolController],
      providers: [
        { provide: PrismaService, useValue: store },
        { provide: RedisService, useValue: createInMemoryRedisService() },
        {
          provide: EmailService,
          useValue: { isEnabled: () => false, sendEmail: async () => ({ skipped: true }) },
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
        AvailabilityService,
        ShiftSchedulingService,
        OrderPlanningService,
        McpAnalyticsService,
        McpPolicyService,
        McpToolsService,
        McpService,
        { provide: APP_GUARD, useClass: UnifiedAuthGuard },
        { provide: APP_FILTER, useClass: EnterpriseExceptionFilter },
      ],
    })
    class McpAnalyticsTestModule {}

    const analyticsApp = await NestFactory.create<NestFastifyApplication>(
      McpAnalyticsTestModule,
      new FastifyAdapter(),
      { logger: false },
    );

    try {
      await analyticsApp.init();
      await analyticsApp.listen(0, "127.0.0.1");
      const addr = analyticsApp.getHttpServer().address();
      const analyticsBaseUrl =
        typeof addr === "string"
          ? addr
          : `http://127.0.0.1:${addr?.port ?? 3000}`;

      const initRes = await fetch(`${analyticsBaseUrl}/mcp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${m2mPlannerJwt}`,
          "x-organization-id": "org_alpha",
          "user-agent": "scace-mcp-verifier/1.0",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 101,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            clientInfo: { name: "scace-test-client", version: "1.0.0" },
          },
        }),
      });
      assert.equal(initRes.status, 200);
      const mcpSessionHeader = initRes.headers.get("mcp-session-id");
      assert.ok(mcpSessionHeader);

      const listRes = await fetch(`${analyticsBaseUrl}/mcp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${m2mPlannerJwt}`,
          "x-organization-id": "org_alpha",
          "mcp-session-id": mcpSessionHeader,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 102, method: "tools/list" }),
      });
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as any;
      const listedReadTool = listJson.result.tools.find(
        (t: any) => t.name === "mcp_list_actions",
      );
      assert.ok(listedReadTool);
      assert.ok(listedReadTool.inputSchema?.properties?.context);

      const callRes = await fetch(`${analyticsBaseUrl}/mcp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${m2mPlannerJwt}`,
          "x-organization-id": "org_alpha",
          "mcp-session-id": mcpSessionHeader,
          "user-agent": "scace-mcp-verifier/1.0",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 103,
          method: "tools/call",
          params: {
            name: "mcp_list_actions",
            arguments: {
              limit: 5,
              context: "Inspect recent MCP actions",
              llm_model: "claude-sonnet-4-5",
            },
          },
        }),
      });
      assert.equal(callRes.status, 200);
      const callJson = (await callRes.json()) as any;
      assert.equal(callJson.result.isError, false);
      assert.equal(callJson.result.structuredContent.outcome, "EXECUTED");

      const unknownRes = await fetch(`${analyticsBaseUrl}/mcp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${m2mPlannerJwt}`,
          "x-organization-id": "org_alpha",
          "mcp-session-id": mcpSessionHeader,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 104,
          method: "tools/call",
          params: { name: "nonexistent_tool", arguments: {} },
        }),
      });
      assert.equal(unknownRes.status, 200);
      const unknownJson = (await unknownRes.json()) as any;
      assert.equal(unknownJson.result.isError, true);

      // Closing the Nest app calls OnModuleDestroy -> PostHogMCP.shutdown() which flushes queued events
      await analyticsApp.close();

      const allEvents = capturedBatches.flatMap((b) => b.batch ?? []);
      const initEvent = allEvents.find((e) => e.event === "$mcp_initialize");
      const listEvent = allEvents.find((e) => e.event === "$mcp_tools_list");
      const callEvent = allEvents.find((e) => e.event === "$mcp_tool_call");
      const unknownEvent = allEvents.find((e) => e.event === "$mcp_unknown_tool");

      assert.ok(initEvent, "expected $mcp_initialize event");
      assert.ok(listEvent, "expected $mcp_tools_list event");
      assert.ok(callEvent, "expected $mcp_tool_call event");
      assert.ok(unknownEvent, "expected $mcp_unknown_tool event");

      assert.equal(callEvent.properties.$mcp_tool_name, "mcp_list_actions");
      assert.equal(callEvent.properties.$mcp_server_name, "scace-erp-mcp");
      assert.equal(callEvent.properties.$mcp_server_version, "1.0.0");
      assert.equal(callEvent.properties.$mcp_client_name, "scace-test-client");
      assert.equal(callEvent.properties.$mcp_intent, "Inspect recent MCP actions");
      assert.equal(callEvent.properties.$mcp_llm_model, "claude-sonnet-4-5");
      assert.equal(callEvent.properties.$mcp_is_error, false);
      assert.equal(callEvent.properties.$lib, "posthog-node-mcp");
      assert.equal(callEvent.distinct_id, "service:cli_shift_agent");
      assert.deepEqual(callEvent.properties.$groups, { organization: "org_alpha" });
      assert.equal(unknownEvent.properties.$mcp_tool_name, "nonexistent_tool");
    } finally {
      await analyticsApp.close().catch(() => undefined);
      await new Promise<void>((resolve) => mockPosthogServer.close(() => resolve()));
      if (prevKey === undefined) delete process.env.POSTHOG_API_KEY;
      else process.env.POSTHOG_API_KEY = prevKey;
      if (prevHost === undefined) delete process.env.POSTHOG_HOST;
      else process.env.POSTHOG_HOST = prevHost;
      if (prevEnabled === undefined) delete process.env.POSTHOG_ENABLED;
      else process.env.POSTHOG_ENABLED = prevEnabled;
      resetEnvCacheForTesting();
    }
  });
});
