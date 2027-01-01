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
  ItemStatus,
  ItemType,
  LocationStatus,
  LocationType,
  McpActionStatus,
  McpExecutionMode,
  McpPrincipalType,
  PurchaseOrderStatus,
  StaffStatus,
  StockMovementType,
  SupplierStatus,
  WorkItemOutcome,
  WorkItemPriority,
  WorkItemSourceType,
  WorkItemStatus,
  withOrganizationIsolation,
  type PrismaClient,
} from "@scace/db";
import { AppModule } from "../app.module.js";
import { auth } from "../auth/auth.config.js";
import {
  decodeJwt,
  encryptAuthSecret,
  generateAsymmetricKeyPair,
  sha256Base64Url,
  sha256Hex,
  verifyJwtSignature,
} from "../auth/crypto.utils.js";
import { OAuthClientsController } from "../auth/oauth-clients.controller.js";
import { OAuthClientsService } from "../auth/oauth-clients.service.js";
import { OAuthProviderController } from "../auth/oauth-provider.controller.js";
import { OAuthProviderService } from "../auth/oauth-provider.service.js";
import { PatController } from "../auth/pat.controller.js";
import { PatService } from "../auth/pat.service.js";
import { ALL_ERP_SCOPES, getResolvedPermissionsForRole } from "../auth/permissions.js";
import { UnifiedAuthGuard } from "../auth/unified-auth.guard.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { FulfillmentNotificationsService } from "../fulfillments/fulfillment-notifications.service.js";
import { StaffJobsService } from "../fulfillments/staff-jobs.service.js";
import { RootController } from "../health/root.controller.js";
import { ItemsService } from "../items/items.service.js";
import { InventoryService } from "../locations/inventory.service.js";
import { LocationsService } from "../locations/locations.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { EnterpriseExceptionFilter } from "../observability/enterprise-exception.filter.js";
import { SentryService } from "../observability/sentry.service.js";
import { OrderPlanningService } from "../order-planning/order-planning.service.js";
import { PricingEngineService } from "../pricing/pricing-engine.service.js";
import { PurchaseOrdersService } from "../procurement/purchase-orders.service.js";
import { SuppliersService } from "../procurement/suppliers.service.js";
import { ProductionEngineeringService } from "../production/engineering.service.js";
import { ProductionExecutionService } from "../production/production-execution.service.js";
import { ProductionService } from "../production/production.service.js";
import { RedisService } from "../redis/redis.service.js";
import { AvailabilityService } from "../staff/availability.service.js";
import { ShiftSchedulingService } from "../staff/shift-scheduling.service.js";
import { StaffService } from "../staff/staff.service.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { WorkItemsService } from "../work-items/work-items.service.js";
import { AttachmentsService } from "../storage/attachments.service.js";
import { McpController } from "./mcp.controller.js";
import { McpModule } from "./mcp.module.js";
import { McpPolicyService } from "./mcp-policy.service.js";
import { McpProtocolController } from "./mcp-protocol.controller.js";
import { McpService } from "./mcp.service.js";
import { McpToolsService } from "./mcp-tools.service.js";

function createRoutesDcrStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const organizations = new Map<string, any>([
    ["org_alpha", { id: "org_alpha", name: "Alpha Bakery", slug: "alpha-bakery", logo: null }],
    ["org_beta", { id: "org_beta", name: "Beta Roastery", slug: "beta-roastery", logo: null }],
  ]);

  const users = new Map<string, any>([
    [
      "user_alpha_owner",
      {
        id: "user_alpha_owner",
        email: "owner@alpha.test",
        name: "Alpha Owner",
        emailVerified: true,
        platformRole: "USER",
      },
    ],
    [
      "user_beta_owner",
      {
        id: "user_beta_owner",
        email: "owner@beta.test",
        name: "Beta Owner",
        emailVerified: true,
        platformRole: "USER",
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
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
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
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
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

  const generatedSigningKey = generateAsymmetricKeyPair("ES256", "kid_dcr_spec");
  const authSigningKeys: any[] = [
    {
      id: "ask_dcr_1",
      kid: generatedSigningKey.kid,
      algorithm: generatedSigningKey.algorithm,
      publicJwk: generatedSigningKey.publicJwk,
      encryptedPrivateKeyPem: encryptAuthSecret(generatedSigningKey.privateKeyPem),
      isPrimary: true,
      isActive: true,
      expiresAt: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    },
  ];

  const oauthClients = new Map<string, any>();
  const oauthClientKeys = new Map<string, any>();
  const oauthAuthCodes = new Map<string, any>();
  const oauthDeviceCodes = new Map<string, any>();
  const oauthRefreshTokens = new Map<string, any>();
  const pats = new Map<string, any>();
  const devices = new Map<string, any>();

  const mcpSecurityPolicies = new Map<string, any>();
  const mcpClientRules = new Map<string, any>();
  const mcpActionRecords = new Map<string, any>();
  const auditLogs: any[] = [];

  const locations = new Map<string, any>([
    [
      "loc_hq",
      {
        id: "loc_hq",
        organizationId: "org_alpha",
        code: "HQ-WH",
        name: "Central Warehouse",
        type: LocationType.WAREHOUSE,
        status: LocationStatus.ACTIVE,
        isActive: true,
      },
    ],
    [
      "loc_store_1",
      {
        id: "loc_store_1",
        organizationId: "org_alpha",
        code: "WEST-STORE",
        name: "Westlands Store",
        type: LocationType.RETAIL_STORE,
        status: LocationStatus.ACTIVE,
        isActive: true,
      },
    ],
  ]);

  const items = new Map<string, any>([
    [
      "item_flour",
      {
        id: "item_flour",
        organizationId: "org_alpha",
        sku: "FLOUR-25KG",
        name: "Artisan Bread Flour 25kg",
        description: "High-protein baking flour",
        type: ItemType.RAW_MATERIAL,
        status: ItemStatus.ACTIVE,
        unitOfMeasure: "BAG",
        currency: "USD",
        salePriceCents: 3200,
        costPriceCents: 2100,
        trackInventory: true,
        allowNegativeStock: false,
        reorderPoint: 10,
        tags: ["bakery", "dry-goods"],
        version: 1,
        archivedAt: null,
        updatedByUserId: "user_alpha_owner",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ],
  ]);

  const stockBalances = new Map<string, any>([
    [
      "bal_flour_hq",
      {
        id: "bal_flour_hq",
        organizationId: "org_alpha",
        itemId: "item_flour",
        locationId: "loc_hq",
        onHandQty: 40,
        reservedQty: 5,
      },
    ],
  ]);

  const stockMovements = new Map<string, any>();

  const suppliers = new Map<string, any>([
    [
      "sup_mill",
      {
        id: "sup_mill",
        organizationId: "org_alpha",
        code: "MILL-01",
        name: "Golden Grain Millers",
        email: "orders@millers.test",
        status: SupplierStatus.ACTIVE,
      },
    ],
  ]);

  const purchaseOrders = new Map<string, any>();
  const purchaseOrderLines = new Map<string, any>();
  const goodsReceipts = new Map<string, any>();
  const organizationSettings = new Map<string, any>([
    [
      "org_alpha_settings",
      {
        id: "org_alpha_settings",
        organizationId: "org_alpha",
        companyLegalName: "Alpha Bakery LLC",
        defaultCurrency: "USD",
        timezone: "America/New_York",
        fiscalYearStartMonth: 1,
      },
    ],
  ]);
  const staff = new Map<string, any>();
  const staffShifts = new Map<string, any>();
  const shiftTemplates = new Map<string, any>();
  const workItems = new Map<string, any>();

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
    if ("gt" in cond) return val != null && val > cond.gt;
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
      if (!matchesFilter(row[k], v)) return false;
    }
    return true;
  };

  const attachRelations = (table: string, row: any) => {
    if (!row) return null;
    const copy: any = { ...row };
    if (table === "oAuthClient") {
      copy.keys = Array.from(oauthClientKeys.values()).filter(
        (k) => k.oauthClientId === copy.id,
      );
      copy._count = { keys: copy.keys.length, registeredDevices: 0 };
    }
    if (table === "oAuthAuthorizationCode") {
      copy.user = users.get(copy.userId) ?? null;
      copy.oauthClient = oauthClients.get(copy.oauthClientId) ?? null;
    }
    if (table === "oAuthRefreshToken") {
      copy.user = copy.userId ? (users.get(copy.userId) ?? null) : null;
      copy.registeredDevice = null;
      copy.oauthClient = oauthClients.get(copy.oauthClientId) ?? null;
    }
    if (table === "member") {
      copy.organization = organizations.get(copy.organizationId) ?? null;
      copy.user = copy.userId ? (users.get(copy.userId) ?? null) : null;
    }
    if (table === "session") {
      copy.user = users.get(copy.userId) ?? null;
    }
    if (table === "purchaseOrder") {
      copy.lines = Array.from(purchaseOrderLines.values()).filter(
        (l) => l.purchaseOrderId === copy.id,
      );
      copy.goodsReceipts = Array.from(goodsReceipts.values()).filter(
        (r) => r.purchaseOrderId === copy.id,
      );
    }
    if (table === "mcpClientRule") {
      copy.oauthClient = copy.oauthClientId
        ? (oauthClients.get(copy.oauthClientId) ?? null)
        : null;
      copy.pat = copy.patId ? (pats.get(copy.patId) ?? null) : null;
    }
    return copy;
  };

  const makeDelegate = (table: string, map: Map<string, any>) => ({
    findUnique: async ({ where }: any) => {
      for (const row of map.values()) {
        if (matchRow(row, where)) return attachRelations(table, row);
      }
      return null;
    },
    findFirst: async ({ where }: any) => {
      for (const row of map.values()) {
        if (matchRow(row, where)) return attachRelations(table, row);
      }
      return null;
    },
    findMany: async ({ where, take }: any = {}) => {
      let rows = Array.from(map.values())
        .filter((r) => matchRow(r, where))
        .map((r) => attachRelations(table, r));
      if (typeof take === "number") rows = rows.slice(0, take);
      return rows;
    },
    create: async ({ data }: any) => {
      const id = data.id ?? nextId(table);
      const rec = {
        createdAt: new Date(),
        updatedAt: new Date(),
        ...(table === "oAuthClient" ? { ipAllowlist: [], locationId: null } : {}),
        ...(table === "oAuthAuthorizationCode" ? { consumedAt: null } : {}),
        ...(table === "oAuthRefreshToken" ? { revokedAt: null } : {}),
        ...(table === "mcpActionRecord"
          ? {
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
            }
          : {}),
        ...data,
        id,
      };
      map.set(id, rec);
      return attachRelations(table, rec);
    },
    update: async ({ where, data }: any) => {
      for (const [id, row] of map.entries()) {
        if (matchRow(row, where)) {
          const upd = { ...row, ...data, updatedAt: new Date() };
          map.set(id, upd);
          return attachRelations(table, upd);
        }
      }
      throw new Error(`Not found in ${table}`);
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const [id, row] of map.entries()) {
        if (matchRow(row, where)) {
          map.set(id, { ...row, ...data, updatedAt: new Date() });
          count++;
        }
      }
      return { count };
    },
    delete: async ({ where }: any) => {
      for (const [id, row] of map.entries()) {
        if (matchRow(row, where)) {
          map.delete(id);
          return row;
        }
      }
      throw new Error(`Not found in ${table}`);
    },
  });

  const rawClient: any = {
    organization: makeDelegate("organization", organizations),
    user: makeDelegate("user", users),
    member: makeDelegate("member", members),
    session: makeDelegate("session", sessions),
    oAuthClient: makeDelegate("oAuthClient", oauthClients),
    oAuthClientKey: makeDelegate("oAuthClientKey", oauthClientKeys),
    oAuthAuthorizationCode: makeDelegate("oAuthAuthorizationCode", oauthAuthCodes),
    oAuthDeviceCode: makeDelegate("oAuthDeviceCode", oauthDeviceCodes),
    oAuthRefreshToken: makeDelegate("oAuthRefreshToken", oauthRefreshTokens),
    personalAccessToken: makeDelegate("personalAccessToken", pats),
    registeredDevice: makeDelegate("registeredDevice", devices),
    mcpSecurityPolicy: makeDelegate("mcpSecurityPolicy", mcpSecurityPolicies),
    mcpClientRule: makeDelegate("mcpClientRule", mcpClientRules),
    mcpActionRecord: makeDelegate("mcpActionRecord", mcpActionRecords),
    location: makeDelegate("location", locations),
    item: makeDelegate("item", items),
    stockBalance: makeDelegate("stockBalance", stockBalances),
    stockMovement: makeDelegate("stockMovement", stockMovements),
    supplier: makeDelegate("supplier", suppliers),
    purchaseOrder: makeDelegate("purchaseOrder", purchaseOrders),
    purchaseOrderLine: makeDelegate("purchaseOrderLine", purchaseOrderLines),
    goodsReceipt: makeDelegate("goodsReceipt", goodsReceipts),
    organizationSettings: makeDelegate("organizationSettings", organizationSettings),
    staffProfile: makeDelegate("staffProfile", staff),
    staffShift: makeDelegate("staffShift", staffShifts),
    shiftTemplate: makeDelegate("shiftTemplate", shiftTemplates),
    workItem: makeDelegate("workItem", workItems),
    authSigningKey: {
      findFirst: async ({ where }: any) =>
        authSigningKeys.find((k) => matchRow(k, where)) ?? null,
      findMany: async ({ where }: any) =>
        authSigningKeys.filter((k) => matchRow(k, where)),
      create: async ({ data }: any) => {
        const rec = { id: nextId("sig"), createdAt: new Date(), ...data };
        authSigningKeys.push(rec);
        return rec;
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

  const itemsService = {
    listItems: async (tenant: any, q: any = {}) => ({
      items: Array.from(items.values()).filter(
        (i) =>
          i.organizationId === tenant.organizationId &&
          (!q.status || i.status === q.status) &&
          (!q.type || i.type === q.type) &&
          (!q.search ||
            i.sku.toLowerCase().includes(String(q.search).toLowerCase()) ||
            i.name.toLowerCase().includes(String(q.search).toLowerCase())),
      ),
      nextCursor: null,
    }),
    getItem: async (tenant: any, id: string) => {
      const found = items.get(id);
      if (!found || found.organizationId !== tenant.organizationId) {
        throw new Error("Item not found");
      }
      return found;
    },
    createItem: async (tenant: any, data: any) => {
      const item = await rawClient.item.create({
        data: {
          organizationId: tenant.organizationId,
          sku: data.sku,
          name: data.name,
          description: data.description ?? null,
          type: data.type ?? ItemType.SELLABLE,
          status: data.status ?? ItemStatus.ACTIVE,
          unitOfMeasure: data.unitOfMeasure ?? "EACH",
          currency: data.currency ?? "USD",
          salePriceCents: data.salePriceCents ?? 0,
          costPriceCents: data.costPriceCents ?? 0,
          trackInventory: data.trackInventory ?? true,
          allowNegativeStock: data.allowNegativeStock ?? false,
          reorderPoint: data.reorderPoint ?? null,
          tags: data.tags ?? [],
          version: 1,
          archivedAt: null,
          updatedByUserId: tenant.userId,
        },
      });
      return { item };
    },
    updateItem: async (tenant: any, id: string, data: any) => {
      const cur = items.get(id);
      if (!cur || cur.organizationId !== tenant.organizationId) {
        throw new Error("Item not found");
      }
      const item = await rawClient.item.update({
        where: { id },
        data: {
          ...data,
          version: cur.version + 1,
          updatedByUserId: tenant.userId,
        },
      });
      return { item };
    },
  };

  const locationsService = {
    listLocations: async (tenant: any, q: any = {}) => ({
      locations: Array.from(locations.values()).filter(
        (l) =>
          l.organizationId === tenant.organizationId &&
          (!q.type || l.type === q.type) &&
          (!q.status || l.status === q.status),
      ),
      nextCursor: null,
    }),
    getLocation: async (tenant: any, locationId: string) => {
      const loc = Array.from(locations.values()).find(
        (l) =>
          l.organizationId === tenant.organizationId &&
          (l.id === locationId || l.code === locationId),
      );
      if (!loc) throw new Error(`Location ${locationId} not found`);
      return loc;
    },
    createLocation: async (tenant: any, data: any) => {
      const id = nextId("loc");
      const rec = {
        id,
        organizationId: tenant.organizationId,
        status: LocationStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      locations.set(id, rec);
      return rec;
    },
  };

  const staffService = {
    listStaff: async (tenant: any, q: any = {}) => ({
      staff: Array.from(staff.values()).filter(
        (s) =>
          s.organizationId === tenant.organizationId &&
          (!q.status || s.status === q.status),
      ),
      nextCursor: null,
    }),
    getStaffById: async (tenant: any, id: string) => {
      const s = staff.get(id);
      if (!s || s.organizationId !== tenant.organizationId) {
        throw new Error(`Staff ${id} not found`);
      }
      return s;
    },
    createStaff: async (tenant: any, data: any) => {
      const id = nextId("staff");
      const rec = {
        id,
        organizationId: tenant.organizationId,
        status: StaffStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      staff.set(id, rec);
      return rec;
    },
  };

  const organizationsService = {
    getCurrentOrganizationOverview: async (tenant: any) => {
      const org = organizations.get(tenant.organizationId);
      const settings = organizationSettings.get("org_alpha_settings") ?? null;
      return { organization: org, settings };
    },
    updateSettings: async (tenant: any, data: any) => {
      const cur = organizationSettings.get("org_alpha_settings");
      const updated = { ...cur, ...data };
      organizationSettings.set("org_alpha_settings", updated);
      return updated;
    },
  };

  const workItemsService = {
    listWorkItems: async (tenant: any, q: any = {}) => ({
      items: Array.from(workItems.values()).filter(
        (w) =>
          w.organizationId === tenant.organizationId &&
          (!q.status || w.status === q.status) &&
          (!q.priority || w.priority === q.priority) &&
          (!q.assignedStaffId || w.assignedStaffId === q.assignedStaffId) &&
          (!q.staffShiftId || w.staffShiftId === q.staffShiftId),
      ),
      nextCursor: null,
    }),
    getWorkItem: async (tenant: any, id: string) => {
      const w = workItems.get(id);
      if (!w || w.organizationId !== tenant.organizationId) {
        throw new Error(`Work item ${id} not found`);
      }
      return w;
    },
    createWorkItem: async (tenant: any, data: any) => {
      const id = nextId("wi");
      const rec = {
        id,
        organizationId: tenant.organizationId,
        itemNumber: data.itemNumber ?? `WI-${workItems.size + 1}`,
        title: data.title,
        description: data.description ?? null,
        sourceType: data.sourceType ?? WorkItemSourceType.GENERAL,
        status: WorkItemStatus.TODO,
        priority: data.priority ?? WorkItemPriority.NORMAL,
        locationId: data.locationId ?? null,
        departmentId: data.departmentId ?? null,
        teamId: data.teamId ?? null,
        assignedStaffId: data.assignedStaffId ?? null,
        staffShiftId: data.staffShiftId ?? null,
        workCenterId: data.workCenterId ?? null,
        requiredSkills: data.requiredSkills ?? [],
        tags: data.tags ?? [],
        estimatedMinutes: data.estimatedMinutes ?? 0,
        scheduledStartAt: data.scheduledStartAt ? new Date(data.scheduledStartAt) : null,
        scheduledEndAt: data.scheduledEndAt ? new Date(data.scheduledEndAt) : null,
        dueAt: data.dueAt ? new Date(data.dueAt) : null,
        startedAt: null,
        completedAt: null,
        cancelledAt: null,
        blockedReason: null,
        completionNotes: null,
        completionOutcome: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      workItems.set(id, rec);
      return rec;
    },
    updateWorkItem: async (tenant: any, id: string, data: any) => {
      const cur = workItems.get(id);
      if (!cur || cur.organizationId !== tenant.organizationId) {
        throw new Error(`Work item ${id} not found`);
      }
      const updated = {
        ...cur,
        ...data,
        scheduledStartAt:
          data.scheduledStartAt !== undefined
            ? data.scheduledStartAt
              ? new Date(data.scheduledStartAt)
              : null
            : cur.scheduledStartAt,
        scheduledEndAt:
          data.scheduledEndAt !== undefined
            ? data.scheduledEndAt
              ? new Date(data.scheduledEndAt)
              : null
            : cur.scheduledEndAt,
        dueAt:
          data.dueAt !== undefined
            ? data.dueAt
              ? new Date(data.dueAt)
              : null
            : cur.dueAt,
        updatedAt: new Date(),
      };
      workItems.set(id, updated);
      return updated;
    },
    assignWorkItem: async (tenant: any, id: string, data: any) => {
      const cur = workItems.get(id);
      if (!cur || cur.organizationId !== tenant.organizationId) {
        throw new Error(`Work item ${id} not found`);
      }
      const updated = {
        ...cur,
        ...(data.assignedStaffId !== undefined ? { assignedStaffId: data.assignedStaffId } : {}),
        ...(data.departmentId !== undefined ? { departmentId: data.departmentId } : {}),
        ...(data.teamId !== undefined ? { teamId: data.teamId } : {}),
        ...(data.staffShiftId !== undefined ? { staffShiftId: data.staffShiftId } : {}),
        updatedAt: new Date(),
      };
      workItems.set(id, updated);
      return updated;
    },
    updateWorkItemStatus: async (tenant: any, id: string, data: any) => {
      const cur = workItems.get(id);
      if (!cur || cur.organizationId !== tenant.organizationId) {
        throw new Error(`Work item ${id} not found`);
      }
      const updated = {
        ...cur,
        status: data.status,
        ...(data.blockedReason !== undefined ? { blockedReason: data.blockedReason } : {}),
        ...(data.completionNotes !== undefined ? { completionNotes: data.completionNotes } : {}),
        ...(data.completionOutcome !== undefined
          ? { completionOutcome: data.completionOutcome }
          : {}),
        ...(data.status === WorkItemStatus.IN_PROGRESS && !cur.startedAt
          ? { startedAt: new Date() }
          : {}),
        ...(data.status === WorkItemStatus.DONE ? { completedAt: new Date() } : {}),
        ...(data.status === WorkItemStatus.CANCELLED ? { cancelledAt: new Date() } : {}),
        updatedAt: new Date(),
      };
      workItems.set(id, updated);
      return updated;
    },
  };

  const inventoryService = {
    listBalances: async (tenant: any, q: any = {}) => ({
      balances: Array.from(stockBalances.values()).filter(
        (b) =>
          b.organizationId === tenant.organizationId &&
          (!q.locationId || b.locationId === q.locationId) &&
          (!q.itemId || b.itemId === q.itemId),
      ),
      nextCursor: null,
    }),
    listMovements: async (tenant: any, q: any = {}) => ({
      movements: Array.from(stockMovements.values()).filter(
        (m) =>
          m.organizationId === tenant.organizationId &&
          (!q.locationId || m.locationId === q.locationId) &&
          (!q.itemId || m.itemId === q.itemId) &&
          (!q.type || m.type === q.type),
      ),
      nextCursor: null,
    }),
    adjustStock: async (tenant: any, data: any) => {
      let bal = Array.from(stockBalances.values()).find(
        (b) =>
          b.organizationId === tenant.organizationId &&
          b.itemId === data.itemId &&
          b.locationId === data.locationId,
      );
      if (!bal) {
        bal = await rawClient.stockBalance.create({
          data: {
            organizationId: tenant.organizationId,
            itemId: data.itemId,
            locationId: data.locationId,
            onHandQty: 0,
            reservedQty: 0,
          },
        });
      }
      const nextQty = bal.onHandQty + data.quantityDelta;
      const balance = await rawClient.stockBalance.update({
        where: { id: bal.id },
        data: { onHandQty: nextQty },
      });
      const movement = await rawClient.stockMovement.create({
        data: {
          organizationId: tenant.organizationId,
          itemId: data.itemId,
          locationId: data.locationId,
          type: StockMovementType.ADJUSTMENT,
          quantityDelta: data.quantityDelta,
          balanceAfter: nextQty,
          reason: data.reason,
          actorUserId: tenant.userId,
        },
      });
      return { balance, movement };
    },
  };

  const suppliersService = {
    listSuppliers: async (tenant: any, q: any = {}) => ({
      suppliers: Array.from(suppliers.values()).filter(
        (s) =>
          s.organizationId === tenant.organizationId &&
          (!q.status || s.status === q.status),
      ),
      nextCursor: null,
    }),
  };

  const purchaseOrdersService = {
    listPurchaseOrders: async (tenant: any, q: any = {}) => ({
      purchaseOrders: Array.from(purchaseOrders.values())
        .filter(
          (po) =>
            po.organizationId === tenant.organizationId &&
            (!q.status || po.status === q.status),
        )
        .map((po) => attachRelations("purchaseOrder", po)),
      nextCursor: null,
    }),
    getPurchaseOrder: async (tenant: any, poId: string) => {
      const po = purchaseOrders.get(poId);
      if (!po || po.organizationId !== tenant.organizationId) {
        throw new Error("Purchase order not found");
      }
      return attachRelations("purchaseOrder", po);
    },
    createPurchaseOrder: async (tenant: any, data: any) => {
      const poId = nextId("po");
      const poNumber = data.poNumber ?? `PO-${1000 + purchaseOrders.size + 1}`;
      let subtotalCents = 0;
      for (const l of data.lines) {
        const lineId = nextId("pol");
        const unitCost = l.unitCostCents ?? 2100;
        const lineTotal = unitCost * l.orderedQty;
        subtotalCents += lineTotal;
        purchaseOrderLines.set(lineId, {
          id: lineId,
          organizationId: tenant.organizationId,
          purchaseOrderId: poId,
          itemId: l.itemId,
          orderedQty: l.orderedQty,
          receivedQty: 0,
          unitCostCents: unitCost,
          lineTotalCents: lineTotal,
        });
      }
      const po = {
        id: poId,
        organizationId: tenant.organizationId,
        poNumber,
        supplierId: data.supplierId,
        locationId: data.locationId,
        currency: data.currency ?? "USD",
        status: PurchaseOrderStatus.DRAFT,
        subtotalCents,
        taxCents: data.taxCents ?? 0,
        totalCents: subtotalCents + (data.taxCents ?? 0),
        submittedAt: null,
        submittedByUserId: null,
        cancelledAt: null,
        notes: data.notes ?? null,
        updatedByUserId: tenant.userId,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      purchaseOrders.set(poId, po);
      return attachRelations("purchaseOrder", po);
    },
    submitPurchaseOrder: async (tenant: any, poId: string) => {
      const po = await rawClient.purchaseOrder.update({
        where: { id: poId },
        data: {
          status: PurchaseOrderStatus.SUBMITTED,
          submittedAt: new Date(),
          submittedByUserId: tenant.userId,
        },
      });
      return po;
    },
    cancelPurchaseOrder: async (tenant: any, poId: string) => {
      return rawClient.purchaseOrder.update({
        where: { id: poId },
        data: {
          status: PurchaseOrderStatus.CANCELLED,
          cancelledAt: new Date(),
          updatedByUserId: tenant.userId,
        },
      });
    },
    receiveGoods: async (tenant: any, poId: string, payload: any) => {
      const receiptId = nextId("gr");
      const receipt = {
        id: receiptId,
        organizationId: tenant.organizationId,
        purchaseOrderId: poId,
        receiptNumber: payload.receiptNumber ?? `GR-${100 + goodsReceipts.size + 1}`,
        locationId: payload.locationId ?? "loc_hq",
      };
      goodsReceipts.set(receiptId, receipt);
      for (const lineInput of payload.lines ?? []) {
        const line = purchaseOrderLines.get(lineInput.purchaseOrderLineId);
        if (line) {
          line.receivedQty += lineInput.receivedQty ?? lineInput.baseQty ?? 0;
        }
      }
      const po = await rawClient.purchaseOrder.update({
        where: { id: poId },
        data: { status: PurchaseOrderStatus.RECEIVED },
      });
      return { receipt, purchaseOrder: po };
    },
  };

  return {
    raw: rawClient,
    scoped: scopedClient,
    ping: async () => true,
    items,
    stockBalances,
    stockMovements,
    purchaseOrders,
    mcpActionRecords,
    itemsService,
    locationsService,
    inventoryService,
    suppliersService,
    purchaseOrdersService,
    staffService,
    organizationsService,
    workItemsService,
  };
}

describe("MCP Routes, Alias, SSE, Resources, OAuth 2.1 DCR & Inventory/Procurement Tools", () => {
  const store = createRoutesDcrStore();
  const redisMap = new Map<string, string>();
  let app: NestFastifyApplication;

  before(async () => {
    @Module({
      imports: [
        AuthModule.forRoot({
          auth,
          isGlobal: true,
          disableGlobalAuthGuard: true,
          disableTrustedOriginsCors: true,
          bodyParser: {
            json: { limit: "1mb" },
            urlencoded: { limit: "1mb", extended: false },
            rawBody: true,
          },
        }),
      ],
      controllers: [
        RootController,
        OAuthProviderController,
        OAuthClientsController,
        PatController,
        McpController,
        McpProtocolController,
      ],
      providers: [
        {
          provide: PrismaService,
          useValue: {
            raw: store.raw,
            scoped: store.scoped,
            ping: store.ping,
          },
        },
        {
          provide: RedisService,
          useValue: {
            getJson: async <T>(key: string): Promise<T | null> => {
              const raw = redisMap.get(key);
              return raw ? (JSON.parse(raw) as T) : null;
            },
            setJson: async (key: string, val: unknown) => {
              redisMap.set(key, JSON.stringify(val));
            },
            del: async (key: string) => {
              redisMap.delete(key);
            },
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
          useValue: { captureException: () => null, captureMessage: () => null },
        },
        { provide: AttachmentsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: ProductionEngineeringService, useValue: {} },
        { provide: ProductionService, useValue: {} },
        { provide: ProductionExecutionService, useValue: {} },
        { provide: StaffJobsService, useValue: {} },
        { provide: FulfillmentNotificationsService, useValue: {} },
        { provide: ItemsService, useValue: store.itemsService },
        { provide: LocationsService, useValue: store.locationsService },
        { provide: InventoryService, useValue: store.inventoryService },
        { provide: SuppliersService, useValue: store.suppliersService },
        { provide: PurchaseOrdersService, useValue: store.purchaseOrdersService },
        { provide: StaffService, useValue: store.staffService },
        { provide: OrganizationsService, useValue: store.organizationsService },
        { provide: WorkItemsService, useValue: store.workItemsService },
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
    class McpRoutesDcrTestModule {}

    app = await NestFactory.create<NestFastifyApplication>(
      McpRoutesDcrTestModule,
      new FastifyAdapter({ ignoreTrailingSlash: true, logger: false }),
      { bodyParser: false, logger: false },
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  after(async () => {
    await app?.close();
  });

  it("mounts McpModule in AppModule and advertises MCP + DCR endpoints in discovery & root service info", async () => {
    const appImports: unknown[] = Reflect.getMetadata("imports", AppModule) ?? [];
    assert.ok(appImports.includes(McpModule), "AppModule must import McpModule");

    const rootRes = await app.inject({ method: "GET", url: "/" });
    assert.equal(rootRes.statusCode, 200);
    const rootJson = rootRes.json();
    assert.equal(rootJson.endpoints.mcp, "/mcp");
    assert.equal(rootJson.endpoints.mcpRpc, "/api/v1/mcp/rpc");
    assert.equal(rootJson.endpoints.mcpTools, "/api/v1/mcp/tools");
    assert.equal(rootJson.endpoints.oauthRegister, "/api/v1/oauth/register");

    const asRes = await app.inject({
      method: "GET",
      url: "/.well-known/oauth-authorization-server",
    });
    assert.equal(asRes.statusCode, 200);
    assert.ok(asRes.json().registration_endpoint.endsWith("/api/v1/oauth/register"));

    const prRes = await app.inject({
      method: "GET",
      url: "/.well-known/oauth-protected-resource/mcp",
    });
    assert.equal(prRes.statusCode, 200);
    assert.equal(prRes.json().resource_name, "Scace ERP MCP Server");
    assert.ok(prRes.json().scopes_supported.includes("mcp:execute"));
  });

  it("returns RFC 9728 WWW-Authenticate Bearer resource_metadata on 401 for /mcp and /api/v1/mcp/rpc", async () => {
    for (const url of ["/mcp", "/api/v1/mcp/rpc"]) {
      const res = await app.inject({
        method: "POST",
        url,
        headers: { "content-type": "application/json" },
        payload: { jsonrpc: "2.0", id: 1, method: "initialize" },
      });
      assert.equal(res.statusCode, 401);
      const www = String(res.headers["www-authenticate"] ?? "");
      assert.ok(www.startsWith("Bearer resource_metadata="), `Expected Bearer resource_metadata for ${url}`);
      assert.ok(www.includes("/.well-known/oauth-protected-resource"));
    }
  });

  it("validates RFC 7591 DCR metadata and completes PKCE + confidential DCR auth to call /mcp and /api/v1/mcp/rpc", async () => {
    // Reject untrusted non-localhost plain HTTP redirect URI
    const badRedirectRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/register",
      headers: { "content-type": "application/json" },
      payload: {
        client_name: "Evil Client",
        redirect_uris: ["http://evil.example.com/callback"],
        token_endpoint_auth_method: "none",
      },
    });
    assert.equal(badRedirectRes.statusCode, 400);
    assert.equal(badRedirectRes.json().error, "invalid_redirect_uri");

    // 1. Register Public PKCE DCR client
    const dcrPublicRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/register",
      headers: { "content-type": "application/json" },
      payload: {
        client_name: "Claude Desktop Local MCP",
        redirect_uris: ["http://127.0.0.1:49200/oauth/cb"],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        scope: "openid profile offline_access mcp:read mcp:stageDraft mcp:execute item:read inventory:read location:read supplier:read purchaseOrder:read",
        organization_slug: "alpha-bakery",
      },
    });
    assert.equal(dcrPublicRes.statusCode, 201);
    const publicClient = dcrPublicRes.json();
    assert.ok(publicClient.client_id.startsWith("scace_dcr_"));
    assert.equal(publicClient.token_endpoint_auth_method, "none");
    assert.equal(publicClient.client_secret, undefined);

    // 2. Preview + Authorize + Exchange code + Refresh + Revoke
    const verifier = "dcr_pkce_verifier_high_entropy_0123456789abcdefgh";
    const challenge = sha256Base64Url(verifier);
    const previewRes = await app.inject({
      method: "GET",
      url: `/api/v1/oauth/authorize/preview?client_id=${encodeURIComponent(publicClient.client_id)}&redirect_uri=${encodeURIComponent("http://127.0.0.1:49200/oauth/cb")}&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256&scope=${encodeURIComponent("openid offline_access mcp:read mcp:execute item:read inventory:read")}`,
      headers: { authorization: "Bearer tok_alpha_owner" },
    });
    assert.equal(previewRes.statusCode, 200);
    assert.equal(previewRes.json().client.clientId, publicClient.client_id);

    const authzRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/authorize",
      headers: {
        authorization: "Bearer tok_alpha_owner",
        "x-organization-id": "org_alpha",
        "content-type": "application/json",
      },
      payload: {
        client_id: publicClient.client_id,
        redirect_uri: "http://127.0.0.1:49200/oauth/cb",
        code_challenge: challenge,
        code_challenge_method: "S256",
        state: "dcr-state-1",
        scope: "openid offline_access mcp:read mcp:execute item:read inventory:read location:read",
        responseMode: "json",
      },
    });
    assert.equal(authzRes.statusCode, 201);
    const code = authzRes.json().code;
    assert.ok(code.startsWith("scace_ac_"));

    const tokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: publicClient.client_id,
        code,
        redirect_uri: "http://127.0.0.1:49200/oauth/cb",
        code_verifier: verifier,
      }).toString(),
    });
    assert.equal(tokenRes.statusCode, 200);
    const tokenPayload = tokenRes.json();
    const decoded = decodeJwt(tokenPayload.access_token)!;
    const jwks = (await app.inject({ method: "GET", url: "/.well-known/jwks.json" })).json();
    assert.equal(verifyJwtSignature(decoded, jwks.keys[0]), true);

    // Refresh token rotation on DCR client
    const refreshRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: publicClient.client_id,
        refresh_token: tokenPayload.refresh_token,
      }).toString(),
    });
    assert.equal(refreshRes.statusCode, 200);
    const activeToken = refreshRes.json().access_token;

    // Cross-org isolation: org_alpha DCR token cannot access org_beta
    const crossOrgRes = await app.inject({
      method: "POST",
      url: "/mcp",
      headers: {
        authorization: `Bearer ${activeToken}`,
        "x-organization-id": "org_beta",
        "content-type": "application/json",
      },
      payload: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    assert.equal(crossOrgRes.statusCode, 403);

    // Revoke token -> subsequent /mcp call returns 401
    const revokeRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/revoke",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        client_id: publicClient.client_id,
        token: activeToken,
      }).toString(),
    });
    assert.equal(revokeRes.statusCode, 200);

    const postRevokeMcp = await app.inject({
      method: "POST",
      url: "/mcp",
      headers: {
        authorization: `Bearer ${activeToken}`,
        "x-organization-id": "org_alpha",
        "content-type": "application/json",
      },
      payload: { jsonrpc: "2.0", id: 2, method: "ping" },
    });
    assert.equal(postRevokeMcp.statusCode, 401);

    // 3. Confidential DCR client (client_secret_basic)
    const dcrConfRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/register",
      headers: { "content-type": "application/json" },
      payload: {
        client_name: "Hosted Workspace Connector",
        redirect_uris: ["https://connector.example.com/oauth/callback"],
        token_endpoint_auth_method: "client_secret_basic",
        grant_types: ["authorization_code", "refresh_token"],
        scope: "mcp:read mcp:execute item:read",
      },
    });
    assert.equal(dcrConfRes.statusCode, 201);
    const confClient = dcrConfRes.json();
    assert.ok(confClient.client_secret.startsWith("scace_sec_"));

    const challenge2 = sha256Base64Url(verifier);
    const authzConfRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/authorize",
      headers: {
        authorization: "Bearer tok_alpha_owner",
        "x-organization-id": "org_alpha",
        "content-type": "application/json",
      },
      payload: {
        client_id: confClient.client_id,
        redirect_uri: "https://connector.example.com/oauth/callback",
        code_challenge: challenge2,
        code_challenge_method: "S256",
        scope: "mcp:read mcp:execute item:read",
        responseMode: "json",
      },
    });
    assert.equal(authzConfRes.statusCode, 201);
    const confCode = authzConfRes.json().code;

    // Wrong Basic secret fails cleanly
    const badBasic = Buffer.from(
      `${encodeURIComponent(confClient.client_id)}:${encodeURIComponent("wrong_secret")}`,
    ).toString("base64");
    const badTokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: {
        authorization: `Basic ${badBasic}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        code: confCode,
        redirect_uri: "https://connector.example.com/oauth/callback",
        code_verifier: verifier,
      }).toString(),
    });
    assert.equal(badTokenRes.statusCode, 401);

    // Valid Basic secret succeeds & accesses /api/v1/mcp/rpc
    const goodBasic = Buffer.from(
      `${encodeURIComponent(confClient.client_id)}:${encodeURIComponent(confClient.client_secret)}`,
    ).toString("base64");
    const goodTokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: {
        authorization: `Basic ${goodBasic}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        code: confCode,
        redirect_uri: "https://connector.example.com/oauth/callback",
        code_verifier: verifier,
      }).toString(),
    });
    assert.equal(goodTokenRes.statusCode, 200);
    assert.equal(goodTokenRes.headers["cache-control"], "no-store");
    assert.equal(goodTokenRes.headers["pragma"], "no-cache");

    // Malformed percent-encoding in Basic header returns 401 (not 500 URIError)
    const malformedBasic = Buffer.from("%ZZ:bad").toString("base64");
    const malformedBasicRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: {
        authorization: `Basic ${malformedBasic}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        code: confCode,
        redirect_uri: "https://connector.example.com/oauth/callback",
        code_verifier: verifier,
      }).toString(),
    });
    assert.equal(malformedBasicRes.statusCode, 401);

    // Confidential DCR client registered as client_secret_basic can also refresh via client_secret_post
    const postRefreshRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: confClient.client_id,
        client_secret: confClient.client_secret,
        refresh_token: goodTokenRes.json().refresh_token,
      }).toString(),
    });
    assert.equal(postRefreshRes.statusCode, 200);
    assert.equal(postRefreshRes.headers["cache-control"], "no-store");

    // Case-insensitive "basic " header works cleanly
    const lowercaseBasicRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: {
        authorization: `basic ${goodBasic}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: postRefreshRes.json().refresh_token,
      }).toString(),
    });
    assert.equal(lowercaseBasicRes.statusCode, 200);

    const activeConfToken = lowercaseBasicRes.json().access_token;

    // MCP notifications/initialized must return HTTP 202 with an empty body
    const notifRes = await app.inject({
      method: "POST",
      url: "/mcp",
      headers: {
        authorization: `Bearer ${activeConfToken}`,
        "x-organization-id": "org_alpha",
        "content-type": "application/json",
      },
      payload: {
        jsonrpc: "2.0",
        method: "notifications/initialized",
      },
    });
    assert.equal(notifRes.statusCode, 202);
    assert.equal(notifRes.body, "");

    const rpcItemsRes = await app.inject({
      method: "POST",
      url: "/api/v1/mcp/rpc",
      headers: {
        authorization: `Bearer ${activeConfToken}`,
        "x-organization-id": "org_alpha",
        "content-type": "application/json",
      },
      payload: {
        jsonrpc: "2.0",
        id: 77,
        method: "tools/call",
        params: {
          name: "item_list_items",
          arguments: { limit: 10 },
        },
      },
    });
    assert.equal(rpcItemsRes.statusCode, 200);
    assert.equal(rpcItemsRes.json().result.isError, false);
    assert.equal(
      rpcItemsRes.json().result.structuredContent.result.items[0].sku,
      "FLOUR-25KG",
    );
  });

  it("emits Mcp-Session-Id without PostHog, supports SSE GET, DELETE session, and resources/list + resources/read", async () => {
    const authHeaders = {
      authorization: "Bearer tok_alpha_owner",
      "x-organization-id": "org_alpha",
    };

    const initRes = await app.inject({
      method: "POST",
      url: "/mcp",
      headers: { ...authHeaders, "content-type": "application/json" },
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { clientInfo: { name: "streamable-spec-client", version: "2.0" } },
      },
    });
    assert.equal(initRes.statusCode, 200);
    const sessionId = String(initRes.headers["mcp-session-id"] ?? "");
    assert.ok(sessionId.length > 0, "Expected Mcp-Session-Id even without PostHog");
    assert.equal(initRes.headers["mcp-protocol-version"], "2025-03-26");
    assert.deepEqual(initRes.json().result.capabilities.resources, {
      subscribe: false,
      listChanged: false,
    });

    // GET SSE negotiation returns ready event cleanly
    const sseRes = await app.inject({
      method: "GET",
      url: "/mcp",
      headers: {
        ...authHeaders,
        accept: "text/event-stream",
        "mcp-session-id": sessionId,
      },
    });
    assert.equal(sseRes.statusCode, 200);
    assert.ok(String(sseRes.headers["content-type"]).includes("text/event-stream"));
    assert.ok(sseRes.body.includes("event: ready"));

    // resources/list & resources/read on alias /api/v1/mcp/rpc
    const listResourcesRes = await app.inject({
      method: "POST",
      url: "/api/v1/mcp/rpc",
      headers: {
        ...authHeaders,
        "mcp-session-id": sessionId,
        "content-type": "application/json",
      },
      payload: { jsonrpc: "2.0", id: 2, method: "resources/list" },
    });
    assert.equal(listResourcesRes.statusCode, 200);
    assert.equal(listResourcesRes.headers["mcp-session-id"], sessionId);
    const uris = listResourcesRes.json().result.resources.map((r: any) => r.uri);
    assert.deepEqual(uris, [
      "scace://mcp/policy",
      "scace://mcp/tools",
      "scace://mcp/actions/pending",
    ]);

    for (const uri of uris) {
      const readRes = await app.inject({
        method: "POST",
        url: "/api/v1/mcp/rpc",
        headers: {
          ...authHeaders,
          "mcp-session-id": sessionId,
          "content-type": "application/json",
        },
        payload: { jsonrpc: "2.0", id: 3, method: "resources/read", params: { uri } },
      });
      assert.equal(readRes.statusCode, 200);
      const text = readRes.json().result.contents[0].text;
      const parsed = JSON.parse(text);
      assert.equal(parsed.organizationId, "org_alpha");
    }

    // DELETE terminates session cleanly
    const delRes = await app.inject({
      method: "DELETE",
      url: "/mcp",
      headers: { ...authHeaders, "mcp-session-id": sessionId },
    });
    assert.equal(delRes.statusCode, 200);
    assert.equal(delRes.json().terminated, true);
    assert.equal(delRes.json().sessionId, sessionId);
  });

  it("executes location, catalog item, inventory balance/adjustment, and procurement tools with draft staging and undo", async () => {
    const authHeaders = {
      authorization: "Bearer tok_alpha_owner",
      "x-organization-id": "org_alpha",
      "content-type": "application/json",
    };

    const callRpc = async (name: string, args: Record<string, unknown>, mode?: "DRAFT" | "DIRECT" | "AUTO") => {
      const res = await app.inject({
        method: "POST",
        url: "/mcp",
        headers: authHeaders,
        payload: {
          jsonrpc: "2.0",
          id: Math.floor(Math.random() * 10000),
          method: "tools/call",
          params: { name, arguments: args, ...(mode ? { mode } : {}) },
        },
      });
      assert.equal(res.statusCode, 200);
      return res.json().result.structuredContent;
    };

    // Read-only governance & organization visibility tools
    const polSummary = await callRpc("mcp_get_policy", {});
    assert.equal(
      polSummary.result.effectivePolicy.executionMode,
      McpExecutionMode.APPROVAL_REQUIRED,
    );

    const locs = await callRpc("location_list_locations", {});
    assert.equal(locs.result.locations.length, 2);

    const bals = await callRpc("inventory_list_balances", { locationId: "loc_hq" });
    assert.equal(bals.result.balances[0].onHandQty, 40);

    const sups = await callRpc("procurement_list_suppliers", {});
    assert.equal(sups.result.suppliers[0].code, "MILL-01");

    // Default APPROVAL_REQUIRED stages item_create_item as a draft for approval
    const stagedItem = await callRpc("item_create_item", {
      sku: "YEAST-500G",
      name: "Instant Baker Yeast 500g",
      type: "RAW_MATERIAL",
      costPriceCents: 450,
    });
    assert.equal(stagedItem.outcome, "STAGED_DRAFT");
    assert.equal(stagedItem.action.status, McpActionStatus.PENDING_APPROVAL);

    // Review & publish staged item creation
    const pubItemRes = await app.inject({
      method: "POST",
      url: `/api/v1/mcp/actions/${stagedItem.action.id}/review`,
      headers: authHeaders,
      payload: { approve: true, publishNow: true, note: "Approve SKU" },
    });
    assert.equal(pubItemRes.statusCode, 201);
    const createdItemId = pubItemRes.json().action.targetEntityId;
    assert.equal(store.items.get(createdItemId).status, ItemStatus.ACTIVE);

    // Inspect action via mcp_get_action
    const fetchedAction = await callRpc("mcp_get_action", {
      actionId: stagedItem.action.id,
    });
    assert.equal(fetchedAction.result.status, McpActionStatus.PUBLISHED);

    // Enable DIRECT_ALLOWED to exercise direct execution + undo across item, stock, and PO flows
    await app.inject({
      method: "PUT",
      url: "/api/v1/mcp/policy",
      headers: authHeaders,
      payload: { defaultExecutionMode: McpExecutionMode.DIRECT_ALLOWED, highRiskTools: [] },
    });

    // Update created item -> undo restores original name & price
    const updItem = await callRpc(
      "item_update_item",
      {
        itemId: createdItemId,
        name: "Yeast Bulk Updated",
        costPriceCents: 525,
      },
      "DIRECT",
    );
    assert.equal(store.items.get(createdItemId).name, "Yeast Bulk Updated");
    await callRpc("mcp_undo_action", { actionId: updItem.action.id, reason: "Revert price typo" });
    assert.equal(store.items.get(createdItemId).name, "Instant Baker Yeast 500g");
    assert.equal(store.items.get(createdItemId).costPriceCents, 450);

    // Undo created item -> archives item
    await callRpc("mcp_undo_action", { actionId: stagedItem.action.id, reason: "Archive test SKU" });
    assert.equal(store.items.get(createdItemId).status, ItemStatus.ARCHIVED);

    // Stock adjustment -> movement logged -> undo reverses delta
    const adjRes = await callRpc(
      "inventory_adjust_stock",
      {
        itemId: "item_flour",
        locationId: "loc_hq",
        quantityDelta: 15,
        reason: "Cycle count recount gain",
      },
      "DIRECT",
    );
    assert.equal(store.stockBalances.get("bal_flour_hq").onHandQty, 55);
    const movs = await callRpc("inventory_list_movements", { itemId: "item_flour" });
    assert.ok(movs.result.movements.length >= 1);

    await callRpc("mcp_undo_action", { actionId: adjRes.action.id, reason: "Revert recount" });
    assert.equal(store.stockBalances.get("bal_flour_hq").onHandQty, 40);

    // Procurement lifecycle: create PO -> submit PO -> undo submit -> re-submit -> receive goods -> cancel another PO
    const createPo = await callRpc(
      "procurement_create_purchase_order",
      {
        supplierId: "sup_mill",
        locationId: "loc_hq",
        lines: [{ itemId: "item_flour", orderedQty: 20, unitCostCents: 2000 }],
      },
      "DIRECT",
    );
    const poId = createPo.action.targetEntityId;
    assert.equal(store.purchaseOrders.get(poId).status, PurchaseOrderStatus.DRAFT);

    const submitPo = await callRpc("procurement_submit_purchase_order", { poId }, "DIRECT");
    assert.equal(store.purchaseOrders.get(poId).status, PurchaseOrderStatus.SUBMITTED);

    await callRpc("mcp_undo_action", { actionId: submitPo.action.id, reason: "Hold PO" });
    assert.equal(store.purchaseOrders.get(poId).status, PurchaseOrderStatus.DRAFT);

    await callRpc("procurement_submit_purchase_order", { poId }, "DIRECT");
    const poDetail = await callRpc("procurement_get_purchase_order", { poId });
    const poLineId = poDetail.result.lines[0].id;
    assert.equal(poDetail.result.status, PurchaseOrderStatus.SUBMITTED);

    const recvPo = await callRpc(
      "procurement_receive_goods",
      {
        poId,
        lines: [{ purchaseOrderLineId: poLineId, receivedQty: 20 }],
      },
      "DIRECT",
    );
    assert.equal(recvPo.outcome, "EXECUTED");
    assert.equal(store.purchaseOrders.get(poId).status, PurchaseOrderStatus.RECEIVED);

    // Create another PO & cancel it
    const createPo2 = await callRpc(
      "procurement_create_purchase_order",
      {
        supplierId: "sup_mill",
        locationId: "loc_hq",
        lines: [{ itemId: "item_flour", orderedQty: 5 }],
      },
      "DIRECT",
    );
    const poId2 = createPo2.action.targetEntityId;
    await callRpc("procurement_cancel_purchase_order", { poId: poId2, reason: "Duplicate PO" }, "DIRECT");
    assert.equal(store.purchaseOrders.get(poId2).status, PurchaseOrderStatus.CANCELLED);
  });

  it("exposes all role-permitted tools for MCP-only scopes, enforces explicit domain restrictions, and runs organization/location/staff/service tools with undo", async () => {
    const authHeaders = {
      authorization: "Bearer tok_alpha_owner",
      "x-organization-id": "org_alpha",
      "content-type": "application/json",
    };

    // 1. Register a DCR client with ONLY MCP governance scopes (no explicit domain scopes)
    const dcrRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/register",
      headers: { "content-type": "application/json" },
      payload: {
        client_name: "Claude Desktop MCP Only Scopes",
        redirect_uris: ["http://127.0.0.1:49211/oauth/cb"],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        scope: "mcp:read mcp:stageDraft mcp:execute mcp:undo",
      },
    });
    assert.equal(dcrRes.statusCode, 201);
    const client = dcrRes.json();

    const verifier = "mcp_only_scope_pkce_verifier_0123456789abcdefghijk";
    const challenge = sha256Base64Url(verifier);
    const authzRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/authorize",
      headers: authHeaders,
      payload: {
        client_id: client.client_id,
        redirect_uri: "http://127.0.0.1:49211/oauth/cb",
        code_challenge: challenge,
        code_challenge_method: "S256",
        scope: "mcp:read mcp:stageDraft mcp:execute mcp:undo",
        responseMode: "json",
      },
    });
    assert.equal(authzRes.statusCode, 201);
    const tokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code: authzRes.json().code,
        redirect_uri: "http://127.0.0.1:49211/oauth/cb",
        code_verifier: verifier,
      }).toString(),
    });
    assert.equal(tokenRes.statusCode, 200);
    const mcpOnlyToken = tokenRes.json().access_token;

    const listRes = await app.inject({
      method: "POST",
      url: "/mcp",
      headers: {
        authorization: `Bearer ${mcpOnlyToken}`,
        "x-organization-id": "org_alpha",
        "content-type": "application/json",
      },
      payload: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    assert.equal(listRes.statusCode, 200);
    const toolNames = new Set<string>(
      listRes.json().result.tools.map((t: any) => t.name),
    );
    assert.ok(toolNames.size > 40, `Expected >40 tools, got ${toolNames.size}`);
    for (const expected of [
      "organization_get_details",
      "organization_update_settings",
      "organization_list_members",
      "location_create_location",
      "staff_create_staff",
      "item_create_item",
      "service_create_service",
      "service_list_services",
      "shift_create_shift",
      "shift_get_shift",
      "shift_list_templates",
      "shift_create_template",
      "shift_update_template",
      "work_item_list_tasks",
      "work_item_get_task",
      "work_item_create_task",
      "work_item_update_task",
      "work_item_assign_task",
      "work_item_update_status",
    ]) {
      assert.ok(toolNames.has(expected), `Missing tool ${expected}`);
    }

    // 2. Explicit domain scope restriction (only item:read) narrows visible domain tools
    const scopedDcrRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/register",
      headers: { "content-type": "application/json" },
      payload: {
        client_name: "Restricted Read-Only Item Agent",
        redirect_uris: ["http://127.0.0.1:49212/oauth/cb"],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code"],
        scope: "mcp:read item:read",
      },
    });
    assert.equal(scopedDcrRes.statusCode, 201);
    const scopedClient = scopedDcrRes.json();
    const scopedAuthz = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/authorize",
      headers: authHeaders,
      payload: {
        client_id: scopedClient.client_id,
        redirect_uri: "http://127.0.0.1:49212/oauth/cb",
        code_challenge: challenge,
        code_challenge_method: "S256",
        scope: "mcp:read item:read",
        responseMode: "json",
      },
    });
    const scopedTokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: scopedClient.client_id,
        code: scopedAuthz.json().code,
        redirect_uri: "http://127.0.0.1:49212/oauth/cb",
        code_verifier: verifier,
      }).toString(),
    });
    const restrictedList = await app.inject({
      method: "POST",
      url: "/mcp",
      headers: {
        authorization: `Bearer ${scopedTokenRes.json().access_token}`,
        "x-organization-id": "org_alpha",
        "content-type": "application/json",
      },
      payload: { jsonrpc: "2.0", id: 2, method: "tools/list" },
    });
    const restrictedNames = new Set<string>(
      restrictedList.json().result.tools.map((t: any) => t.name),
    );
    assert.ok(restrictedNames.has("item_list_items"));
    assert.ok(restrictedNames.has("service_list_services"));
    assert.ok(!restrictedNames.has("item_create_item"));
    assert.ok(!restrictedNames.has("location_create_location"));

    // 3. Execute new tools directly and verify undo rollback
    const callRpc = async (name: string, args: Record<string, unknown>, mode?: "DIRECT") => {
      const res = await app.inject({
        method: "POST",
        url: "/mcp",
        headers: {
          authorization: `Bearer ${mcpOnlyToken}`,
          "x-organization-id": "org_alpha",
          "content-type": "application/json",
        },
        payload: {
          jsonrpc: "2.0",
          id: Math.floor(Math.random() * 10000),
          method: "tools/call",
          params: { name, arguments: args, ...(mode ? { mode } : {}) },
        },
      });
      assert.equal(res.statusCode, 200);
      return res.json().result.structuredContent;
    };

    const orgDetails = await callRpc("organization_get_details", {});
    assert.equal(orgDetails.result.organization.id, "org_alpha");

    const membersRes = await callRpc("organization_list_members", {});
    assert.ok(membersRes.result.total >= 1);

    const settingsMut = await callRpc(
      "organization_update_settings",
      { companyLegalName: "Alpha Bakery Group", defaultCurrency: "EUR" },
      "DIRECT",
    );
    assert.equal(settingsMut.outcome, "EXECUTED");
    assert.equal(settingsMut.result.companyLegalName, "Alpha Bakery Group");
    await callRpc("mcp_undo_action", { actionId: settingsMut.action.id, reason: "Revert name" });
    const orgAfterUndo = await callRpc("organization_get_details", {});
    assert.equal(orgAfterUndo.result.settings.companyLegalName, "Alpha Bakery LLC");

    const locMut = await callRpc(
      "location_create_location",
      { code: "BR-WEST", name: "Westside Branch", type: "RETAIL_STORE" },
      "DIRECT",
    );
    assert.equal(locMut.outcome, "EXECUTED");
    await callRpc("mcp_undo_action", { actionId: locMut.action.id, reason: "Cancel branch" });

    const staffMut = await callRpc(
      "staff_create_staff",
      {
        firstName: "Maya",
        lastName: "Patel",
        workEmail: "maya.patel@alpha.test",
        jobTitle: "Head Baker",
      },
      "DIRECT",
    );
    assert.equal(staffMut.outcome, "EXECUTED");
    const staffId = staffMut.action.targetEntityId;
    const fetchedStaff = await callRpc("staff_get_staff", { staffId });
    assert.equal(fetchedStaff.result.workEmail, "maya.patel@alpha.test");
    await callRpc("mcp_undo_action", { actionId: staffMut.action.id, reason: "Undo hire" });
    const afterOffboard = await callRpc("staff_get_staff", { staffId });
    assert.equal(afterOffboard.result.status, StaffStatus.OFFBOARDED);

    const svcMut = await callRpc(
      "service_create_service",
      { name: "Private Catering", salePriceCents: 25000, unitOfMeasure: "EVENT" },
      "DIRECT",
    );
    assert.equal(svcMut.outcome, "EXECUTED");
    const svcs = await callRpc("service_list_services", {});
    assert.ok(svcs.result.items.some((i: any) => i.name === "Private Catering"));

    // 4. Schedule, update, assign, transition, and undo a user task (WorkItem)
    const createTaskMut = await callRpc(
      "work_item_create_task",
      {
        title: "Prep sourdough starter",
        priority: WorkItemPriority.HIGH,
        assignedStaffId: staffId,
        estimatedMinutes: 45,
        scheduledStartAt: "2027-01-05T06:00:00.000Z",
        scheduledEndAt: "2027-01-05T06:45:00.000Z",
        dueAt: "2027-01-05T07:00:00.000Z",
      },
      "DIRECT",
    );
    assert.equal(createTaskMut.outcome, "EXECUTED");
    const workItemId = createTaskMut.action.targetEntityId;

    const taskList = await callRpc("work_item_list_tasks", { assignedStaffId: staffId });
    assert.ok(taskList.result.items.some((w: any) => w.id === workItemId));

    const updTask = await callRpc(
      "work_item_update_task",
      { workItemId, priority: WorkItemPriority.URGENT, estimatedMinutes: 60 },
      "DIRECT",
    );
    assert.equal(updTask.result.priority, WorkItemPriority.URGENT);
    await callRpc("mcp_undo_action", { actionId: updTask.action.id, reason: "Revert priority" });
    assert.equal((await callRpc("work_item_get_task", { workItemId })).result.priority, WorkItemPriority.HIGH);

    const assignTask = await callRpc(
      "work_item_assign_task",
      { workItemId, assignedStaffId: null },
      "DIRECT",
    );
    assert.equal(assignTask.result.assignedStaffId, null);
    await callRpc("mcp_undo_action", { actionId: assignTask.action.id, reason: "Restore assignee" });
    assert.equal((await callRpc("work_item_get_task", { workItemId })).result.assignedStaffId, staffId);

    const statusTask = await callRpc(
      "work_item_update_status",
      { workItemId, status: WorkItemStatus.DONE, completionOutcome: WorkItemOutcome.ON_TIME },
      "DIRECT",
    );
    assert.equal(statusTask.result.status, WorkItemStatus.DONE);
    await callRpc("mcp_undo_action", { actionId: statusTask.action.id, reason: "Reopen task" });
    assert.equal((await callRpc("work_item_get_task", { workItemId })).result.status, WorkItemStatus.TODO);

    await callRpc("mcp_undo_action", { actionId: createTaskMut.action.id, reason: "Cancel task" });
    assert.equal((await callRpc("work_item_get_task", { workItemId })).result.status, WorkItemStatus.CANCELLED);

    // 5. Create, list, update, and undo a reusable shift template
    const createTplMut = await callRpc(
      "shift_create_template",
      {
        code: "AM-BAKE",
        name: "Morning Baker",
        startTime: "05:00",
        endTime: "13:00",
        breakMinutes: 30,
        requiredSkills: ["baking"],
      },
      "DIRECT",
    );
    assert.equal(createTplMut.outcome, "EXECUTED");
    const templateId = createTplMut.action.targetEntityId;

    const tplList = await callRpc("shift_list_templates", {});
    assert.ok(tplList.result.items.some((t: any) => t.id === templateId));

    const updTpl = await callRpc(
      "shift_update_template",
      { templateId, name: "Early Morning Baker", breakMinutes: 45 },
      "DIRECT",
    );
    assert.equal(updTpl.result.name, "Early Morning Baker");
    await callRpc("mcp_undo_action", { actionId: updTpl.action.id, reason: "Revert template name" });
    const tplAfterUndo = await callRpc("shift_list_templates", { includeInactive: true });
    assert.equal(
      tplAfterUndo.result.items.find((t: any) => t.id === templateId).name,
      "Morning Baker",
    );

    await callRpc("mcp_undo_action", { actionId: createTplMut.action.id, reason: "Deactivate template" });
    const activeTplsAfterUndo = await callRpc("shift_list_templates", {});
    assert.ok(!activeTplsAfterUndo.result.items.some((t: any) => t.id === templateId));
  });
});
