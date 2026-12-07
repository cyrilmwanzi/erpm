import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import {
  BomIssueMethod,
  BomStatus,
  CapacityReservationStatus,
  CustomerAccountStatus,
  CustomerStatus,
  CustomerType,
  DeliveryMode,
  DeliveryStage,
  FulfillmentStatus,
  FulfillmentType,
  ItemStatus,
  ItemType,
  ItemVariantKind,
  LocationStatus,
  LocationType,
  LotAllocationStrategy,
  NotificationEventType,
  OrderChannel,
  OrderPlanningStatus,
  OrderStatus,
  OrderType,
  PriceBookDirection,
  ProductionBatchStatus,
  ProductionOperationStatus,
  ProductionPriority,
  ProductionQcCheckpointStatus,
  ProductionQcStatus,
  RoutingStatus,
  StaffJobStatus,
  StaffShiftStatus,
  StaffStatus,
  SubAssemblyStrategy,
  TimeOffStatus,
  WorkItemStatus,
  withOrganizationIsolation,
  type PrismaClient,
} from "@scace/db";
import { auth } from "../auth/auth.config.js";
import { OAuthClientsService } from "../auth/oauth-clients.service.js";
import { OAuthProviderService } from "../auth/oauth-provider.service.js";
import { PatService } from "../auth/pat.service.js";
import { getResolvedPermissionsForRole } from "../auth/permissions.js";
import { UnifiedAuthGuard } from "../auth/unified-auth.guard.js";
import { CrmConnectionService } from "../crm/crm-connection.service.js";
import { CustomerMatesClient } from "../crm/customermates.client.js";
import { CustomerAuthController } from "../customer-auth/customer-auth.controller.js";
import {
  CustomerAuthGuard,
  CustomerContextInterceptor,
} from "../customer-auth/customer-auth.guard.js";
import { CustomerAuthService } from "../customer-auth/customer-auth.service.js";
import { signCustomerAccessJwt } from "../customer-auth/customer-auth.utils.js";
import { CustomerPortalController } from "../customer-auth/customer-portal.controller.js";
import { CustomerPortalService } from "../customer-auth/customer-portal.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { FulfillmentNotificationsService } from "../fulfillments/fulfillment-notifications.service.js";
import { StaffJobsService } from "../fulfillments/staff-jobs.service.js";
import { InventoryService } from "../locations/inventory.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { EnterpriseExceptionFilter } from "../observability/enterprise-exception.filter.js";
import { SentryService } from "../observability/sentry.service.js";
import { PricingEngineService } from "../pricing/pricing-engine.service.js";
import { ProductionEngineeringService } from "../production/engineering.service.js";
import { ProductionExecutionService } from "../production/production-execution.service.js";
import { ProductionService } from "../production/production.service.js";
import { RedisService } from "../redis/redis.service.js";
import { AttachmentsService } from "../storage/attachments.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import { OrderPlanningController } from "./order-planning.controller.js";
import { OrderPlanningService } from "./order-planning.service.js";

function createInMemoryPlanningStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const futureDay = new Date(Date.now() + 3 * 86_400_000);
  futureDay.setUTCHours(10, 0, 0, 0);
  const slot1Start = new Date(futureDay.getTime());
  const slot1End = new Date(slot1Start.getTime() + 60 * 60_000);
  const slot2Start = new Date(slot1Start.getTime() + 60 * 60_000);
  const slot2End = new Date(slot2Start.getTime() + 60 * 60_000);
  const shiftStart = new Date(slot1Start.getTime() - 2 * 3_600_000);
  const shiftEnd = new Date(shiftStart.getTime() + 8 * 3_600_000);

  const organizations = new Map<string, any>([
    ["org_1", { id: "org_1", name: "Artisan Works", slug: "artisan-works" }],
    ["org_2", { id: "org_2", name: "Other Studio", slug: "other-studio" }],
  ]);

  const organizationSettings = new Map<string, any>([
    ["set_1", { id: "set_1", organizationId: "org_1", defaultCurrency: "USD" }],
  ]);

  const users = new Map<string, any>([
    [
      "user_owner",
      { id: "user_owner", email: "owner@artisan.test", name: "Owner", emailVerified: true, role: "admin" },
    ],
    [
      "user_viewer",
      { id: "user_viewer", email: "viewer@artisan.test", name: "Viewer", emailVerified: true, role: "user" },
    ],
  ]);

  const members = new Map<string, any>([
    [
      "mem_owner",
      {
        id: "mem_owner",
        organizationId: "org_1",
        userId: "user_owner",
        role: "owner",
        permissions: getResolvedPermissionsForRole("owner"),
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "mem_viewer",
      {
        id: "mem_viewer",
        organizationId: "org_1",
        userId: "user_viewer",
        role: "viewer",
        permissions: getResolvedPermissionsForRole("viewer"),
        createdAt: new Date("2026-01-02T00:00:00Z"),
      },
    ],
  ]);

  const sessions = new Map<string, any>([
    [
      "sess_owner",
      {
        id: "sess_owner",
        token: "tok_owner",
        userId: "user_owner",
        activeOrganizationId: "org_1",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
    [
      "sess_viewer",
      {
        id: "sess_viewer",
        token: "tok_viewer",
        userId: "user_viewer",
        activeOrganizationId: "org_1",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
  ]);

  const locations = new Map<string, any>([
    [
      "loc_1",
      {
        id: "loc_1",
        organizationId: "org_1",
        code: "MAIN-WK",
        name: "Main Workshop",
        type: LocationType.WAREHOUSE,
        status: LocationStatus.ACTIVE,
        isDefault: true,
      },
    ],
  ]);

  const customers = new Map<string, any>([
    [
      "cust_1",
      {
        id: "cust_1",
        organizationId: "org_1",
        code: "CUS-001",
        type: CustomerType.BUSINESS,
        status: CustomerStatus.ACTIVE,
        name: "Bluebell Boutique",
        companyName: "Bluebell Co",
        email: "buyer@bluebell.test",
        phone: "+15550001111",
        currency: "USD",
        customerSegment: "RETAIL",
        shippingAddressLine1: "42 Market St",
        shippingCity: "Portland",
        shippingState: "OR",
        shippingPostalCode: "97205",
        shippingCountry: "US",
      },
    ],
    [
      "cust_2",
      {
        id: "cust_2",
        organizationId: "org_1",
        code: "CUS-002",
        type: CustomerType.INDIVIDUAL,
        status: CustomerStatus.ACTIVE,
        name: "Other Portal Customer",
        email: "other@portal.test",
        phone: "+15550002222",
        currency: "USD",
      },
    ],
  ]);

  const customerAccounts = new Map<string, any>([
    [
      "ca_1",
      {
        id: "ca_1",
        organizationId: "org_1",
        customerId: "cust_1",
        email: "buyer@bluebell.test",
        phone: "+15550001111",
        emailVerified: true,
        phoneVerified: true,
        status: CustomerAccountStatus.ACTIVE,
        tokenVersion: 1,
        lockedUntil: null,
      },
    ],
    [
      "ca_2",
      {
        id: "ca_2",
        organizationId: "org_1",
        customerId: "cust_2",
        email: "other@portal.test",
        phone: "+15550002222",
        emailVerified: true,
        phoneVerified: true,
        status: CustomerAccountStatus.ACTIVE,
        tokenVersion: 1,
        lockedUntil: null,
      },
    ],
  ]);

  const customerSessions = new Map<string, any>([
    [
      "csess_1",
      {
        id: "csess_1",
        organizationId: "org_1",
        customerAccountId: "ca_1",
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
    [
      "csess_2",
      {
        id: "csess_2",
        organizationId: "org_1",
        customerAccountId: "ca_2",
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ],
  ]);

  const items = new Map<string, any>([
    [
      "item_in_stock",
      {
        id: "item_in_stock",
        organizationId: "org_1",
        sku: "MUG-CLASSIC",
        name: "Classic Ceramic Mug",
        itemType: ItemType.SELLABLE,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        unitOfMeasure: "unit",
        salePriceCents: 1500,
        costPriceCents: 500,
        currency: "USD",
        trackInventory: true,
        trackExpiry: false,
        allowNegativeStock: false,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        isBundle: false,
      },
    ],
    [
      "item_preorder",
      {
        id: "item_preorder",
        organizationId: "org_1",
        sku: "BESPOKE-LAMP",
        name: "Handcrafted Brass Lamp",
        itemType: ItemType.SELLABLE,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        unitOfMeasure: "unit",
        salePriceCents: 12000,
        costPriceCents: 4500,
        currency: "USD",
        trackInventory: true,
        trackExpiry: false,
        allowNegativeStock: false,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        isBundle: false,
      },
    ],
    [
      "item_custom_engrave",
      {
        id: "item_custom_engrave",
        organizationId: "org_1",
        sku: "CUSTOM-PLAQUE",
        name: "Custom Engraved Plaque",
        itemType: ItemType.SELLABLE,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        unitOfMeasure: "unit",
        salePriceCents: 8500,
        costPriceCents: 2500,
        currency: "USD",
        trackInventory: true,
        trackExpiry: false,
        allowNegativeStock: false,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        isBundle: false,
      },
    ],
    [
      "item_raw_brass",
      {
        id: "item_raw_brass",
        organizationId: "org_1",
        sku: "RAW-BRASS-ROD",
        name: "Brass Rod Component",
        itemType: ItemType.RAW_MATERIAL,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        unitOfMeasure: "rod",
        salePriceCents: 0,
        costPriceCents: 1000,
        currency: "USD",
        trackInventory: true,
        trackExpiry: false,
        allowNegativeStock: false,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        isBundle: false,
      },
    ],
    [
      "item_raw_wood",
      {
        id: "item_raw_wood",
        organizationId: "org_1",
        sku: "RAW-OAK-BOARD",
        name: "Oak Plaque Blank",
        itemType: ItemType.RAW_MATERIAL,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        unitOfMeasure: "board",
        salePriceCents: 0,
        costPriceCents: 800,
        currency: "USD",
        trackInventory: true,
        trackExpiry: false,
        allowNegativeStock: false,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        isBundle: false,
      },
    ],
  ]);

  const stockBalances = new Map<string, any>([
    [
      "sb_mug",
      {
        id: "sb_mug",
        organizationId: "org_1",
        itemId: "item_in_stock",
        locationId: "loc_1",
        onHandQty: 25,
        reservedQty: 0,
      },
    ],
    [
      "sb_lamp",
      {
        id: "sb_lamp",
        organizationId: "org_1",
        itemId: "item_preorder",
        locationId: "loc_1",
        onHandQty: 4,
        reservedQty: 0,
      },
    ],
    [
      "sb_brass",
      {
        id: "sb_brass",
        organizationId: "org_1",
        itemId: "item_raw_brass",
        locationId: "loc_1",
        onHandQty: 20,
        reservedQty: 0,
      },
    ],
    [
      "sb_wood",
      {
        id: "sb_wood",
        organizationId: "org_1",
        itemId: "item_raw_wood",
        locationId: "loc_1",
        onHandQty: 50,
        reservedQty: 0,
      },
    ],
  ]);

  const stockLots = new Map<string, any>();
  const stockMovements: any[] = [];

  const workCenters = new Map<string, any>([
    [
      "wc_1",
      {
        id: "wc_1",
        organizationId: "org_1",
        locationId: "loc_1",
        code: "WC-ASSEMBLY",
        name: "Assembly & Engraving Bench",
        isActive: true,
        dailyCapacityMinutes: 960,
        hourlyLaborRateCents: 3000,
        hourlyOverheadRateCents: 1500,
      },
    ],
  ]);

  const billOfMaterials = new Map<string, any>([
    [
      "bom_lamp",
      {
        id: "bom_lamp",
        organizationId: "org_1",
        itemId: "item_preorder",
        code: "BOM-LAMP-V1",
        version: 1,
        status: BomStatus.ACTIVE,
        isDefault: true,
        yieldQty: 1,
        lines: [
          {
            id: "bl_lamp_1",
            organizationId: "org_1",
            bomId: "bom_lamp",
            lineNumber: 1,
            componentItemId: "item_raw_brass",
            packId: null,
            unitsPerPack: 1,
            baseQuantity: 2,
            scrapBps: 0,
            isOptional: false,
            issueMethod: BomIssueMethod.MANUAL,
            subAssemblyStrategy: SubAssemblyStrategy.CONSUME_STOCK_OR_EXPLODE,
            operationSequence: 10,
          },
        ],
      },
    ],
    [
      "bom_plaque",
      {
        id: "bom_plaque",
        organizationId: "org_1",
        itemId: "item_custom_engrave",
        code: "BOM-PLAQUE-V1",
        version: 1,
        status: BomStatus.ACTIVE,
        isDefault: true,
        yieldQty: 1,
        lines: [
          {
            id: "bl_plaque_1",
            organizationId: "org_1",
            bomId: "bom_plaque",
            lineNumber: 1,
            componentItemId: "item_raw_wood",
            packId: null,
            unitsPerPack: 1,
            baseQuantity: 1,
            scrapBps: 0,
            isOptional: false,
            issueMethod: BomIssueMethod.MANUAL,
            subAssemblyStrategy: SubAssemblyStrategy.CONSUME_STOCK_OR_EXPLODE,
            operationSequence: 10,
          },
        ],
      },
    ],
  ]);

  const routings = new Map<string, any>([
    [
      "rt_lamp",
      {
        id: "rt_lamp",
        organizationId: "org_1",
        itemId: "item_preorder",
        code: "RT-LAMP-V1",
        version: 1,
        status: RoutingStatus.ACTIVE,
        isDefault: true,
        operations: [
          {
            id: "ro_lamp_1",
            organizationId: "org_1",
            routingId: "rt_lamp",
            workCenterId: "wc_1",
            sequence: 10,
            operationCode: "OP-BUILD",
            name: "Brass Lamp Assembly",
            setupMinutes: 10,
            runMinutesPerUnit: 10,
            requiresQcGate: false,
            instructions: "Assemble brass lamp base & test wiring",
          },
        ],
      },
    ],
    [
      "rt_plaque",
      {
        id: "rt_plaque",
        organizationId: "org_1",
        itemId: "item_custom_engrave",
        code: "RT-PLAQUE-V1",
        version: 1,
        status: RoutingStatus.ACTIVE,
        isDefault: true,
        operations: [
          {
            id: "ro_plaque_1",
            organizationId: "org_1",
            routingId: "rt_plaque",
            workCenterId: "wc_1",
            sequence: 10,
            operationCode: "OP-ENGRAVE",
            name: "Laser Engraving & QC",
            setupMinutes: 15,
            runMinutesPerUnit: 15,
            requiresQcGate: true,
            instructions: "Engrave custom text and inspect",
          },
        ],
      },
    ],
  ]);

  const staffProfiles = new Map<string, any>([
    [
      "staff_heavy",
      {
        id: "staff_heavy",
        organizationId: "org_1",
        locationId: "loc_1",
        displayName: "Alex HeavyLoad",
        employeeCode: "EMP-01",
        status: StaffStatus.ACTIVE,
        skills: ["ENGRAVING", "ASSEMBLY"],
        hourlyCostCents: 2500,
      },
    ],
    [
      "staff_light",
      {
        id: "staff_light",
        organizationId: "org_1",
        locationId: "loc_1",
        displayName: "Sam Balanced",
        employeeCode: "EMP-02",
        status: StaffStatus.ACTIVE,
        skills: ["ENGRAVING", "ASSEMBLY"],
        hourlyCostCents: 2500,
      },
    ],
  ]);

  const staffShifts = new Map<string, any>([
    [
      "shift_heavy",
      {
        id: "shift_heavy",
        organizationId: "org_1",
        locationId: "loc_1",
        workCenterId: "wc_1",
        staffId: "staff_heavy",
        status: StaffShiftStatus.PUBLISHED,
        startAt: shiftStart,
        endAt: shiftEnd,
        plannedWorkMinutes: 480,
        plannedBreakMinutes: 0,
      },
    ],
    [
      "shift_light",
      {
        id: "shift_light",
        organizationId: "org_1",
        locationId: "loc_1",
        workCenterId: "wc_1",
        staffId: "staff_light",
        status: StaffShiftStatus.PUBLISHED,
        startAt: shiftStart,
        endAt: shiftEnd,
        plannedWorkMinutes: 480,
        plannedBreakMinutes: 0,
      },
    ],
  ]);

  const timeOffRequests = new Map<string, any>();
  const workItems = new Map<string, any>([
    [
      "wi_heavy_pre",
      {
        id: "wi_heavy_pre",
        organizationId: "org_1",
        assignedStaffId: "staff_heavy",
        status: WorkItemStatus.IN_PROGRESS,
        estimatedMinutes: 360,
        scheduledStartAt: shiftStart,
        scheduledEndAt: shiftEnd,
        productionOperationId: null,
        staffJobId: null,
      },
    ],
    [
      "wi_light_pre",
      {
        id: "wi_light_pre",
        organizationId: "org_1",
        assignedStaffId: "staff_light",
        status: WorkItemStatus.TODO,
        estimatedMinutes: 60,
        scheduledStartAt: shiftStart,
        scheduledEndAt: shiftEnd,
        productionOperationId: null,
        staffJobId: null,
      },
    ],
  ]);

  const staffJobs = new Map<string, any>();
  const capacityPolicies = new Map<string, any>();
  const orderCapacityReservations = new Map<string, any>();
  const orders = new Map<string, any>();
  const orderLines = new Map<string, any>();
  const orderFulfillments = new Map<string, any>();
  const fulfillmentSettings = new Map<string, any>();
  const productionBatches = new Map<string, any>();
  const productionOperations = new Map<string, any>();
  const productionReservations = new Map<string, any>();
  const productionOutputs = new Map<string, any>();
  const productionQcCheckpoints = new Map<string, any>();
  const productionTimeLogs = new Map<string, any>();
  const productionConsumptions = new Map<string, any>();
  const auditLogs: any[] = [];
  const dispatchedNotifications: any[] = [];
  const emailsSent: Array<{ to: string; subject: string; text?: string }> = [];
  const workflowRuns = new Map<string, any>();

  function matchesWhere(rec: any, where: any): boolean {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === "AND" && Array.isArray(v)) {
        if (!v.every((sub) => matchesWhere(rec, sub))) return false;
        continue;
      }
      if (k === "OR" && Array.isArray(v)) {
        if (!v.some((sub) => matchesWhere(rec, sub))) return false;
        continue;
      }
      const val = rec?.[k];
      if (v && typeof v === "object" && !(v instanceof Date)) {
        const cond = v as Record<string, any>;
        if ("in" in cond && Array.isArray(cond.in) && !cond.in.includes(val)) return false;
        if ("notIn" in cond && Array.isArray(cond.notIn) && cond.notIn.includes(val)) return false;
        if ("not" in cond) {
          if (cond.not === null && (val === null || val === undefined)) return false;
          if (cond.not !== null && val === cond.not) return false;
        }
        if ("gt" in cond && !(new Date(val).getTime() > new Date(cond.gt).getTime())) return false;
        if ("gte" in cond && !(new Date(val).getTime() >= new Date(cond.gte).getTime())) return false;
        if ("lt" in cond && !(new Date(val).getTime() < new Date(cond.lt).getTime())) return false;
        if ("lte" in cond && !(new Date(val).getTime() <= new Date(cond.lte).getTime())) return false;
        continue;
      }
      if (val !== v) return false;
    }
    return true;
  }

  function hydrateOrder(o: any) {
    const oLines = [...orderLines.values()].filter((l) => l.orderId === o.id).map((l) => ({
      ...l,
      item: items.get(l.itemId) ?? null,
    }));
    const oBatches = [...productionBatches.values()]
      .filter((b) => b.orderId === o.id)
      .map(hydrateBatch);
    const oFul = [...orderFulfillments.values()].find((f) => f.orderId === o.id) ?? null;
    const oRes = [...orderCapacityReservations.values()].filter((r) => r.orderId === o.id);
    return {
      ...o,
      location: locations.get(o.locationId) ?? null,
      customer: o.customerId ? customers.get(o.customerId) ?? null : null,
      lines: oLines,
      productionBatches: oBatches,
      capacityReservations: oRes,
      fulfillment: oFul
        ? {
            ...oFul,
            staffJobs: [...staffJobs.values()]
              .filter((j) => j.fulfillmentId === oFul.id)
              .map((j) => ({
                ...j,
                assignedStaff: j.assignedStaffId ? staffProfiles.get(j.assignedStaffId) ?? null : null,
              })),
            _count: {
              notifications: dispatchedNotifications.filter((n) => n.fulfillmentId === oFul.id).length,
            },
          }
        : null,
    };
  }

  function hydrateBatch(b: any) {
    const ops = [...productionOperations.values()]
      .filter((op) => op.productionBatchId === b.id)
      .sort((a, c) => a.sequence - c.sequence)
      .map((op) => ({
        ...op,
        workCenter: workCenters.get(op.workCenterId) ?? null,
      }));
    const qcs = [...productionQcCheckpoints.values()].filter(
      (q) => q.productionBatchId === b.id,
    );
    const res = [...productionReservations.values()]
      .filter((r) => r.productionBatchId === b.id)
      .map((r) => ({ ...r, item: items.get(r.itemId) ?? null }));
    const outs = [...productionOutputs.values()].filter(
      (ou) => ou.productionBatchId === b.id,
    );
    return {
      ...b,
      location: locations.get(b.locationId) ?? null,
      outputItem: items.get(b.outputItemId) ?? null,
      outputLot: b.outputLotId ? stockLots.get(b.outputLotId) ?? null : null,
      bom: b.bomId ? billOfMaterials.get(b.bomId) ?? null : null,
      routing: b.routingId ? routings.get(b.routingId) ?? null : null,
      operations: ops,
      reservations: res,
      qcCheckpoints: qcs,
      outputs: outs,
      costEntries: [],
      costAllocations: [],
      consumptions: [...productionConsumptions.values()].filter(
        (c) => c.productionBatchId === b.id,
      ),
      timeLogs: [...productionTimeLogs.values()].filter(
        (t) => t.productionBatchId === b.id,
      ),
      childBatches: [],
      parentBatch: null,
      _count: {
        consumptions: [...productionConsumptions.values()].filter((c) => c.productionBatchId === b.id).length,
        timeLogs: [...productionTimeLogs.values()].filter((t) => t.productionBatchId === b.id).length,
      },
    };
  }

  function applyPatch(cur: any, data: any) {
    const next = { ...cur };
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && !(v instanceof Date)) {
        if ("increment" in v) {
          next[k] = (cur[k] ?? 0) + (v as any).increment;
          continue;
        }
        if ("decrement" in v) {
          next[k] = (cur[k] ?? 0) - (v as any).decrement;
          continue;
        }
      }
      next[k] = v;
    }
    return next;
  }

  const db: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(db),
    session: {
      findUnique: async ({ where }: any) => {
        const s =
          (where?.token ? [...sessions.values()].find((r) => r.token === where.token) : null) ??
          (where?.id ? sessions.get(where.id) : null) ??
          null;
        if (!s) return null;
        return { ...s, user: users.get(s.userId) ?? null };
      },
    },
    organization: {
      findFirst: async ({ where }: any) => [...organizations.values()].find((r) => matchesWhere(r, where)) ?? null,
    },
    organizationSettings: {
      findUnique: async ({ where }: any) =>
        [...organizationSettings.values()].find((r) => matchesWhere(r, where)) ?? null,
    },
    member: {
      findFirst: async ({ where }: any) =>
        [...members.values()].find((r) => matchesWhere(r, where)) ?? null,
      findMany: async ({ where }: any) =>
        [...members.values()]
          .filter((r) => matchesWhere(r, where))
          .map((m) => ({ ...m, user: users.get(m.userId) ?? null })),
      findUnique: async ({ where }: any) => {
        if (where?.organizationId_userId) {
          const { organizationId, userId } = where.organizationId_userId;
          return (
            [...members.values()].find(
              (m) => m.organizationId === organizationId && m.userId === userId,
            ) ?? null
          );
        }
        if (where?.id) return members.get(where.id) ?? null;
        return null;
      },
    },
    location: {
      findFirst: async ({ where }: any) => [...locations.values()].find((r) => matchesWhere(r, where)) ?? null,
    },
    customer: {
      findFirst: async ({ where }: any) => [...customers.values()].find((r) => matchesWhere(r, where)) ?? null,
    },
    customerSession: {
      findFirst: async ({ where }: any) => {
        const s = [...customerSessions.values()].find((r) => matchesWhere(r, where));
        if (!s) return null;
        const ca = customerAccounts.get(s.customerAccountId);
        return {
          ...s,
          organization: organizations.get(s.organizationId),
          customerAccount: ca
            ? { ...ca, customer: customers.get(ca.customerId) ?? null }
            : null,
        };
      },
    },
    item: {
      findMany: async ({ where }: any) => [...items.values()].filter((r) => matchesWhere(r, where)),
      findFirst: async ({ where }: any) => [...items.values()].find((r) => matchesWhere(r, where)) ?? null,
      findFirstOrThrow: async ({ where }: any) => {
        const found = [...items.values()].find((r) => matchesWhere(r, where));
        if (!found) throw new Error("Item not found");
        return found;
      },
    },
    stockBalance: {
      findUnique: async ({ where }: any) => {
        const k = where?.organizationId_itemId_locationId;
        if (k) {
          return (
            [...stockBalances.values()].find(
              (b) =>
                b.organizationId === k.organizationId &&
                b.itemId === k.itemId &&
                b.locationId === k.locationId,
            ) ?? null
          );
        }
        return null;
      },
      create: async ({ data }: any) => {
        const row = { id: nextId("sb"), ...data };
        stockBalances.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const cur = stockBalances.get(where.id);
        const upd = applyPatch(cur, data);
        stockBalances.set(where.id, upd);
        return upd;
      },
      upsert: async ({ where, create, update }: any) => {
        const k = where?.organizationId_itemId_locationId;
        const existing = k
          ? [...stockBalances.values()].find(
              (b) =>
                b.organizationId === k.organizationId &&
                b.itemId === k.itemId &&
                b.locationId === k.locationId,
            )
          : null;
        if (existing) {
          const upd = applyPatch(existing, update);
          stockBalances.set(existing.id, upd);
          return upd;
        }
        const row = { id: nextId("sb"), ...create };
        stockBalances.set(row.id, row);
        return row;
      },
    },
    stockLot: {
      findMany: async ({ where }: any) => [...stockLots.values()].filter((r) => matchesWhere(r, where)),
      create: async ({ data }: any) => {
        const row = { id: nextId("lot"), createdAt: new Date(), ...data };
        stockLots.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const cur = stockLots.get(where.id);
        const upd = applyPatch(cur, data);
        stockLots.set(where.id, upd);
        return upd;
      },
    },
    stockMovement: {
      create: async ({ data }: any) => {
        const row = { id: nextId("sm"), createdAt: new Date(), ...data };
        stockMovements.push(row);
        return row;
      },
    },
    workCenter: {
      findFirst: async ({ where }: any) => [...workCenters.values()].find((r) => matchesWhere(r, where)) ?? null,
      findMany: async ({ where }: any) => [...workCenters.values()].filter((r) => matchesWhere(r, where)),
    },
    billOfMaterial: {
      findFirst: async ({ where }: any) => {
        const b = [...billOfMaterials.values()].find((r) => matchesWhere(r, where));
        if (!b) return null;
        return {
          ...b,
          lines: (b.lines ?? []).map((l: any) => ({
            ...l,
            componentItem: items.get(l.componentItemId) ?? null,
          })),
        };
      },
    },
    routing: {
      findFirst: async ({ where }: any) => {
        const rt = [...routings.values()].find((r) => matchesWhere(r, where));
        if (!rt) return null;
        return {
          ...rt,
          operations: (rt.operations ?? []).map((op: any) => ({
            ...op,
            workCenter: workCenters.get(op.workCenterId) ?? null,
          })),
        };
      },
    },
    staffProfile: {
      findMany: async ({ where }: any) => [...staffProfiles.values()].filter((r) => matchesWhere(r, where)),
      findFirst: async ({ where }: any) => [...staffProfiles.values()].find((r) => matchesWhere(r, where)) ?? null,
    },
    staffShift: {
      findMany: async ({ where }: any) =>
        [...staffShifts.values()]
          .filter((r) => matchesWhere(r, where))
          .map((sh) => ({ ...sh, staff: sh.staffId ? staffProfiles.get(sh.staffId) ?? null : null })),
      create: async ({ data }: any) => {
        const row = {
          id: nextId("shift"),
          shiftNumber: data.shiftNumber ?? `SHF-AUTO-${seq}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        staffShifts.set(row.id, row);
        return { ...row, staff: row.staffId ? staffProfiles.get(row.staffId) ?? null : null };
      },
      update: async ({ where, data }: any) => {
        const cur = staffShifts.get(where.id);
        const upd = { ...cur, ...data, updatedAt: new Date() };
        staffShifts.set(where.id, upd);
        return { ...upd, staff: upd.staffId ? staffProfiles.get(upd.staffId) ?? null : null };
      },
    },
    timeOffRequest: {
      findMany: async ({ where }: any) => [...timeOffRequests.values()].filter((r) => matchesWhere(r, where)),
    },
    workItem: {
      findMany: async ({ where }: any) => [...workItems.values()].filter((r) => matchesWhere(r, where)),
      findFirst: async ({ where }: any) => [...workItems.values()].find((r) => matchesWhere(r, where)) ?? null,
      create: async ({ data }: any) => {
        const row = { id: nextId("wi"), createdAt: new Date(), updatedAt: new Date(), ...data };
        workItems.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const cur = workItems.get(where.id);
        const upd = { ...cur, ...data };
        workItems.set(where.id, upd);
        return upd;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of workItems) {
          if (matchesWhere(r, where)) {
            workItems.set(id, { ...r, ...data });
            count++;
          }
        }
        return { count };
      },
    },
    staffJob: {
      findMany: async ({ where }: any) => [...staffJobs.values()].filter((r) => matchesWhere(r, where)),
      update: async ({ where, data }: any) => {
        const cur = staffJobs.get(where.id);
        const upd = { ...cur, ...data };
        staffJobs.set(where.id, upd);
        return upd;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of staffJobs) {
          if (matchesWhere(r, where)) {
            staffJobs.set(id, { ...r, ...data });
            count++;
          }
        }
        return { count };
      },
    },
    capacityPolicy: {
      findFirst: async ({ where }: any) => [...capacityPolicies.values()].find((r) => matchesWhere(r, where)) ?? null,
      findMany: async ({ where }: any) =>
        [...capacityPolicies.values()]
          .filter((r) => matchesWhere(r, where))
          .map((p) => ({
            ...p,
            location: p.locationId ? locations.get(p.locationId) ?? null : null,
            workCenter: p.workCenterId ? workCenters.get(p.workCenterId) ?? null : null,
          })),
      create: async ({ data }: any) => {
        const row = { id: nextId("cp"), createdAt: new Date(), updatedAt: new Date(), ...data };
        capacityPolicies.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const cur = capacityPolicies.get(where.id);
        const upd = { ...cur, ...data, updatedAt: new Date() };
        capacityPolicies.set(where.id, upd);
        return upd;
      },
    },
    orderCapacityReservation: {
      findMany: async ({ where }: any) =>
        [...orderCapacityReservations.values()].filter((r) => matchesWhere(r, where)),
      create: async ({ data }: any) => {
        const row = { id: nextId("ocr"), createdAt: new Date(), ...data };
        orderCapacityReservations.set(row.id, row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of orderCapacityReservations) {
          if (matchesWhere(r, where)) {
            orderCapacityReservations.set(id, { ...r, ...data });
            count++;
          }
        }
        return { count };
      },
    },
    order: {
      findFirst: async ({ where }: any) => {
        const o = [...orders.values()].find((r) => matchesWhere(r, where));
        return o ? hydrateOrder(o) : null;
      },
      findFirstOrThrow: async ({ where }: any) => {
        const o = [...orders.values()].find((r) => matchesWhere(r, where));
        if (!o) throw new Error("Order not found");
        return hydrateOrder(o);
      },
      findMany: async ({ where }: any) =>
        [...orders.values()].filter((r) => matchesWhere(r, where)).map(hydrateOrder),
      findUnique: async ({ where }: any) => {
        const o = orders.get(where.id);
        return o ? hydrateOrder(o) : null;
      },
      create: async ({ data }: any) => {
        const { lines, ...rest } = data;
        const row = {
          id: nextId("ord"),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...rest,
        };
        orders.set(row.id, row);
        if (lines?.create) {
          for (const l of lines.create) {
            const lineRow = {
              id: nextId("ol"),
              orderId: row.id,
              createdAt: new Date(),
              ...l,
            };
            orderLines.set(lineRow.id, lineRow);
          }
        }
        return hydrateOrder(row);
      },
      update: async ({ where, data }: any) => {
        const cur = orders.get(where.id);
        const upd = { ...cur, ...data, updatedAt: new Date() };
        orders.set(where.id, upd);
        return hydrateOrder(upd);
      },
    },
    orderLine: {
      update: async ({ where, data }: any) => {
        const cur = orderLines.get(where.id);
        const upd = { ...cur, ...data };
        orderLines.set(where.id, upd);
        return upd;
      },
    },
    orderFulfillment: {
      findFirst: async ({ where }: any) =>
        [...orderFulfillments.values()].find((r) => matchesWhere(r, where)) ?? null,
      create: async ({ data }: any) => {
        const row = {
          id: nextId("ful"),
          notificationsEnabled: true,
          notifyOnPreorderReady: true,
          notifyOnJobCompleted: true,
          notifyOnDeliveryUpdates: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        orderFulfillments.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const cur = orderFulfillments.get(where.id);
        const upd = { ...cur, ...data, updatedAt: new Date() };
        orderFulfillments.set(where.id, upd);
        return upd;
      },
    },
    fulfillmentSettings: {
      findUnique: async ({ where }: any) =>
        [...fulfillmentSettings.values()].find((r) => matchesWhere(r, where)) ?? null,
    },
    productionBatch: {
      findFirst: async ({ where }: any) => {
        const b = [...productionBatches.values()].find((r) => matchesWhere(r, where));
        return b ? hydrateBatch(b) : null;
      },
      findFirstOrThrow: async ({ where }: any) => {
        const b = [...productionBatches.values()].find((r) => matchesWhere(r, where));
        if (!b) throw new Error("ProductionBatch not found");
        return hydrateBatch(b);
      },
      findMany: async ({ where }: any) =>
        [...productionBatches.values()]
          .filter((r) => matchesWhere(r, where))
          .map(hydrateBatch),
      count: async ({ where }: any) =>
        [...productionBatches.values()].filter((r) => matchesWhere(r, where)).length,
      create: async ({ data }: any) => {
        const { reservations, operations, ...rest } = data;
        const row = {
          id: nextId("pb"),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...rest,
        };
        productionBatches.set(row.id, row);
        if (reservations?.create) {
          for (const r of reservations.create) {
            const rRow = { id: nextId("pres"), productionBatchId: row.id, ...r };
            productionReservations.set(rRow.id, rRow);
          }
        }
        if (operations?.create) {
          for (const op of operations.create) {
            const opRow = { id: nextId("pop"), productionBatchId: row.id, ...op };
            productionOperations.set(opRow.id, opRow);
          }
        }
        return hydrateBatch(row);
      },
      update: async ({ where, data }: any) => {
        const cur = productionBatches.get(where.id);
        const upd = { ...cur, ...data, updatedAt: new Date() };
        productionBatches.set(where.id, upd);
        return hydrateBatch(upd);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of productionBatches) {
          if (matchesWhere(r, where)) {
            productionBatches.set(id, { ...r, ...data, updatedAt: new Date() });
            count++;
          }
        }
        return { count };
      },
    },
    productionOperation: {
      findMany: async ({ where }: any) =>
        [...productionOperations.values()].filter((r) => matchesWhere(r, where)),
      update: async ({ where, data }: any) => {
        const cur = productionOperations.get(where.id);
        const upd = { ...cur, ...data };
        productionOperations.set(where.id, upd);
        return upd;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of productionOperations) {
          if (matchesWhere(r, where)) {
            productionOperations.set(id, { ...r, ...data });
            count++;
          }
        }
        return { count };
      },
    },
    productionQcCheckpoint: {
      findMany: async ({ where }: any) =>
        [...productionQcCheckpoints.values()].filter((r) => matchesWhere(r, where)),
      create: async ({ data }: any) => {
        const row = { id: nextId("qc"), createdAt: new Date(), ...data };
        productionQcCheckpoints.set(row.id, row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of productionQcCheckpoints) {
          if (matchesWhere(r, where)) {
            productionQcCheckpoints.set(id, { ...r, ...data });
            count++;
          }
        }
        return { count };
      },
    },
    productionOutput: {
      create: async ({ data }: any) => {
        const row = { id: nextId("pout"), producedAt: new Date(), ...data };
        productionOutputs.set(row.id, row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of productionOutputs) {
          if (matchesWhere(r, where)) {
            productionOutputs.set(id, { ...r, ...data });
            count++;
          }
        }
        return { count };
      },
    },
    productionMaterialReservation: {
      findMany: async ({ where }: any) =>
        [...productionReservations.values()].filter((r) => matchesWhere(r, where)),
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of productionReservations) {
          if (matchesWhere(r, where)) {
            productionReservations.set(id, { ...r, ...data });
            count++;
          }
        }
        return { count };
      },
    },
    productionCostAllocation: {
      findMany: async () => [],
      deleteMany: async () => ({ count: 0 }),
      createMany: async () => ({ count: 0 }),
    },
    productionTimeLog: {
      findMany: async ({ where }: any) =>
        [...productionTimeLogs.values()].filter((r) => matchesWhere(r, where)),
    },
    productionConsumption: {
      findMany: async ({ where }: any) =>
        [...productionConsumptions.values()].filter((r) => matchesWhere(r, where)),
    },
    expiryAlert: {
      updateMany: async () => ({ count: 0 }),
    },
    expiryPolicy: {
      findFirst: async () => null,
    },
    auditLog: {
      create: async ({ data }: any) => {
        const row = { id: nextId("aud"), createdAt: new Date(), ...data };
        auditLogs.push(row);
        return row;
      },
    },
    organizationWorkflowRun: {
      findFirst: async ({ where }: any) =>
        [...workflowRuns.values()].find((r) => matchesWhere(r, where)) ?? null,
    },
  };

  return {
    db,
    slot1Start,
    slot1End,
    slot2Start,
    slot2End,
    shiftStart,
    shiftEnd,
    items,
    stockBalances,
    staffShifts,
    orders,
    orderLines,
    orderFulfillments,
    orderCapacityReservations,
    productionBatches,
    productionOperations,
    workItems,
    auditLogs,
    dispatchedNotifications,
    emailsSent,
    workflowRuns,
    sessions,
    members,
    users,
  };
}

describe("Order Planning, Custom/Preorder Scheduling, Load Management & Production Integration", () => {
  const store = createInMemoryPlanningStore();
  let app: NestFastifyApplication;
  let productionService: ProductionService;
  let executionService: ProductionExecutionService;

  const ownerJwtOrTok = "tok_owner";
  const viewerTok = "tok_viewer";
  let portalJwt1 = "";
  let portalJwt2 = "";

  let temporalService: any;
  const temporalEvents: Array<{ type: string; payload: any }> = [];

  const mockBetterAuth = {
    options: { basePath: "/api/auth" },
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        const authHdr = headers.get("authorization") ?? "";
        const tok = authHdr.startsWith("Bearer ") ? authHdr.slice(7).trim() : "";
        const sess = [...store.sessions.values()].find((s) => s.token === tok);
        if (!sess) return null;
        return {
          user: store.users.get(sess.userId),
          session: sess,
        };
      },
    },
    handler: async () => new Response(null, { status: 404 }),
  };

  before(async () => {
    const scopedClient = withOrganizationIsolation({
      ...store.db,
      $transaction: async (fn: (tx: any) => Promise<any>) => fn(scopedClient),
      $extends(ext: any) {
        const handler = ext?.query?.$allModels?.$allOperations;
        return new Proxy(store.db, {
          get(target, prop: string) {
            if (prop === "$transaction") {
              return async (fn: (tx: any) => Promise<any>) => fn(scopedClient);
            }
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

    const prismaServiceStub = {
      raw: store.db,
      scoped: scopedClient,
    };

    const pricingStub = {
      calculateQuote: async (_tenant: any, input: any) => {
        const lines = input.lines.map((l: any) => {
          const item = store.items.get(l.itemId);
          if (!item) throw new Error(`Missing item ${l.itemId}`);
          const unitPrice = l.overrideUnitPriceCents ?? item.salePriceCents;
          const total = unitPrice * l.quantity;
          return {
            itemId: item.id,
            sku: item.sku,
            name: item.name,
            variantKind: item.variantKind,
            unitOfMeasure: item.unitOfMeasure,
            packId: null,
            servicePlanId: null,
            unitsPerPack: 1,
            quantity: l.quantity,
            totalBaseUnits: l.quantity,
            bonusUnits: 0,
            effectiveUnitPriceCents: unitPrice,
            lineDiscountCents: 0,
            finalLineTotalCents: total,
            pricingModel: "STANDARD",
            listUnitPriceCents: item.salePriceCents,
            tierSubtotalCents: total,
            appliedTiers: [],
            appliedDiscounts: [],
            bundleBreakdown: null,
            parentItemId: null,
            pricingInheritedFromParent: false,
            variantAttributes: null,
          };
        });
        const totalCents = lines.reduce((s: number, l: any) => s + l.finalLineTotalCents, 0);
        return {
          currency: input.currency ?? "USD",
          promoCodes: input.promoCodes ?? [],
          subtotalAfterTiersCents: totalCents,
          totalDiscountCents: 0,
          totalCents,
          lines,
        };
      },
    };

    const notificationsStub = {
      dispatchFulfillmentNotification: async (_tenant: any, params: any) => {
        store.dispatchedNotifications.push(params);
        return { dispatched: true };
      },
    };

    const attachmentsStub = {
      ensureOrganizationStoredObject: async () => null,
      listForEntity: async () => [],
    };

    const redisStub = {
      get: async () => null,
      set: async () => "OK",
      del: async () => 1,
      setJson: async () => {},
      getJson: async () => null,
    };

    const analyticsStub = { captureDomainEvent: () => {} };
    const sentryStub = { captureException: () => null };
    const emailStub = {
      sendEmail: async (payload: { to: string; subject: string; text?: string }) => {
        store.emailsSent.push(payload);
        return { skipped: false };
      },
    };
    let restockHandler: ((ev: any) => Promise<unknown>) | undefined;
    temporalService = {
      registerPreorderRestockHandler: (fn: (ev: any) => Promise<unknown>) => {
        restockHandler = fn;
      },
      notifyInventoryRestocked: async (ev: any) => {
        temporalEvents.push({ type: "notifyInventoryRestocked", payload: ev });
        return restockHandler ? restockHandler(ev) : null;
      },
      startPreorderProductionWorkflow: async (payload: any) => {
        temporalEvents.push({ type: "startPreorderProductionWorkflow", payload });
        return { started: true, workflowId: `org:${payload.organizationId}:PREORDER_PRODUCTION:${payload.orderId}` };
      },
      signalPreorderMaterialsRestocked: async (organizationId: string, orderId: string, payload: any) => {
        temporalEvents.push({ type: "signalPreorderMaterialsRestocked", payload: { organizationId, orderId, ...payload } });
      },
      signalPreorderScheduleUpdated: async (organizationId: string, orderId: string, payload: any) => {
        temporalEvents.push({ type: "signalPreorderScheduleUpdated", payload: { organizationId, orderId, ...payload } });
      },
      signalPreorderProductionCompleted: async (organizationId: string, orderId: string, payload: any) => {
        temporalEvents.push({ type: "signalPreorderProductionCompleted", payload: { organizationId, orderId, ...payload } });
      },
      cancelPreorderProductionWorkflow: async (organizationId: string, orderId: string, reason?: string) => {
        temporalEvents.push({ type: "cancelPreorderProductionWorkflow", payload: { organizationId, orderId, reason } });
      },
      queryPreorderWorkflowState: async (_organizationId: string, _orderId: string) => null,
      startProductionBatchWorkflow: async () => ({ started: true }),
      signalProductionBatchOperationCompleted: async () => undefined,
      signalProductionBatchCompleted: async () => undefined,
      signalOrderFulfillmentUpdated: async () => undefined,
    };
    const noopStub = {};

    @Module({
      imports: [
        AuthModule.forRoot({
          auth: mockBetterAuth as any,
          disableGlobalAuthGuard: true,
          disableTrustedOriginsCors: true,
        }),
      ],
      controllers: [OrderPlanningController, CustomerPortalController],
      providers: [
        OrderPlanningService,
        ProductionService,
        ProductionExecutionService,
        CustomerPortalService,
        CustomerAuthGuard,
        CustomerContextInterceptor,
        { provide: CustomerAuthService, useValue: noopStub },
        { provide: CustomerMatesClient, useValue: noopStub },
        { provide: CrmConnectionService, useValue: noopStub },
        { provide: StaffJobsService, useValue: { convertFulfillmentToJob: async () => null } },
        { provide: InventoryService, useValue: noopStub },
        { provide: ProductionEngineeringService, useValue: noopStub },
        { provide: AttachmentsService, useValue: attachmentsStub },
        { provide: FulfillmentNotificationsService, useValue: notificationsStub },
        { provide: PricingEngineService, useValue: pricingStub },
        { provide: PrismaService, useValue: prismaServiceStub },
        { provide: RedisService, useValue: redisStub },
        { provide: AnalyticsService, useValue: analyticsStub },
        { provide: SentryService, useValue: sentryStub },
        { provide: EmailService, useValue: emailStub },
        { provide: TemporalService, useValue: temporalService },
        { provide: PatService, useValue: { validateToken: async () => null } },
        { provide: OAuthClientsService, useValue: noopStub },
        { provide: OAuthProviderService, useValue: { introspectJwtAccessToken: async () => null } },
        { provide: APP_GUARD, useClass: UnifiedAuthGuard },
        { provide: APP_FILTER, useClass: EnterpriseExceptionFilter },
      ],
    })
    class OrderPlanningTestModule {}

    app = await NestFactory.create<NestFastifyApplication>(
      OrderPlanningTestModule,
      new FastifyAdapter(),
      { logger: false },
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    productionService = app.get(ProductionService);
    executionService = app.get(ProductionExecutionService);

    portalJwt1 = signCustomerAccessJwt({
      customerAccountId: "ca_1",
      customerId: "cust_1",
      organizationId: "org_1",
      sessionId: "csess_1",
      tokenVersion: 1,
    }).token;

    portalJwt2 = signCustomerAccessJwt({
      customerAccountId: "ca_2",
      customerId: "cust_2",
      organizationId: "org_1",
      sessionId: "csess_2",
      tokenVersion: 1,
    }).token;
  });

  after(async () => {
    await app.close();
  });

  it("evaluates stock + BOM material readiness accurately (READY_FROM_STOCK vs MAKE_TO_ORDER_READY vs MATERIAL_CONSTRAINED)", async () => {
    // 1) Sufficient stock -> READY_FROM_STOCK
    const stockRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/availability",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        orderType: OrderType.STANDARD,
        lines: [{ itemId: "item_in_stock", quantity: 5 }],
      },
    });
    assert.equal(stockRes.statusCode, 201);
    const stockJson = stockRes.json();
    assert.equal(stockJson.summary.overallStatus, "READY_FROM_STOCK");
    assert.equal(stockJson.lines[0].reservableFromStockQty, 5);
    assert.equal(stockJson.lines[0].productionRequiredQty, 0);

    // 2) Partial stock + BOM materials available -> MAKE_TO_ORDER_READY (4 on-hand, 6 need build)
    const mtoRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/availability",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        orderType: OrderType.PREORDER,
        lines: [{ itemId: "item_preorder", quantity: 10 }],
      },
    });
    assert.equal(mtoRes.statusCode, 201);
    const mtoJson = mtoRes.json();
    assert.equal(mtoJson.summary.overallStatus, "MAKE_TO_ORDER_READY");
    assert.equal(mtoJson.lines[0].reservableFromStockQty, 4);
    assert.equal(mtoJson.lines[0].productionRequiredQty, 6);
    assert.equal(mtoJson.lines[0].bomId, "bom_lamp");
    assert.equal(mtoJson.lines[0].routingId, "rt_lamp");

    // 3) Requesting 20 lamps (needs 16 built -> 32 brass rods, only 20 available) -> MATERIAL_CONSTRAINED
    const constrainedRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/availability",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        orderType: OrderType.PREORDER,
        lines: [{ itemId: "item_preorder", quantity: 20 }],
      },
    });
    assert.equal(constrainedRes.statusCode, 201);
    const constrainedJson = constrainedRes.json();
    assert.equal(constrainedJson.summary.overallStatus, "MATERIAL_CONSTRAINED");
    assert.equal(constrainedJson.lines[0].materialShortfalls.length, 1);
    assert.equal(constrainedJson.lines[0].materialShortfalls[0].shortfallQty, 12);
  });

  it("enforces capacity policies, prevents slot overbooking, allows authorized override with AuditLog, and supports reschedule/cancel release", async () => {
    const policyRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/capacity-policies",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        code: "PREORDER-CAP",
        name: "Workshop Preorder Slot Policy",
        locationId: "loc_1",
        slotIntervalMinutes: 60,
        maxOrdersPerSlot: 1,
        maxUnitsPerSlot: 15,
        maxProductionMinutesPerSlot: 240,
        cutoffLeadMinutes: 60,
        maxStaffUtilizationPct: 80,
      },
    });
    assert.equal(policyRes.statusCode, 201);

    // Book 1st preorder into slot 1 -> claims the slot (maxOrdersPerSlot = 1)
    const order1Res = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/orders",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        customerId: "cust_1",
        orderType: OrderType.PREORDER,
        fulfillmentType: FulfillmentType.PREORDER,
        slotWindowStart: store.slot1Start.toISOString(),
        slotWindowEnd: store.slot1End.toISOString(),
        lines: [{ itemId: "item_in_stock", quantity: 2 }],
      },
    });
    assert.equal(order1Res.statusCode, 201);
    const order1Json = order1Res.json();
    assert.equal(order1Json.order.planningStatus, OrderPlanningStatus.READY);

    // Check slots: slot 1 is now FULL, slot 2 is OPEN
    const slotsRes = await app.inject({
      method: "GET",
      url: `/api/v1/order-planning/slots?locationId=loc_1&from=${encodeURIComponent(
        store.slot1Start.toISOString(),
      )}&to=${encodeURIComponent(store.slot2End.toISOString())}`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
    });
    assert.equal(slotsRes.statusCode, 200);
    const slotsJson = slotsRes.json();
    assert.equal(slotsJson.slots[0].state, "FULL");
    assert.equal(slotsJson.slots[1].state, "OPEN");

    // Attempting 2nd order in full slot 1 without override returns 409 Conflict
    const conflictRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/orders",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        customerId: "cust_1",
        orderType: OrderType.PREORDER,
        slotWindowStart: store.slot1Start.toISOString(),
        slotWindowEnd: store.slot1End.toISOString(),
        lines: [{ itemId: "item_in_stock", quantity: 1 }],
      },
    });
    assert.equal(conflictRes.statusCode, 409);

    // Supervisor override in slot 1 succeeds & creates audit log
    const overrideRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/orders",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        customerId: "cust_1",
        orderType: OrderType.PREORDER,
        slotWindowStart: store.slot1Start.toISOString(),
        slotWindowEnd: store.slot1End.toISOString(),
        overrideCapacity: true,
        overrideReason: "VIP rush order approved by floor manager",
        lines: [{ itemId: "item_in_stock", quantity: 1 }],
      },
    });
    assert.equal(overrideRes.statusCode, 201);
    const overrideOrder = overrideRes.json();
    assert.equal(overrideOrder.capacityReservations[0].overridden, true);
    assert.ok(
      store.auditLogs.some((a) => a.action === "order_planning.capacity_override"),
    );

    // Viewer cannot override or create (403 Forbidden)
    const viewerForbidden = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/orders",
      headers: {
        authorization: `Bearer ${viewerTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        customerId: "cust_1",
        orderType: OrderType.PREORDER,
        slotWindowStart: store.slot2Start.toISOString(),
        slotWindowEnd: store.slot2End.toISOString(),
        overrideCapacity: true,
        overrideReason: "Unauthorized",
        lines: [{ itemId: "item_in_stock", quantity: 1 }],
      },
    });
    assert.equal(viewerForbidden.statusCode, 403);

    // Cancel overridden order -> releases stock & capacity reservation
    const cancelRes = await app.inject({
      method: "POST",
      url: `/api/v1/order-planning/orders/${overrideOrder.order.id}/cancel`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: { reason: "Customer requested cancellation" },
    });
    assert.equal(cancelRes.statusCode, 201);
    assert.equal(cancelRes.json().order.planningStatus, OrderPlanningStatus.CANCELLED);

    // Reschedule order 1 to slot 2 -> releases slot 1 reservation and claims slot 2
    const reschedRes = await app.inject({
      method: "POST",
      url: `/api/v1/order-planning/orders/${order1Json.order.id}/reschedule`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        slotWindowStart: store.slot2Start.toISOString(),
        slotWindowEnd: store.slot2End.toISOString(),
      },
    });
    assert.equal(reschedRes.statusCode, 201);
    assert.equal(
      reschedRes.json().capacityReservations.filter((r: any) => r.status === "ACTIVE").length,
      1,
    );
    assert.equal(
      reschedRes.json().capacityReservations.find((r: any) => r.status === "ACTIVE").slotStart,
      store.slot2Start.toISOString(),
    );
  });

  it("performs shift-aware load balancing across skilled workers and enforces utilization limits", async () => {
    const wlRes = await app.inject({
      method: "GET",
      url: `/api/v1/order-planning/workload?locationId=loc_1&requiredSkills=ENGRAVING&from=${encodeURIComponent(
        store.shiftStart.toISOString(),
      )}&to=${encodeURIComponent(store.shiftEnd.toISOString())}`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
    });
    assert.equal(wlRes.statusCode, 200);
    const wl = wlRes.json();
    assert.equal(wl.staff.length, 2);
    // Sam Balanced (13% utilization) must rank before Alex HeavyLoad (75% utilization)
    assert.equal(wl.staff[0].staffId, "staff_light");
    assert.equal(wl.staff[0].utilizationPct, 13);
    assert.equal(wl.staff[1].staffId, "staff_heavy");
    assert.equal(wl.staff[1].utilizationPct, 75);

    // Create a work item to test balanced assignment
    const unassignedWi = await store.db.workItem.create({
      data: {
        organizationId: "org_1",
        assignedStaffId: null,
        status: WorkItemStatus.TODO,
        estimatedMinutes: 90,
      },
    });

    // Requesting preferredStaffId = staff_heavy (360 + 90 = 450/480 = 94% > 80%) rejects with 409
    const overloadRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/workload/assign",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        workItemIds: [unassignedWi.id],
        preferredStaffId: "staff_heavy",
        requiredSkills: ["ENGRAVING"],
        maxUtilizationPct: 80,
      },
    });
    assert.equal(overloadRes.statusCode, 409);

    // Auto-balanced assignment (no preferredStaffId) selects staff_light cleanly
    const autoAssignRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/workload/assign",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        workItemIds: [unassignedWi.id],
        requiredSkills: ["ENGRAVING"],
        maxUtilizationPct: 80,
      },
    });
    assert.equal(autoAssignRes.statusCode, 201);
    assert.equal(autoAssignRes.json().assignedCount, 1);
    assert.equal(autoAssignRes.json().assignments[0].assignedStaffId, "staff_light");
  });

  it("closes the loop from Custom/Preorder -> MTO Production Batch -> QC Release / Direct Completion -> Order Ready -> Customer Portal Tracking", async () => {
    // Update policy to allow higher unit cap for closed-loop test
    await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/capacity-policies",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        code: "PREORDER-CAP",
        name: "Workshop Preorder Slot Policy",
        locationId: "loc_1",
        slotIntervalMinutes: 60,
        maxOrdersPerSlot: 10,
        maxUnitsPerSlot: 100,
        maxProductionMinutesPerSlot: 240,
        cutoffLeadMinutes: 60,
        maxStaffUtilizationPct: 90,
      },
    });

    // Portal customer checks availability (must hide internal staff utilization details)
    const portalAvail = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/availability",
      headers: { authorization: `Bearer ${portalJwt1}` },
      payload: {
        locationId: "loc_1",
        orderType: OrderType.CUSTOM,
        targetSlotStart: store.slot1Start.toISOString(),
        lines: [
          {
            itemId: "item_custom_engrave",
            quantity: 2,
            isCustom: true,
            customizationSpecs: { engravingText: "Bluebell Est. 2026" },
            customNotes: "Center alignment",
          },
        ],
      },
    });
    assert.equal(portalAvail.statusCode, 201);
    const portalAvailJson = portalAvail.json();
    assert.equal(portalAvailJson.summary.overallStatus, "MADE_TO_ORDER");
    assert.equal(portalAvailJson.targetSlot.state, "LIMITED");
    assert.equal("qualifiedShiftCount" in portalAvailJson.targetSlot, false);

    // Portal customer lists slots (must not leak staff minutes)
    const portalSlots = await app.inject({
      method: "GET",
      url: `/api/v1/customer-portal/slots?locationId=loc_1&from=${encodeURIComponent(
        store.slot1Start.toISOString(),
      )}&to=${encodeURIComponent(store.slot2End.toISOString())}`,
      headers: { authorization: `Bearer ${portalJwt1}` },
    });
    assert.equal(portalSlots.statusCode, 200);
    assert.equal("availableStaffMinutes" in portalSlots.json().slots[0], false);

    // Portal customer submits custom QC-gated order (client price overrides forbidden)
    const portalOrderRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/orders",
      headers: { authorization: `Bearer ${portalJwt1}` },
      payload: {
        locationId: "loc_1",
        orderType: OrderType.CUSTOM,
        fulfillmentType: FulfillmentType.PICKUP,
        slotWindowStart: store.slot1Start.toISOString(),
        slotWindowEnd: store.slot1End.toISOString(),
        lines: [
          {
            itemId: "item_custom_engrave",
            quantity: 2,
            isCustom: true,
            customizationSpecs: { engravingText: "Bluebell Est. 2026" },
          },
        ],
      },
    });
    assert.equal(portalOrderRes.statusCode, 201);
    const customTracking = portalOrderRes.json();
    assert.equal(customTracking.order.channel, OrderChannel.PORTAL);
    assert.equal(customTracking.order.totalCents, 17000); // 2 * 8500 server-priced
    assert.equal(customTracking.order.planningStatus, OrderPlanningStatus.IN_PRODUCTION);
    assert.equal(customTracking.production.totalBatches, 1);

    const customOrderId = customTracking.order.id;
    const customBatchId = customTracking.production.batches[0].id;

    // Cross-customer isolation: Customer 2 must receive 404 tracking Customer 1's custom order
    const crossCustRes = await app.inject({
      method: "GET",
      url: `/api/v1/customer-portal/orders/${customOrderId}/tracking`,
      headers: { authorization: `Bearer ${portalJwt2}` },
    });
    assert.equal(crossCustRes.statusCode, 404);

    // Move linked batch through production completion -> hits QC_HOLD -> qcReleaseBatch RELEASE -> syncs order READY
    const erpTenant = {
      organizationId: "org_1",
      memberId: "mem_owner",
      role: "owner",
      userId: "user_owner",
    };

    const batchBefore = store.productionBatches.get(customBatchId);
    batchBefore.status = ProductionBatchStatus.IN_PROGRESS;
    store.productionBatches.set(customBatchId, batchBefore);

    const completeQcRes = await productionService.completeBatch(
      erpTenant,
      customBatchId,
      { actualOutputQty: 2 },
    );
    assert.equal(completeQcRes.status, ProductionBatchStatus.QC_HOLD);

    const qcReleaseRes = await executionService.qcReleaseBatch(
      erpTenant,
      customBatchId,
      { disposition: "RELEASE", waivePendingCheckpoints: true },
    );
    assert.equal(qcReleaseRes.qcStatus, ProductionQcStatus.PASSED);
    assert.equal(qcReleaseRes.status, ProductionBatchStatus.COMPLETED);

    // Verify customer tracking now sees 100% progress, READY planning status, READY fulfillment, and customer-safe view
    const readyTracking = await app.inject({
      method: "GET",
      url: `/api/v1/customer-portal/orders/${customOrderId}/tracking`,
      headers: { authorization: `Bearer ${portalJwt1}` },
    });
    assert.equal(readyTracking.statusCode, 200);
    const readyJson = readyTracking.json();
    assert.equal(readyJson.order.planningStatus, OrderPlanningStatus.READY);
    assert.equal(readyJson.production.overallProgressPct, 100);
    assert.equal(readyJson.fulfillment.status, FulfillmentStatus.READY);
    assert.equal(readyJson.slotWindow.status, CapacityReservationStatus.CONSUMED);
    assert.equal(readyJson.lines[0].reservedBaseQty, 2);

    // Verify PREORDER_READY notification was automatically triggered
    assert.ok(
      store.dispatchedNotifications.some(
        (n) =>
          n.fulfillmentId === readyJson.fulfillment.id &&
          n.eventType === NotificationEventType.PREORDER_READY,
      ),
    );
  });

  it("pauses short-stock pre-order with manager alerts, resumes on restock into balanced WorkItem/StaffShift scheduling, supports inventory auto-resume, and completes to READY", async () => {
    // Prepare tight raw brass stock (sb_brass currently has 20; set to 2 so ordering 10 lamps -> 4 on-hand + 6 build -> needs 12 brass -> short 10)
    const sbBrass = store.stockBalances.get("sb_brass");
    sbBrass.onHandQty = 2;
    store.stockBalances.set("sb_brass", sbBrass);

    const sbLamp = store.stockBalances.get("sb_lamp");
    sbLamp.onHandQty = 4;
    sbLamp.reservedQty = 0;
    store.stockBalances.set("sb_lamp", sbLamp);

    const emailCountBefore = store.emailsSent.length;

    // 1. Place pre-order -> should notify managers, start Temporal workflow, and PAUSE in AWAITING_RESTOCK
    const preorderRes = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/orders",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        customerId: "cust_1",
        orderType: OrderType.PREORDER,
        fulfillmentType: FulfillmentType.PICKUP,
        slotWindowStart: store.slot2Start.toISOString(),
        slotWindowEnd: store.slot2End.toISOString(),
        overrideCapacity: true,
        overrideReason: "Priority pre-order restock gate verification",
        lines: [{ itemId: "item_preorder", quantity: 10 }],
      },
    });
    assert.equal(preorderRes.statusCode, 201);
    const preorderJson = preorderRes.json();
    const pausedOrderId = preorderJson.order.id;
    assert.equal(preorderJson.order.planningStatus, OrderPlanningStatus.AWAITING_RESTOCK);
    assert.equal(preorderJson.production.totalBatches, 0);

    // Check workflow status overview shows shortfalls and AWAITING_RESTOCK
    const statusRes = await app.inject({
      method: "GET",
      url: `/api/v1/order-planning/orders/${pausedOrderId}/preorder-workflow`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
    });
    assert.equal(statusRes.statusCode, 200);
    const statusJson = statusRes.json();
    assert.equal(statusJson.planningStatus, OrderPlanningStatus.AWAITING_RESTOCK);
    assert.equal(statusJson.stage, "AWAITING_RESTOCK");
    assert.equal(statusJson.materialsReady, false);
    assert.equal(statusJson.shortfalls.length, 1);
    assert.equal(statusJson.shortfalls[0].componentItemId, "item_raw_brass");
    assert.equal(statusJson.shortfalls[0].shortfallQty, 10);

    // Manager emails and audit notification events were emitted
    const newEmails = store.emailsSent.slice(emailCountBefore);
    assert.ok(newEmails.some((e) => e.to === "owner@artisan.test" && e.subject.includes("placed")));
    assert.ok(newEmails.some((e) => e.to === "owner@artisan.test" && e.subject.includes("Restock required")));
    assert.ok(
      temporalEvents.some(
        (ev) =>
          ev.type === "startPreorderProductionWorkflow" &&
          ev.payload.orderId === pausedOrderId,
      ),
    );

    // 2. RBAC & Validation checks: viewer forbidden on restock-resume and schedule-production
    const viewerRestock = await app.inject({
      method: "POST",
      url: `/api/v1/order-planning/orders/${pausedOrderId}/restock-resume`,
      headers: {
        authorization: `Bearer ${viewerTok}`,
        "x-organization-id": "org_1",
      },
      payload: {},
    });
    assert.equal(viewerRestock.statusCode, 403);

    // Override without reason fails Zod validation (400)
    const missingReason = await app.inject({
      method: "POST",
      url: `/api/v1/order-planning/orders/${pausedOrderId}/schedule-production`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: { overrideCapacity: true },
    });
    assert.equal(missingReason.statusCode, 400);

    // Scheduling directly while AWAITING_RESTOCK returns 409 Conflict
    const pausedScheduleConflict = await app.inject({
      method: "POST",
      url: `/api/v1/order-planning/orders/${pausedOrderId}/schedule-production`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: { autoAssignOperators: true },
    });
    assert.equal(pausedScheduleConflict.statusCode, 409);

    // 3. Partial restock (+4 -> total 6, still short 6 of 12) remains AWAITING_RESTOCK
    const partialRes = await app.inject({
      method: "POST",
      url: `/api/v1/order-planning/orders/${pausedOrderId}/restock-resume`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        adjustments: [
          { itemId: "item_raw_brass", quantityDelta: 4, reason: "Partial delivery" },
        ],
      },
    });
    assert.equal(partialRes.statusCode, 201);
    assert.equal(partialRes.json().resumed, false);
    assert.equal(partialRes.json().materialsReady, false);
    assert.equal(partialRes.json().shortfalls[0].shortfallQty, 6);

    // 4. Full restock (+8 -> total 14 >= 12) resumes order -> creates batch, WorkItem tasks, & balanced StaffShift assignment favoring staff_light
    const fullRestockRes = await app.inject({
      method: "POST",
      url: `/api/v1/order-planning/orders/${pausedOrderId}/restock-resume`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        adjustments: [
          { itemId: "item_raw_brass", quantityDelta: 8, reason: "Remaining brass arrived" },
        ],
        autoAssignOperators: true,
        autoCreateShifts: true,
        maxUtilizationPct: 85,
      },
    });
    assert.equal(fullRestockRes.statusCode, 201);
    const fullRestockJson = fullRestockRes.json();
    assert.equal(fullRestockJson.resumed, true);
    assert.equal(fullRestockJson.materialsReady, true);
    assert.equal(fullRestockJson.overview.planningStatus, OrderPlanningStatus.IN_PRODUCTION);
    assert.ok(fullRestockJson.overview.batches.length >= 1);
    assert.ok(fullRestockJson.overview.workItems.length >= 1);
    assert.ok(fullRestockJson.overview.assignedShifts.length >= 1);
    // Balanced load chooses staff_light instead of overloaded staff_heavy
    assert.ok(
      fullRestockJson.overview.workItems.every(
        (w: any) => w.assignedStaffId === "staff_light" && Boolean(w.staffShiftId),
      ),
    );
    assert.ok(
      temporalEvents.some(
        (ev) =>
          ev.type === "signalPreorderMaterialsRestocked" &&
          ev.payload.orderId === pausedOrderId,
      ),
    );
    assert.ok(
      temporalEvents.some(
        (ev) =>
          ev.type === "signalPreorderScheduleUpdated" &&
          ev.payload.orderId === pausedOrderId,
      ),
    );

    // 5. Complete production -> WorkItems marked DONE, reservation CONSUMED, Order & Fulfillment marked READY, PREORDER_READY dispatched
    const completeRes = await app.inject({
      method: "POST",
      url: `/api/v1/order-planning/orders/${pausedOrderId}/complete-production`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        waivePendingQcCheckpoints: true,
        notes: "Finished brass lamp assembly & tested",
      },
    });
    assert.equal(completeRes.statusCode, 201);
    const completeJson = completeRes.json();
    assert.equal(completeJson.planningStatus, OrderPlanningStatus.READY);
    assert.equal(completeJson.stage, "READY");
    assert.ok(completeJson.workItems.every((w: any) => w.status === WorkItemStatus.DONE));
    assert.ok(
      temporalEvents.some(
        (ev) =>
          ev.type === "signalPreorderProductionCompleted" &&
          ev.payload.orderId === pausedOrderId,
      ),
    );
    assert.ok(
      store.emailsSent.some((e) => e.subject.includes("production complete & ready")),
    );

    // 6. Verify external inventory restock hook (`temporalService.notifyInventoryRestocked`) automatically resumes another paused pre-order
    const sbBrass2 = store.stockBalances.get("sb_brass");
    sbBrass2.onHandQty = 0;
    store.stockBalances.set("sb_brass", sbBrass2);
    const sbLamp2 = store.stockBalances.get("sb_lamp");
    sbLamp2.onHandQty = 0;
    store.stockBalances.set("sb_lamp", sbLamp2);

    const paused2Res = await app.inject({
      method: "POST",
      url: "/api/v1/order-planning/orders",
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
      payload: {
        locationId: "loc_1",
        customerId: "cust_1",
        orderType: OrderType.PREORDER,
        fulfillmentType: FulfillmentType.PICKUP,
        slotWindowStart: store.slot2Start.toISOString(),
        slotWindowEnd: store.slot2End.toISOString(),
        overrideCapacity: true,
        overrideReason: "Auto-resume hook verification",
        lines: [{ itemId: "item_preorder", quantity: 2 }],
      },
    });
    assert.equal(paused2Res.statusCode, 201);
    const pausedOrder2Id = paused2Res.json().order.id;
    assert.equal(paused2Res.json().order.planningStatus, OrderPlanningStatus.AWAITING_RESTOCK);

    // Simulate external warehouse restock + notifyInventoryRestocked
    sbBrass2.onHandQty = 10;
    store.stockBalances.set("sb_brass", sbBrass2);

    const autoResumeResult: any = await temporalService.notifyInventoryRestocked({
      organizationId: "org_1",
      itemIds: ["item_raw_brass"],
      locationId: "loc_1",
      actorUserId: "user_owner",
      restockSource: "ADJUSTMENT",
    });
    assert.ok(autoResumeResult);
    assert.ok(autoResumeResult.resumedOrderIds.includes(pausedOrder2Id));

    const resumed2Status = await app.inject({
      method: "GET",
      url: `/api/v1/order-planning/orders/${pausedOrder2Id}/preorder-workflow`,
      headers: {
        authorization: `Bearer ${ownerJwtOrTok}`,
        "x-organization-id": "org_1",
      },
    });
    assert.equal(resumed2Status.statusCode, 200);
    assert.equal(resumed2Status.json().planningStatus, OrderPlanningStatus.IN_PRODUCTION);
    assert.ok(resumed2Status.json().workItems.length >= 1);
  });
});
