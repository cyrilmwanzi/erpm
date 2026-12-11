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
  ExpiryEnforcementMode,
  ItemStatus,
  ItemType,
  ItemVariantKind,
  LocationStatus,
  LocationType,
  LotAllocationStrategy,
  McpActionStatus,
  McpExecutionMode,
  StockMovementType,
  StockTransferRequestStatus,
  StockTransferStatus,
  TransferPriority,
  TransferVarianceReason,
  withOrganizationIsolation,
  type PrismaClient,
} from "@scace/db";
import { auth } from "../auth/auth.config.js";
import { OAuthClientsService } from "../auth/oauth-clients.service.js";
import { OAuthProviderService } from "../auth/oauth-provider.service.js";
import { PatService } from "../auth/pat.service.js";
import { getResolvedPermissionsForRole } from "../auth/permissions.js";
import { UnifiedAuthGuard } from "../auth/unified-auth.guard.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { FulfillmentNotificationsService } from "../fulfillments/fulfillment-notifications.service.js";
import { StaffJobsService } from "../fulfillments/staff-jobs.service.js";
import { McpController } from "../mcp/mcp.controller.js";
import { McpPolicyService } from "../mcp/mcp-policy.service.js";
import { McpService } from "../mcp/mcp.service.js";
import { McpToolsService } from "../mcp/mcp-tools.service.js";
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
import { ManagerApprovalsController } from "../staff/manager-approvals.controller.js";
import { ManagerApprovalsService } from "../staff/manager-approvals.service.js";
import { ShiftSchedulingService } from "../staff/shift-scheduling.service.js";
import { AttachmentsService } from "../storage/attachments.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import { WorkItemsService } from "../work-items/work-items.service.js";
import { InventoryController } from "./inventory.controller.js";
import { InventoryService } from "./inventory.service.js";

function createInMemoryInventoryTransferStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;
  const futureDate = (daysAhead: number) =>
    new Date(Date.now() + daysAhead * 86_400_000);
  const pastDate = (daysAgo: number) =>
    new Date(Date.now() - daysAgo * 86_400_000);

  const organizations = new Map<string, any>([
    ["org_1", { id: "org_1", name: "Scace Roasters Ltd", slug: "scace-roasters" }],
    ["org_2", { id: "org_2", name: "Other Org Ltd", slug: "other-org" }],
  ]);

  const users = new Map<string, any>([
    [
      "user_owner_1",
      {
        id: "user_owner_1",
        email: "owner@scace.test",
        name: "Org Owner",
        emailVerified: true,
        role: "user",
      },
    ],
    [
      "user_manager_1",
      {
        id: "user_manager_1",
        email: "manager@scace.test",
        name: "Central Manager",
        emailVerified: true,
        role: "user",
      },
    ],
    [
      "user_member_1",
      {
        id: "user_member_1",
        email: "clerk@scace.test",
        name: "Warehouse Clerk",
        emailVerified: true,
        role: "user",
      },
    ],
    [
      "user_manager_2",
      {
        id: "user_manager_2",
        email: "manager@other.test",
        name: "Other Org Manager",
        emailVerified: true,
        role: "user",
      },
    ],
  ]);

  const members = new Map<string, any>([
    [
      "mem_owner_1",
      {
        id: "mem_owner_1",
        organizationId: "org_1",
        userId: "user_owner_1",
        role: "owner",
        permissions: getResolvedPermissionsForRole("owner"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "mem_mgr_1",
      {
        id: "mem_mgr_1",
        organizationId: "org_1",
        userId: "user_manager_1",
        role: "manager",
        permissions: getResolvedPermissionsForRole("manager"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "mem_clerk_1",
      {
        id: "mem_clerk_1",
        organizationId: "org_1",
        userId: "user_member_1",
        role: "member",
        permissions: getResolvedPermissionsForRole("member"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "mem_mgr_2",
      {
        id: "mem_mgr_2",
        organizationId: "org_2",
        userId: "user_manager_2",
        role: "manager",
        permissions: getResolvedPermissionsForRole("manager"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
  ]);

  const sessions = new Map<string, any>([
    [
      "tok_owner_1",
      {
        id: "sess_owner_1",
        token: "tok_owner_1",
        userId: "user_owner_1",
        activeOrganizationId: "org_1",
        expiresAt: futureDate(7),
      },
    ],
    [
      "tok_manager_1",
      {
        id: "sess_mgr_1",
        token: "tok_manager_1",
        userId: "user_manager_1",
        activeOrganizationId: "org_1",
        expiresAt: futureDate(7),
      },
    ],
    [
      "tok_member_1",
      {
        id: "sess_clerk_1",
        token: "tok_member_1",
        userId: "user_member_1",
        activeOrganizationId: "org_1",
        expiresAt: futureDate(7),
      },
    ],
    [
      "tok_manager_2",
      {
        id: "sess_mgr_2",
        token: "tok_manager_2",
        userId: "user_manager_2",
        activeOrganizationId: "org_2",
        expiresAt: futureDate(7),
      },
    ],
  ]);

  const locations = new Map<string, any>([
    [
      "loc_wh",
      {
        id: "loc_wh",
        organizationId: "org_1",
        code: "WH-CENTRAL",
        name: "Central Cold Warehouse",
        type: LocationType.WAREHOUSE,
        status: LocationStatus.ACTIVE,
        addressLine1: "Plot 12 Industrial Area",
        addressLine2: "Bay B",
        city: "Nairobi",
        state: "Nairobi",
        postalCode: "00100",
        country: "KE",
        phone: "+254700111222",
        email: "warehouse@scace.test",
      },
    ],
    [
      "loc_store",
      {
        id: "loc_store",
        organizationId: "org_1",
        code: "STR-WEST",
        name: "Westlands Flagship Store",
        type: LocationType.RETAIL_STORE,
        status: LocationStatus.ACTIVE,
        addressLine1: "45 Ring Road",
        addressLine2: null,
        city: "Nairobi",
        state: "Nairobi",
        postalCode: "00606",
        country: "KE",
        phone: "+254700333444",
        email: "westlands@scace.test",
      },
    ],
    [
      "loc_org2",
      {
        id: "loc_org2",
        organizationId: "org_2",
        code: "OTHER-WH",
        name: "Other Org WH",
        type: LocationType.WAREHOUSE,
        status: LocationStatus.ACTIVE,
      },
    ],
  ]);

  const departments = new Map<string, any>([
    [
      "dept_retail",
      {
        id: "dept_retail",
        organizationId: "org_1",
        code: "RETAIL",
        name: "Retail Operations",
      },
    ],
  ]);

  const items = new Map<string, any>([
    [
      "item_espresso",
      {
        id: "item_espresso",
        organizationId: "org_1",
        sku: "ESP-1KG",
        name: "Single Origin Espresso 1kg",
        type: ItemType.SELLABLE,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        unitOfMeasure: "bag",
        trackInventory: true,
        trackExpiry: true,
        allowNegativeStock: false,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        costPriceCents: 1500,
      },
    ],
    [
      "item_oatmilk",
      {
        id: "item_oatmilk",
        organizationId: "org_1",
        sku: "OAT-1L",
        name: "=HYPERLINK(\"http://evil.example\",\"Oat Milk Barista 1L\")",
        type: ItemType.SELLABLE,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        unitOfMeasure: "carton",
        trackInventory: true,
        trackExpiry: false,
        allowNegativeStock: false,
        lotAllocationStrategy: LotAllocationStrategy.FIFO,
        costPriceCents: 350,
      },
    ],
    [
      "item_expired_only",
      {
        id: "item_expired_only",
        organizationId: "org_1",
        sku: "EXP-YOGURT",
        name: "Expired Yogurt Cup",
        type: ItemType.SELLABLE,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        unitOfMeasure: "cup",
        trackInventory: true,
        trackExpiry: true,
        allowNegativeStock: false,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        costPriceCents: 100,
      },
    ],
  ]);

  const expiryPolicies = new Map<string, any>([
    [
      "pol_org1",
      {
        id: "pol_org1",
        organizationId: "org_1",
        enforcementMode: ExpiryEnforcementMode.BLOCK_EXPIRED,
        warningDays: 30,
        criticalDays: 7,
        autoQuarantineExpired: false,
        autoQuarantineOnCriticalDays: null,
        scanIntervalMinutes: 60,
        isScannerActive: true,
      },
    ],
  ]);

  const stockBalances = new Map<string, any>([
    [
      "bal_esp_wh",
      {
        id: "bal_esp_wh",
        organizationId: "org_1",
        itemId: "item_espresso",
        locationId: "loc_wh",
        onHandQty: 30,
        reservedQty: 0,
        updatedAt: new Date(),
      },
    ],
    [
      "bal_oat_wh",
      {
        id: "bal_oat_wh",
        organizationId: "org_1",
        itemId: "item_oatmilk",
        locationId: "loc_wh",
        onHandQty: 25,
        reservedQty: 0,
        updatedAt: new Date(),
      },
    ],
    [
      "bal_exp_wh",
      {
        id: "bal_exp_wh",
        organizationId: "org_1",
        itemId: "item_expired_only",
        locationId: "loc_wh",
        onHandQty: 10,
        reservedQty: 0,
        updatedAt: new Date(),
      },
    ],
  ]);

  const stockLots = new Map<string, any>([
    [
      "lot_esp_early",
      {
        id: "lot_esp_early",
        organizationId: "org_1",
        itemId: "item_espresso",
        locationId: "loc_wh",
        lotNumber: "LOT-ESP-EARLY",
        batchCode: "B-101",
        manufacturedAt: pastDate(10),
        expiresAt: futureDate(14),
        onHandQty: 12,
        quarantinedQty: 0,
        initialQty: 12,
        consumedQty: 0,
        unitCostCents: 1500,
        createdAt: pastDate(10),
        updatedAt: pastDate(10),
      },
    ],
    [
      "lot_esp_late",
      {
        id: "lot_esp_late",
        organizationId: "org_1",
        itemId: "item_espresso",
        locationId: "loc_wh",
        lotNumber: "LOT-ESP-LATE",
        batchCode: "B-102",
        manufacturedAt: pastDate(2),
        expiresAt: futureDate(90),
        onHandQty: 18,
        quarantinedQty: 0,
        initialQty: 18,
        consumedQty: 0,
        unitCostCents: 1500,
        createdAt: pastDate(2),
        updatedAt: pastDate(2),
      },
    ],
    [
      "lot_oat_1",
      {
        id: "lot_oat_1",
        organizationId: "org_1",
        itemId: "item_oatmilk",
        locationId: "loc_wh",
        lotNumber: "LOT-OAT-01",
        batchCode: null,
        manufacturedAt: pastDate(5),
        expiresAt: null,
        onHandQty: 25,
        quarantinedQty: 0,
        initialQty: 25,
        consumedQty: 0,
        unitCostCents: 350,
        createdAt: pastDate(5),
        updatedAt: pastDate(5),
      },
    ],
    [
      "lot_exp_1",
      {
        id: "lot_exp_1",
        organizationId: "org_1",
        itemId: "item_expired_only",
        locationId: "loc_wh",
        lotNumber: "LOT-EXPIRED",
        batchCode: null,
        manufacturedAt: pastDate(30),
        expiresAt: pastDate(2),
        onHandQty: 10,
        quarantinedQty: 0,
        initialQty: 10,
        consumedQty: 0,
        unitCostCents: 100,
        createdAt: pastDate(30),
        updatedAt: pastDate(30),
      },
    ],
  ]);

  const stockMovements: any[] = [];
  const stockTransferRequests = new Map<string, any>();
  const stockTransferRequestLines = new Map<string, any>();
  const stockTransfers = new Map<string, any>();
  const stockTransferLines = new Map<string, any>();
  const mcpSecurityPolicies = new Map<string, any>();
  const mcpClientRules = new Map<string, any>();
  const mcpActionRecords = new Map<string, any>();
  const auditLogs: any[] = [];
  const restockNotifications: Array<{
    organizationId: string;
    locationId: string;
    itemIds: string[];
  }> = [];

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
      if (k === "organizationId_itemId_locationId" && v && typeof v === "object") {
        if (
          row.organizationId !== (v as any).organizationId ||
          row.itemId !== (v as any).itemId ||
          row.locationId !== (v as any).locationId
        ) {
          return false;
        }
        continue;
      }
      if (
        k === "organizationId_itemId_locationId_lotNumber" &&
        v &&
        typeof v === "object"
      ) {
        if (
          row.organizationId !== (v as any).organizationId ||
          row.itemId !== (v as any).itemId ||
          row.locationId !== (v as any).locationId ||
          row.lotNumber !== (v as any).lotNumber
        ) {
          return false;
        }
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
      } else if (v && typeof v === "object" && "decrement" in v) {
        copy[k] = Number(copy[k] ?? 0) - Number((v as any).decrement);
      } else if (v !== undefined) {
        copy[k] = v;
      }
    }
    copy.updatedAt = new Date();
    return copy;
  };

  const hydrateTransferRequest = (row: any, include?: any) => {
    if (!row) return null;
    const copy: any = { ...row };
    if (include?.fromLocation) {
      copy.fromLocation = locations.get(row.fromLocationId) ?? null;
    }
    if (include?.toLocation) {
      copy.toLocation = locations.get(row.toLocationId) ?? null;
    }
    if (include?.department) {
      copy.department = row.departmentId
        ? departments.get(row.departmentId) ?? null
        : null;
    }
    if (include?.lines) {
      copy.lines = Array.from(stockTransferRequestLines.values())
        .filter((l) => l.transferRequestId === row.id)
        .map((l) => ({
          ...l,
          ...(include.lines.include?.item ? { item: items.get(l.itemId) ?? null } : {}),
        }));
    }
    if (include?.transfers) {
      copy.transfers = Array.from(stockTransfers.values()).filter(
        (t) => t.transferRequestId === row.id,
      );
    }
    return copy;
  };

  const hydrateTransfer = (row: any, include?: any) => {
    if (!row) return null;
    const copy: any = { ...row };
    if (include?.organization) {
      copy.organization = organizations.get(row.organizationId) ?? null;
    }
    if (include?.transferRequest) {
      copy.transferRequest = row.transferRequestId
        ? stockTransferRequests.get(row.transferRequestId) ?? null
        : null;
    }
    if (include?.fromLocation) {
      copy.fromLocation = locations.get(row.fromLocationId) ?? null;
    }
    if (include?.toLocation) {
      copy.toLocation = locations.get(row.toLocationId) ?? null;
    }
    if (include?.lines) {
      copy.lines = Array.from(stockTransferLines.values())
        .filter((l) => l.transferId === row.id)
        .map((l) => ({
          ...l,
          ...(include.lines.include?.item ? { item: items.get(l.itemId) ?? null } : {}),
        }));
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
    location: {
      findFirst: async ({ where }: any) =>
        Array.from(locations.values()).find((l) => matchRow(l, where)) ?? null,
    },
    department: {
      findFirst: async ({ where }: any) =>
        Array.from(departments.values()).find((d) => matchRow(d, where)) ?? null,
    },
    item: {
      findMany: async ({ where }: any) =>
        Array.from(items.values()).filter((i) => matchRow(i, where)),
      findFirst: async ({ where }: any) =>
        Array.from(items.values()).find((i) => matchRow(i, where)) ?? null,
    },
    stockExpiryPolicy: {
      findUnique: async ({ where }: any) =>
        Array.from(expiryPolicies.values()).find((p) => matchRow(p, where)) ?? null,
      findFirst: async ({ where }: any) =>
        Array.from(expiryPolicies.values()).find((p) => matchRow(p, where)) ?? null,
    },
    stockBalance: {
      findUnique: async ({ where }: any) =>
        Array.from(stockBalances.values()).find((b) => matchRow(b, where)) ?? null,
      findMany: async ({ where }: any) =>
        Array.from(stockBalances.values()).filter((b) => matchRow(b, where)),
      upsert: async ({ where, create, update }: any) => {
        const existing = Array.from(stockBalances.values()).find((b) =>
          matchRow(b, where),
        );
        if (existing) {
          const upd = applyData(existing, update);
          stockBalances.set(existing.id, upd);
          return upd;
        }
        const rec = {
          id: nextId("bal"),
          onHandQty: 0,
          reservedQty: 0,
          ...create,
          updatedAt: new Date(),
        };
        stockBalances.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = stockBalances.get(where.id);
        const upd = applyData(cur, data);
        stockBalances.set(cur.id, upd);
        return upd;
      },
    },
    stockLot: {
      findMany: async ({ where, orderBy }: any) => {
        const list = Array.from(stockLots.values()).filter((l) => matchRow(l, where));
        if (orderBy) {
          list.sort((a, b) => {
            const ae = a.expiresAt ? a.expiresAt.getTime() : Number.MAX_SAFE_INTEGER;
            const be = b.expiresAt ? b.expiresAt.getTime() : Number.MAX_SAFE_INTEGER;
            if (ae !== be) return ae - be;
            return a.createdAt.getTime() - b.createdAt.getTime();
          });
        }
        return list;
      },
      findUnique: async ({ where }: any) =>
        Array.from(stockLots.values()).find((l) => matchRow(l, where)) ?? null,
      findFirst: async ({ where }: any) =>
        Array.from(stockLots.values()).find((l) => matchRow(l, where)) ?? null,
      upsert: async ({ where, create, update }: any) => {
        const existing = Array.from(stockLots.values()).find((l) =>
          matchRow(l, where),
        );
        if (existing) {
          const upd = applyData(existing, update);
          stockLots.set(existing.id, upd);
          return upd;
        }
        const rec = {
          id: nextId("lot"),
          onHandQty: 0,
          quarantinedQty: 0,
          initialQty: 0,
          consumedQty: 0,
          unitCostCents: 0,
          ...create,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        stockLots.set(rec.id, rec);
        return rec;
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("lot"),
          quarantinedQty: 0,
          consumedQty: 0,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        stockLots.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = stockLots.get(where.id);
        const upd = applyData(cur, data);
        stockLots.set(cur.id, upd);
        return upd;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, cur] of stockLots.entries()) {
          if (matchRow(cur, where)) {
            stockLots.set(id, applyData(cur, data));
            count++;
          }
        }
        return { count };
      },
    },
    stockExpiryAlert: {
      updateMany: async () => ({ count: 0 }),
    },
    stockMovement: {
      findMany: async ({ where, include }: any) =>
        stockMovements
          .filter((m) => matchRow(m, where))
          .map((m) => ({
            ...m,
            ...(include?.stockLot
              ? { stockLot: m.stockLotId ? stockLots.get(m.stockLotId) ?? null : null }
              : {}),
          })),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("mov"),
          ...data,
          createdAt: new Date(),
        };
        stockMovements.push(rec);
        return rec;
      },
    },
    stockTransferRequest: {
      findMany: async ({ where, include, take }: any) => {
        let rows = Array.from(stockTransferRequests.values())
          .filter((r) => matchRow(r, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        if (typeof take === "number") rows = rows.slice(0, take);
        return rows.map((r) => hydrateTransferRequest(r, include));
      },
      findFirst: async ({ where, include }: any) => {
        const found =
          Array.from(stockTransferRequests.values()).find((r) => matchRow(r, where)) ??
          null;
        return hydrateTransferRequest(found, include);
      },
      findFirstOrThrow: async ({ where, include }: any) => {
        const found = Array.from(stockTransferRequests.values()).find((r) =>
          matchRow(r, where),
        );
        if (!found) throw new Error("StockTransferRequest not found");
        return hydrateTransferRequest(found, include);
      },
      findUnique: async ({ where, include }: any) => {
        const found =
          Array.from(stockTransferRequests.values()).find((r) => matchRow(r, where)) ??
          null;
        return hydrateTransferRequest(found, include);
      },
      create: async ({ data, include }: any) => {
        const { lines, ...rest } = data;
        const duplicate = Array.from(stockTransferRequests.values()).find(
          (r) =>
            r.organizationId === rest.organizationId &&
            r.requestNumber === rest.requestNumber,
        );
        if (duplicate) {
          throw { code: "P2002" };
        }
        const rec = {
          id: nextId("trq"),
          departmentId: null,
          neededByAt: null,
          reason: null,
          notes: null,
          requestedByUserId: null,
          submittedByUserId: null,
          submittedAt: null,
          reviewedByUserId: null,
          reviewedAt: null,
          decisionNote: null,
          cancelledByUserId: null,
          cancelledAt: null,
          cancellationReason: null,
          convertedTransferId: null,
          ...rest,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        stockTransferRequests.set(rec.id, rec);
        if (lines?.create) {
          for (const line of lines.create) {
            const lRec = {
              id: nextId("trql"),
              transferRequestId: rec.id,
              approvedQty: null,
              notes: null,
              ...line,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            stockTransferRequestLines.set(lRec.id, lRec);
          }
        }
        return hydrateTransferRequest(rec, include);
      },
      update: async ({ where, data, include }: any) => {
        const cur = stockTransferRequests.get(where.id);
        const upd = applyData(cur, data);
        stockTransferRequests.set(cur.id, upd);
        return hydrateTransferRequest(upd, include);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, cur] of stockTransferRequests.entries()) {
          if (matchRow(cur, where)) {
            stockTransferRequests.set(id, applyData(cur, data));
            count++;
          }
        }
        return { count };
      },
    },
    stockTransferRequestLine: {
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, cur] of stockTransferRequestLines.entries()) {
          if (matchRow(cur, where)) {
            stockTransferRequestLines.delete(id);
            count++;
          }
        }
        return { count };
      },
      createMany: async ({ data }: any) => {
        let count = 0;
        for (const line of data) {
          const lRec = {
            id: nextId("trql"),
            approvedQty: null,
            notes: null,
            ...line,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          stockTransferRequestLines.set(lRec.id, lRec);
          count++;
        }
        return { count };
      },
      update: async ({ where, data }: any) => {
        const cur = stockTransferRequestLines.get(where.id);
        const upd = applyData(cur, data);
        stockTransferRequestLines.set(cur.id, upd);
        return upd;
      },
    },
    stockTransfer: {
      findMany: async ({ where, include, take }: any) => {
        let rows = Array.from(stockTransfers.values())
          .filter((r) => matchRow(r, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        if (typeof take === "number") rows = rows.slice(0, take);
        return rows.map((r) => hydrateTransfer(r, include));
      },
      findFirst: async ({ where, include }: any) => {
        const found =
          Array.from(stockTransfers.values()).find((r) => matchRow(r, where)) ?? null;
        return hydrateTransfer(found, include);
      },
      findFirstOrThrow: async ({ where, include }: any) => {
        const found = Array.from(stockTransfers.values()).find((r) =>
          matchRow(r, where),
        );
        if (!found) throw new Error("StockTransfer not found");
        return hydrateTransfer(found, include);
      },
      findUnique: async ({ where, include }: any) => {
        const found =
          Array.from(stockTransfers.values()).find((r) => matchRow(r, where)) ?? null;
        return hydrateTransfer(found, include);
      },
      create: async ({ data, include }: any) => {
        const { lines, ...rest } = data;
        const duplicate = Array.from(stockTransfers.values()).find(
          (r) =>
            r.organizationId === rest.organizationId &&
            r.transferNumber === rest.transferNumber,
        );
        if (duplicate) {
          throw { code: "P2002" };
        }
        const rec = {
          id: nextId("trf"),
          transferRequestId: null,
          priority: TransferPriority.NORMAL,
          isStockReserved: false,
          reservedAt: null,
          notes: null,
          packingNotes: null,
          carrierName: null,
          vehicleNumber: null,
          trackingNumber: null,
          sealNumber: null,
          packageCount: null,
          totalWeightKg: null,
          dispatchedByUserId: null,
          dispatchedAt: null,
          receivedByUserId: null,
          receivedAt: null,
          closedAt: null,
          cancelledByUserId: null,
          cancelledAt: null,
          cancellationReason: null,
          ...rest,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        stockTransfers.set(rec.id, rec);
        if (lines?.create) {
          for (const line of lines.create) {
            const lRec = {
              id: nextId("trfl"),
              transferId: rec.id,
              requestedQty: null,
              approvedQty: 0,
              reservedQty: 0,
              dispatchedQty: 0,
              receivedQty: 0,
              damagedOrLostQty: 0,
              varianceReason: TransferVarianceReason.NONE,
              varianceNotes: null,
              ...line,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            stockTransferLines.set(lRec.id, lRec);
          }
        }
        return hydrateTransfer(rec, include);
      },
      update: async ({ where, data, include }: any) => {
        const cur = stockTransfers.get(where.id);
        const upd = applyData(cur, data);
        stockTransfers.set(cur.id, upd);
        return hydrateTransfer(upd, include);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, cur] of stockTransfers.entries()) {
          if (matchRow(cur, where)) {
            stockTransfers.set(id, applyData(cur, data));
            count++;
          }
        }
        return { count };
      },
    },
    stockTransferLine: {
      update: async ({ where, data }: any) => {
        const cur = stockTransferLines.get(where.id);
        const upd = applyData(cur, data);
        stockTransferLines.set(cur.id, upd);
        return upd;
      },
    },
    shiftAttendancePolicy: { findUnique: async () => null },
    staffAttendanceLog: { findMany: async () => [] },
    workItem: { findMany: async () => [] },
    shiftSwapRequest: { findMany: async () => [] },
    shiftHandover: { findMany: async () => [] },
    mcpSecurityPolicy: {
      findUnique: async ({ where }: any) =>
        Array.from(mcpSecurityPolicies.values()).find((r) => matchRow(r, where)) ??
        null,
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("mcpol"),
          deniedTools: [],
          highRiskTools: [],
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
      findMany: async () => [],
      findFirst: async () => null,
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
          previewSummary: null,
          resultSummary: null,
          rollbackStrategy: null,
          errorMessage: null,
          parentActionId: null,
          undoneByActionId: null,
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
    stockBalances,
    stockLots,
    stockMovements,
    stockTransferRequests,
    stockTransferRequestLines,
    stockTransfers,
    stockTransferLines,
    mcpActionRecords,
    auditLogs,
    restockNotifications,
  };
}

describe("Inter-Location Transfers, Transfer Requests, Reservations & Packing Lists E2E", () => {
  const store = createInMemoryInventoryTransferStore();
  let app: NestFastifyApplication;
  let baseUrl = "";

  const ownerHeaders = {
    authorization: "Bearer tok_owner_1",
    "x-organization-id": "org_1",
  };
  const mgrHeaders = {
    authorization: "Bearer tok_manager_1",
    "x-organization-id": "org_1",
  };
  const memberHeaders = {
    authorization: "Bearer tok_member_1",
    "x-organization-id": "org_1",
  };
  const org2Headers = {
    authorization: "Bearer tok_manager_2",
    "x-organization-id": "org_2",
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
      controllers: [
        InventoryController,
        ManagerApprovalsController,
        McpController,
      ],
      providers: [
        { provide: PrismaService, useValue: store },
        {
          provide: RedisService,
          useValue: {
            isAvailable: () => false,
            getJson: async () => null,
            setJson: async () => undefined,
          },
        },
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
        {
          provide: TemporalService,
          useValue: {
            notifyInventoryRestocked: async (
              organizationId: string,
              locationId: string,
              itemIds: string[],
            ) => {
              store.restockNotifications.push({
                organizationId,
                locationId,
                itemIds,
              });
            },
          },
        },
        { provide: ShiftSchedulingService, useValue: {} },
        { provide: AvailabilityService, useValue: {} },
        { provide: WorkItemsService, useValue: {} },
        { provide: OrderPlanningService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: ProductionEngineeringService, useValue: {} },
        { provide: ProductionService, useValue: {} },
        { provide: ProductionExecutionService, useValue: {} },
        { provide: StaffJobsService, useValue: {} },
        { provide: FulfillmentNotificationsService, useValue: {} },
        PatService,
        OAuthClientsService,
        OAuthProviderService,
        InventoryService,
        ManagerApprovalsService,
        McpPolicyService,
        McpToolsService,
        McpService,
        { provide: APP_GUARD, useClass: UnifiedAuthGuard },
        { provide: APP_FILTER, useClass: EnterpriseExceptionFilter },
      ],
    })
    class InventoryTransferTestModule {}

    app = await NestFactory.create<NestFastifyApplication>(
      InventoryTransferTestModule,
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
    const buffer = Buffer.from(await res.arrayBuffer());
    const text = buffer.toString("utf8");
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return {
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      buffer,
      text,
      json,
    };
  }

  let primaryTransferId = "";

  it("1. Creates & updates DRAFT transfer requests, submits, and enforces manager RBAC on approval", async () => {
    // Member can create a DRAFT transfer request
    const createRes = await req("/api/v1/inventory/transfer-requests", {
      method: "POST",
      headers: memberHeaders,
      body: JSON.stringify({
        requestNumber: "TRQ-2026-001",
        fromLocationId: "loc_wh",
        toLocationId: "loc_store",
        departmentId: "dept_retail",
        priority: TransferPriority.HIGH,
        reason: "Weekend store replenishment",
        notes: "Handle espresso gently",
        lines: [
          { itemId: "item_espresso", requestedQty: 10 },
          { itemId: "item_oatmilk", requestedQty: 5 },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.json.status, StockTransferRequestStatus.DRAFT);
    const reqId = createRes.json.id;

    // Update DRAFT lines before submission
    const patchRes = await req(`/api/v1/inventory/transfer-requests/${reqId}`, {
      method: "PATCH",
      headers: memberHeaders,
      body: JSON.stringify({
        lines: [
          { itemId: "item_espresso", requestedQty: 15 },
          { itemId: "item_oatmilk", requestedQty: 8 },
        ],
      }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.lines.length, 2);

    // Submit to manager inbox
    const submitRes = await req(
      `/api/v1/inventory/transfer-requests/${reqId}/submit`,
      { method: "POST", headers: memberHeaders },
    );
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.json.status, StockTransferRequestStatus.SUBMITTED);

    // Inspect request details with live source availability
    const detailRes = await req(`/api/v1/inventory/transfer-requests/${reqId}`, {
      headers: memberHeaders,
    });
    assert.equal(detailRes.status, 200);
    const espLine = detailRes.json.lines.find((l: any) => l.itemId === "item_espresso");
    assert.equal(espLine.sourceOnHandQty, 30);
    assert.equal(espLine.sourceReservedQty, 0);
    assert.equal(espLine.sourceAvailableQty, 30);

    // Member lacks inventory:approveTransfer -> blocked with 403
    const memberApproveRes = await req(
      `/api/v1/inventory/transfer-requests/${reqId}/approve`,
      { method: "POST", headers: memberHeaders, body: JSON.stringify({}) },
    );
    assert.equal(memberApproveRes.status, 403);

    // Manager sees TRANSFER_REQUEST in unified approval inbox filtered by location & department
    const inboxRes = await req(
      "/api/v1/manager-approvals?entityType=TRANSFER_REQUEST&locationId=loc_store&departmentId=dept_retail",
      { headers: mgrHeaders },
    );
    assert.equal(inboxRes.status, 200);
    assert.equal(inboxRes.json.summary.byType.TRANSFER_REQUEST, 1);
    assert.equal(inboxRes.json.items[0].entityId, reqId);
    assert.equal(inboxRes.json.items[0].entityType, "TRANSFER_REQUEST");

    // Member attempting batch-decide on TRANSFER_REQUEST gets 403
    const memberBatchRes = await req("/api/v1/manager-approvals/batch-decide", {
      method: "POST",
      headers: memberHeaders,
      body: JSON.stringify({
        decisions: [
          {
            entityType: "TRANSFER_REQUEST",
            entityId: reqId,
            decision: "APPROVE",
          },
        ],
      }),
    });
    assert.equal(memberBatchRes.status, 403);

    // Manager batch-approves via Manager Approval Inbox with partial line approval on oat milk (8 -> 6)
    const batchRes = await req("/api/v1/manager-approvals/batch-decide", {
      method: "POST",
      headers: mgrHeaders,
      body: JSON.stringify({
        decisions: [
          {
            entityType: "TRANSFER_REQUEST",
            entityId: reqId,
            decision: "APPROVE",
            note: "Approved via unified inbox",
            transferNotes: "Priority cold van",
            lineApprovals: [{ itemId: "item_oatmilk", approvedQty: 6 }],
          },
        ],
      }),
    });
    assert.equal(batchRes.status, 201);
    assert.equal(batchRes.json.succeeded, 1);

    const convertedReq = store.stockTransferRequests.get(reqId);
    assert.equal(convertedReq.status, StockTransferRequestStatus.CONVERTED);
    assert.ok(convertedReq.convertedTransferId);
    primaryTransferId = convertedReq.convertedTransferId;

    const transfer = store.stockTransfers.get(primaryTransferId);
    assert.equal(transfer.status, StockTransferStatus.DRAFT);
    assert.equal(transfer.isStockReserved, true);

    // Verify source StockBalance.reservedQty was atomically incremented
    const espBal = store.stockBalances.get("bal_esp_wh");
    const oatBal = store.stockBalances.get("bal_oat_wh");
    assert.equal(espBal.reservedQty, 15);
    assert.equal(oatBal.reservedQty, 6);
  });

  it("2. Blocks approval when available or non-expired stock is insufficient", async () => {
    // Requesting 20 Espresso (only 15 unreserved remain out of 30)
    const overReq = await req("/api/v1/inventory/transfer-requests", {
      method: "POST",
      headers: memberHeaders,
      body: JSON.stringify({
        fromLocationId: "loc_wh",
        toLocationId: "loc_store",
        submitImmediately: true,
        lines: [{ itemId: "item_espresso", requestedQty: 20 }],
      }),
    });
    assert.equal(overReq.status, 201);

    const failOver = await req(
      `/api/v1/inventory/transfer-requests/${overReq.json.id}/approve`,
      { method: "POST", headers: mgrHeaders, body: JSON.stringify({}) },
    );
    assert.equal(failOver.status, 400);
    assert.match(failOver.json.message, /Insufficient available stock/i);

    // Requesting expired-only stock under BLOCK_EXPIRED fails approval
    const expReq = await req("/api/v1/inventory/transfer-requests", {
      method: "POST",
      headers: memberHeaders,
      body: JSON.stringify({
        fromLocationId: "loc_wh",
        toLocationId: "loc_store",
        submitImmediately: true,
        lines: [{ itemId: "item_expired_only", requestedQty: 2 }],
      }),
    });
    assert.equal(expReq.status, 201);

    const failExp = await req(
      `/api/v1/inventory/transfer-requests/${expReq.json.id}/approve`,
      { method: "POST", headers: mgrHeaders, body: JSON.stringify({}) },
    );
    assert.equal(failExp.status, 400);
    assert.match(failExp.json.message, /expired/i);

    // Reject one and cancel one cleanly
    const rejRes = await req(
      `/api/v1/inventory/transfer-requests/${overReq.json.id}/reject`,
      {
        method: "POST",
        headers: mgrHeaders,
        body: JSON.stringify({ decisionNote: "Not enough unreserved stock" }),
      },
    );
    assert.equal(rejRes.status, 201);
    assert.equal(rejRes.json.status, StockTransferRequestStatus.REJECTED);

    const cancelReqRes = await req(
      `/api/v1/inventory/transfer-requests/${expReq.json.id}/cancel`,
      {
        method: "POST",
        headers: memberHeaders,
        body: JSON.stringify({ reason: "Expired stock write-off pending" }),
      },
    );
    assert.equal(cancelReqRes.status, 201);
    assert.equal(cancelReqRes.json.status, StockTransferRequestStatus.CANCELLED);
  });

  it("3. Generates pre-dispatch & post-dispatch packing list JSON, printable PDF, and formula-safe CSV", async () => {
    // Pre-dispatch packing list suggests FEFO lots (LOT-ESP-EARLY first)
    const preManifest = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/packing-list`,
      { headers: memberHeaders },
    );
    assert.equal(preManifest.status, 200);
    assert.equal(preManifest.json.fromLocation.addressLine1, "Plot 12 Industrial Area");
    assert.equal(preManifest.json.toLocation.addressLine1, "45 Ring Road");
    const espManifestLine = preManifest.json.lines.find(
      (l: any) => l.sku === "ESP-1KG",
    );
    assert.equal(espManifestLine.approvedQty, 15);
    assert.equal(espManifestLine.lots[0].lotNumber, "LOT-ESP-EARLY");
    assert.equal(espManifestLine.lots[0].source, "SUGGESTED");
    assert.equal(espManifestLine.lots[0].quantity, 12);
    assert.equal(espManifestLine.lots[1].lotNumber, "LOT-ESP-LATE");
    assert.equal(espManifestLine.lots[1].quantity, 3);

    // Download Printable PDF
    const pdfRes = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/packing-list/download?format=pdf`,
      { headers: memberHeaders },
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers["content-type"], "application/pdf");
    assert.match(
      pdfRes.headers["content-disposition"] ?? "",
      /^attachment; filename="packing-list-TRF-.*\.pdf"$/,
    );
    assert.equal(pdfRes.headers["x-content-type-options"], "nosniff");
    assert.equal(pdfRes.headers["cache-control"], "private, no-store");
    assert.ok(pdfRes.text.startsWith("%PDF-1.4"));
    assert.ok(pdfRes.text.trimEnd().endsWith("%%EOF"));

    // Download Formula-Safe CSV (neutralizing `=HYPERLINK(...)` on item_oatmilk)
    const csvRes = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/packing-list/download?format=csv`,
      { headers: memberHeaders },
    );
    assert.equal(csvRes.status, 200);
    assert.equal(csvRes.headers["content-type"], "text/csv; charset=utf-8");
    assert.match(
      csvRes.headers["content-disposition"] ?? "",
      /^attachment; filename="packing-list-TRF-.*\.csv"$/,
    );
    assert.ok(csvRes.text.includes("Transfer Number,Request Number"));
    assert.ok(csvRes.text.includes("'=HYPERLINK("));
    assert.ok(
      store.auditLogs.some(
        (a) =>
          a.action === "inventory.transfer.packing_list_downloaded" &&
          a.resourceId === primaryTransferId,
      ),
    );
  });

  it("4. Supports partial dispatch, explicit lotAllocations, partial receive, and variance resolution", async () => {
    // Shipment 1: Partial dispatch 10 of 15 Espresso explicitly from LOT-ESP-LATE + 6 Oat Milk
    const dispatch1 = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/dispatch`,
      {
        method: "POST",
        headers: memberHeaders,
        body: JSON.stringify({
          carrierName: "Scace Cold Fleet",
          vehicleNumber: "KDM-402B",
          trackingNumber: "TRK-9910",
          sealNumber: "SEAL-551",
          packageCount: 2,
          totalWeightKg: 21.5,
          packingNotes: "Chilled crate #2",
          lines: [
            {
              itemId: "item_espresso",
              dispatchQty: 10,
              lotAllocations: [{ stockLotId: "lot_esp_late", quantity: 10 }],
            },
            { itemId: "item_oatmilk", dispatchQty: 6 },
          ],
        }),
      },
    );
    assert.equal(dispatch1.status, 201);
    assert.equal(dispatch1.json.status, StockTransferStatus.PARTIALLY_DISPATCHED);
    assert.equal(store.stockLots.get("lot_esp_late").onHandQty, 8);
    assert.equal(store.stockBalances.get("bal_esp_wh").onHandQty, 20);
    assert.equal(store.stockBalances.get("bal_esp_wh").reservedQty, 5);
    assert.equal(store.stockBalances.get("bal_oat_wh").reservedQty, 0);

    // Packing list after shipment 1 reflects ALLOCATED LOT-ESP-LATE (10) + SUGGESTED LOT-ESP-EARLY (5)
    const midManifest = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/packing-list`,
      { headers: memberHeaders },
    );
    assert.equal(midManifest.status, 200);
    assert.equal(midManifest.json.transfer.carrierName, "Scace Cold Fleet");
    const espMid = midManifest.json.lines.find((l: any) => l.sku === "ESP-1KG");
    assert.equal(espMid.dispatchedQty, 10);
    assert.equal(espMid.remainingToDispatchQty, 5);
    assert.ok(
      espMid.lots.some(
        (l: any) => l.lotNumber === "LOT-ESP-LATE" && l.source === "ALLOCATED" && l.quantity === 10,
      ),
    );

    // Receive Shipment 1 partially (8 good + 1 damaged in transit on Espresso, 6 good Oat Milk) while remaining 5 Espresso still undispatched
    const recv1 = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/receive`,
      {
        method: "POST",
        headers: memberHeaders,
        body: JSON.stringify({
          lines: [
            {
              itemId: "item_espresso",
              receivedGoodQty: 8,
              damagedQty: 1,
              varianceReason: TransferVarianceReason.DAMAGED_IN_TRANSIT,
              varianceNotes: "1 bag punctured during loading",
            },
            { itemId: "item_oatmilk", receivedGoodQty: 6 },
          ],
        }),
      },
    );
    assert.equal(recv1.status, 201);
    assert.equal(recv1.json.status, StockTransferStatus.PARTIALLY_DISPATCHED);
    assert.ok(store.restockNotifications.length >= 1);

    // Shipment 2: Dispatch remaining 3 out of 5 Espresso and closeRemainingReservation=true (releases 2 reserved)
    const dispatch2 = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/dispatch`,
      {
        method: "POST",
        headers: memberHeaders,
        body: JSON.stringify({
          closeRemainingReservation: true,
          lines: [{ itemId: "item_espresso", dispatchQty: 3 }],
        }),
      },
    );
    assert.equal(dispatch2.status, 201);
    assert.equal(dispatch2.json.status, StockTransferStatus.PARTIALLY_RECEIVED);
    // Remaining reservation on Espresso released (5 -> 2 reserved released -> 0!)
    assert.equal(store.stockBalances.get("bal_esp_wh").reservedQty, 0);

    // Receive final 3 good + closeWithVariance=true to close out 1 unreceived in-transit unit -> RECEIVED_WITH_VARIANCE
    const recv2 = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/receive`,
      {
        method: "POST",
        headers: memberHeaders,
        body: JSON.stringify({
          closeWithVariance: true,
          lines: [
            {
              itemId: "item_espresso",
              receivedGoodQty: 3,
              varianceReason: TransferVarianceReason.SHORT_SHIPPED,
              varianceNotes: "Short-closed after final count",
            },
          ],
        }),
      },
    );
    assert.equal(recv2.status, 201);
    assert.equal(recv2.json.status, StockTransferStatus.RECEIVED_WITH_VARIANCE);

    const destEspBal = Array.from(store.stockBalances.values()).find(
      (b) => b.locationId === "loc_store" && b.itemId === "item_espresso",
    );
    assert.equal(destEspBal.onHandQty, 11); // 8 + 3 good received
  });

  it("5. Restores reserved stock & unreceived in-transit stock/lots when cancelling a transfer", async () => {
    const beforeWhOatBal = store.stockBalances.get("bal_oat_wh").onHandQty;

    // Create direct reserved transfer of 4 Oat Milk, dispatch 4, then cancel before receipt
    const directRes = await req("/api/v1/inventory/transfers", {
      method: "POST",
      headers: memberHeaders,
      body: JSON.stringify({
        fromLocationId: "loc_wh",
        toLocationId: "loc_store",
        reserveStock: true,
        lines: [{ itemId: "item_oatmilk", quantity: 4 }],
      }),
    });
    assert.equal(directRes.status, 201);
    const cancelTrfId = directRes.json.id;
    assert.equal(store.stockBalances.get("bal_oat_wh").reservedQty, 4);

    // Dispatch all 4
    const dispRes = await req(
      `/api/v1/inventory/transfers/${cancelTrfId}/dispatch`,
      { method: "POST", headers: memberHeaders, body: JSON.stringify({}) },
    );
    assert.equal(dispRes.status, 201);
    assert.equal(dispRes.json.status, StockTransferStatus.IN_TRANSIT);
    assert.equal(store.stockBalances.get("bal_oat_wh").onHandQty, beforeWhOatBal - 4);
    assert.equal(store.stockBalances.get("bal_oat_wh").reservedQty, 0);

    // Cancel in-transit transfer -> restores 4 units to source balance & lot
    const cancelRes = await req(
      `/api/v1/inventory/transfers/${cancelTrfId}/cancel`,
      {
        method: "POST",
        headers: memberHeaders,
        body: JSON.stringify({ reason: "Van breakdown returned stock to warehouse" }),
      },
    );
    assert.equal(cancelRes.status, 201);
    assert.equal(cancelRes.json.status, StockTransferStatus.CANCELLED);
    assert.equal(store.stockBalances.get("bal_oat_wh").onHandQty, beforeWhOatBal);
    assert.equal(store.stockLots.get("lot_oat_1").onHandQty, beforeWhOatBal);
  });

  it("6. Exposes INVENTORY_TRANSFERS MCP tools with undoable draft/submit and org isolation", async () => {
    const policyRes = await req("/api/v1/mcp/policy", {
      method: "PUT",
      headers: ownerHeaders,
      body: JSON.stringify({
        defaultExecutionMode: McpExecutionMode.DIRECT_ALLOWED,
        allowServicePrincipalDirectExecute: false,
      }),
    });
    assert.equal(policyRes.status, 200);

    // Member lacks inventory:approveTransfer -> cannot invoke inventory_review_transfer_request via MCP
    const memberMcpDenied = await req(
      "/api/v1/mcp/tools/inventory_review_transfer_request/call",
      {
        method: "POST",
        headers: memberHeaders,
        body: JSON.stringify({
          mode: "DIRECT",
          arguments: {
            requestId: "req_placeholder",
            decision: "APPROVE",
          },
        }),
      },
    );
    assert.equal(memberMcpDenied.status, 403);

    // Manager creates transfer request via MCP (DIRECT)
    const mcpCreate = await req(
      "/api/v1/mcp/tools/inventory_create_transfer_request/call",
      {
        method: "POST",
        headers: mgrHeaders,
        body: JSON.stringify({
          mode: "DIRECT",
          arguments: {
            fromLocationId: "loc_wh",
            toLocationId: "loc_store",
            priority: "URGENT",
            submitImmediately: false,
            lines: [{ itemId: "item_oatmilk", requestedQty: 3 }],
          },
        }),
      },
    );
    assert.equal(mcpCreate.status, 201);
    assert.equal(mcpCreate.json.outcome, "EXECUTED");
    const mcpReqId = mcpCreate.json.result.id;
    const mcpCreateActionId = mcpCreate.json.action.id;

    // MCP submit transfer request
    const mcpSubmit = await req(
      "/api/v1/mcp/tools/inventory_submit_transfer_request/call",
      {
        method: "POST",
        headers: mgrHeaders,
        body: JSON.stringify({
          mode: "DIRECT",
          arguments: { requestId: mcpReqId },
        }),
      },
    );
    assert.equal(mcpSubmit.status, 201);
    assert.equal(
      store.stockTransferRequests.get(mcpReqId).status,
      StockTransferRequestStatus.SUBMITTED,
    );

    // Undo submit -> reverts request back to DRAFT
    const undoSubmit = await req(`/api/v1/mcp/actions/${mcpSubmit.json.action.id}/undo`, {
      method: "POST",
      headers: mgrHeaders,
      body: JSON.stringify({ reason: "Edit quantity first" }),
    });
    assert.equal(undoSubmit.status, 201);
    assert.equal(
      store.stockTransferRequests.get(mcpReqId).status,
      StockTransferRequestStatus.DRAFT,
    );

    // Undo create -> cancels created request
    const undoCreate = await req(`/api/v1/mcp/actions/${mcpCreateActionId}/undo`, {
      method: "POST",
      headers: mgrHeaders,
      body: JSON.stringify({ reason: "No longer needed" }),
    });
    assert.equal(undoCreate.status, 201);
    assert.equal(
      store.stockTransferRequests.get(mcpReqId).status,
      StockTransferRequestStatus.CANCELLED,
    );

    // MCP read packing list returns download URLs
    const mcpPacking = await req(
      "/api/v1/mcp/tools/inventory_get_packing_list/call",
      {
        method: "POST",
        headers: mgrHeaders,
        body: JSON.stringify({
          arguments: { transferId: primaryTransferId },
        }),
      },
    );
    assert.equal(mcpPacking.status, 201);
    assert.equal(
      mcpPacking.json.result.downloadUrls.pdf,
      `/api/v1/inventory/transfers/${primaryTransferId}/packing-list/download?format=pdf`,
    );

    // Cross-organization isolation check: org_2 manager cannot access org_1 transfer or packing list
    const crossGet = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}`,
      { headers: org2Headers },
    );
    assert.equal(crossGet.status, 404);

    const crossPdf = await req(
      `/api/v1/inventory/transfers/${primaryTransferId}/packing-list/download?format=pdf`,
      { headers: org2Headers },
    );
    assert.equal(crossPdf.status, 404);
  });
});
