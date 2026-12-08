import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import {
  AddonChargeScope,
  AddonSelectionMode,
  BomIssueMethod,
  BomStatus,
  CustomerAccountStatus,
  CustomerStatus,
  CustomerType,
  ItemStatus,
  ItemType,
  ItemVariantKind,
  LocationStatus,
  LocationType,
  LotAllocationStrategy,
  OrderChannel,
  OrderStatus,
  OrderType,
  OverheadAllocationType,
  ProductionBatchStatus,
  RoutingStatus,
  StaffShiftStatus,
  StaffStatus,
  SubAssemblyStrategy,
  VariantOptionDisplayType,
  WorkCenterStatus,
  withOrganizationIsolation,
  type PrismaClient,
} from "@scace/db";
import { AddonsController } from "../addons/addons.controller.js";
import { AddonsService } from "../addons/addons.service.js";
import { auth } from "../auth/auth.config.js";
import { OAuthClientsService } from "../auth/oauth-clients.service.js";
import { OAuthProviderService } from "../auth/oauth-provider.service.js";
import { PatService } from "../auth/pat.service.js";
import { getResolvedPermissionsForRole } from "../auth/permissions.js";
import { UnifiedAuthGuard } from "../auth/unified-auth.guard.js";
import { CrmBridgeService } from "../crm/crm-bridge.service.js";
import { CrmConnectionService } from "../crm/crm-connection.service.js";
import { CustomerMatesClient } from "../crm/customermates.client.js";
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
import { ItemsController } from "../items/items.controller.js";
import { ItemsService } from "../items/items.service.js";
import { InventoryService } from "../locations/inventory.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { EnterpriseExceptionFilter } from "../observability/enterprise-exception.filter.js";
import { SentryService } from "../observability/sentry.service.js";
import { OrderPlanningController } from "../order-planning/order-planning.controller.js";
import { OrderPlanningService } from "../order-planning/order-planning.service.js";
import { InvoicesPaymentsService } from "../orders/invoices-payments.service.js";
import { OrdersController } from "../orders/orders.controller.js";
import { OrdersService } from "../orders/orders.service.js";
import { MpesaPaymentService } from "../payments/mpesa-payment.service.js";
import { PricingCatalogService } from "../pricing/pricing-catalog.service.js";
import { PricingEngineService } from "../pricing/pricing-engine.service.js";
import { PricingController } from "../pricing/pricing.controller.js";
import { ProductionEngineeringService } from "../production/engineering.service.js";
import { ProductionEngineeringController } from "../production/engineering.controller.js";
import { ProductionExecutionService } from "../production/production-execution.service.js";
import { ProductionController } from "../production/production.controller.js";
import { ProductionService } from "../production/production.service.js";
import { RedisService } from "../redis/redis.service.js";
import { AttachmentsService } from "../storage/attachments.service.js";
import { VariantsController } from "./variants.controller.js";
import { VariantsService } from "./variants.service.js";

function createInMemoryStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const futureDay = new Date(Date.now() + 3 * 86_400_000);
  futureDay.setUTCHours(9, 0, 0, 0);
  const shiftStart = new Date(futureDay.getTime() - 3_600_000);
  const shiftEnd = new Date(futureDay.getTime() + 9 * 3_600_000);

  const organizations = new Map<string, any>([
    ["org_1", { id: "org_1", name: "Artisan Bakery", slug: "artisan-bakery" }],
    ["org_2", { id: "org_2", name: "Rival Roasters", slug: "rival-roasters" }],
  ]);

  const organizationSettings = new Map<string, any>([
    [
      "set_1",
      {
        id: "set_1",
        organizationId: "org_1",
        defaultCurrency: "USD",
        companyLegalName: "Artisan Bakery LLC",
      },
    ],
    [
      "set_2",
      {
        id: "set_2",
        organizationId: "org_2",
        defaultCurrency: "USD",
        companyLegalName: "Rival Roasters LLC",
      },
    ],
  ]);

  const users = new Map<string, any>([
    [
      "user_owner",
      {
        id: "user_owner",
        email: "owner@bakery.test",
        name: "Bakery Owner",
        emailVerified: true,
        role: "admin",
      },
    ],
    [
      "user_viewer",
      {
        id: "user_viewer",
        email: "viewer@bakery.test",
        name: "Bakery Viewer",
        emailVerified: true,
        role: "user",
      },
    ],
    [
      "user_org2",
      {
        id: "user_org2",
        email: "owner@rival.test",
        name: "Rival Owner",
        emailVerified: true,
        role: "admin",
      },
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
    [
      "mem_org2",
      {
        id: "mem_org2",
        organizationId: "org_2",
        userId: "user_org2",
        role: "owner",
        permissions: getResolvedPermissionsForRole("owner"),
        createdAt: new Date("2026-01-03T00:00:00Z"),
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
    [
      "sess_org2",
      {
        id: "sess_org2",
        token: "tok_org2",
        userId: "user_org2",
        activeOrganizationId: "org_2",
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
        code: "BAKERY-HQ",
        name: "Main Bakery Kitchen",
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
        type: CustomerType.INDIVIDUAL,
        status: CustomerStatus.ACTIVE,
        name: "Maya Lin",
        companyName: null,
        email: "maya@customer.test",
        phone: "+15551002000",
        taxId: null,
        currency: "USD",
        customerSegment: "RETAIL",
        externalAccountId: null,
        externalCompanyId: null,
        externalContactId: null,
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
        email: "maya@customer.test",
        phone: "+15551002000",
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
  ]);

  const items = new Map<string, any>([
    [
      "raw_flour",
      {
        id: "raw_flour",
        organizationId: "org_1",
        sku: "RAW-FLOUR-KG",
        name: "Organic Cake Flour (kg)",
        description: null,
        type: ItemType.RAW_MATERIAL,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        parentItemId: null,
        variantKey: null,
        inheritParentPricing: false,
        unitOfMeasure: "kg",
        currency: "USD",
        salePriceCents: 0,
        costPriceCents: 200,
        trackInventory: true,
        allowNegativeStock: false,
        reorderPoint: null,
        trackExpiry: false,
        shelfLifeDays: null,
        expiryWarningDays: null,
        expiryCriticalDays: null,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        isBundle: false,
        tags: [],
        metadata: null,
        version: 1,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "raw_strawberries",
      {
        id: "raw_strawberries",
        organizationId: "org_1",
        sku: "RAW-STRAWBERRY",
        name: "Fresh Strawberries (portion)",
        description: null,
        type: ItemType.RAW_MATERIAL,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        parentItemId: null,
        variantKey: null,
        inheritParentPricing: false,
        unitOfMeasure: "portion",
        currency: "USD",
        salePriceCents: 0,
        costPriceCents: 120,
        trackInventory: true,
        allowNegativeStock: false,
        reorderPoint: null,
        trackExpiry: false,
        shelfLifeDays: null,
        expiryWarningDays: null,
        expiryCriticalDays: null,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        isBundle: false,
        tags: [],
        metadata: null,
        version: 1,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "raw_gold_leaf",
      {
        id: "raw_gold_leaf",
        organizationId: "org_1",
        sku: "RAW-GOLD-LEAF",
        name: "Edible Gold Leaf Sheet",
        description: null,
        type: ItemType.CONSUMABLE,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
        parentItemId: null,
        variantKey: null,
        inheritParentPricing: false,
        unitOfMeasure: "sheet",
        currency: "USD",
        salePriceCents: 0,
        costPriceCents: 300,
        trackInventory: true,
        allowNegativeStock: false,
        reorderPoint: null,
        trackExpiry: false,
        shelfLifeDays: null,
        expiryWarningDays: null,
        expiryCriticalDays: null,
        lotAllocationStrategy: LotAllocationStrategy.FIFO,
        isBundle: false,
        tags: [],
        metadata: null,
        version: 1,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
  ]);

  const itemPacks = new Map<string, any>();
  const itemRevisions = new Map<string, any>();
  const variantOptions = new Map<string, any>();
  const variantOptionValues = new Map<string, any>();
  const itemTemplateOptions = new Map<string, any>();
  const itemTemplateOptionValues = new Map<string, any>();
  const itemVariantAttributes = new Map<string, any>();

  const addonGroups = new Map<string, any>();
  const addonOptions = new Map<string, any>();
  const itemAddonGroups = new Map<string, any>();
  const itemAddonOptionOverrides = new Map<string, any>();

  const itemBundleComponents = new Map<string, any>();
  const servicePlans = new Map<string, any>();
  const supplierItems = new Map<string, any>();
  const priceBooks = new Map<string, any>();
  const discountRules = new Map<string, any>();

  const stockBalances = new Map<string, any>([
    [
      "sb_flour",
      {
        id: "sb_flour",
        organizationId: "org_1",
        itemId: "raw_flour",
        locationId: "loc_1",
        onHandQty: 500,
        reservedQty: 0,
        updatedAt: new Date(),
      },
    ],
    [
      "sb_straw",
      {
        id: "sb_straw",
        organizationId: "org_1",
        itemId: "raw_strawberries",
        locationId: "loc_1",
        onHandQty: 100,
        reservedQty: 0,
        updatedAt: new Date(),
      },
    ],
    [
      "sb_gold",
      {
        id: "sb_gold",
        organizationId: "org_1",
        itemId: "raw_gold_leaf",
        locationId: "loc_1",
        onHandQty: 50,
        reservedQty: 0,
        updatedAt: new Date(),
      },
    ],
  ]);

  const stockLots = new Map<string, any>();
  const stockMovements: any[] = [];

  const workCenters = new Map<string, any>([
    [
      "wc_bake",
      {
        id: "wc_bake",
        organizationId: "org_1",
        locationId: "loc_1",
        code: "WC-BAKE",
        name: "Main Ovens & Decorating Bench",
        description: null,
        status: WorkCenterStatus.ACTIVE,
        isActive: true,
        dailyCapacityMinutes: 960,
        hourlyLaborRateCents: 2400,
        hourlyMachineRateCents: 1200,
        overheadRateCents: 600,
        overheadType: OverheadAllocationType.FIXED_PER_HOUR,
        metadata: null,
      },
    ],
  ]);

  const billOfMaterials = new Map<string, any>();
  const bomLines = new Map<string, any>();
  const routings = new Map<string, any>();
  const routingOperations = new Map<string, any>();

  const orders = new Map<string, any>();
  const orderLines = new Map<string, any>();
  const orderLineAddons = new Map<string, any>();
  const orderFulfillments = new Map<string, any>();
  const orderCapacityReservations = new Map<string, any>();
  const capacityPolicies = new Map<string, any>([
    [
      "cpol_1",
      {
        id: "cpol_1",
        organizationId: "org_1",
        locationId: "loc_1",
        slotDurationMinutes: 60,
        maxUnitsPerSlot: 50,
        maxOrdersPerSlot: 20,
        maxUtilizationPercent: 95,
        preorderLeadDays: 0,
        customLeadDays: 0,
        isActive: true,
      },
    ],
  ]);

  const staffProfiles = new Map<string, any>([
    [
      "st_1",
      {
        id: "st_1",
        organizationId: "org_1",
        userId: "user_owner",
        status: StaffStatus.ACTIVE,
        skills: ["DECORATING", "BAKING"],
      },
    ],
  ]);
  const staffShifts = new Map<string, any>([
    [
      "sh_1",
      {
        id: "sh_1",
        organizationId: "org_1",
        staffProfileId: "st_1",
        locationId: "loc_1",
        status: StaffShiftStatus.PUBLISHED,
        startsAt: shiftStart,
        endsAt: shiftEnd,
      },
    ],
  ]);
  const staffTimeOffs = new Map<string, any>();
  const staffJobs = new Map<string, any>();
  const workItems = new Map<string, any>();

  const customerPayments = new Map<string, any>();
  const paymentReceipts = new Map<string, any>();
  const salesInvoices = new Map<string, any>();

  const productionBatches = new Map<string, any>();
  const productionBatchAddons = new Map<string, any>();
  const productionReservations = new Map<string, any>();
  const productionOperations = new Map<string, any>();
  const productionQcCheckpoints = new Map<string, any>();
  const productionOutputs = new Map<string, any>();
  const auditLogs: any[] = [];

  function matchesWhere(row: any, where: any): boolean {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === "AND") {
        if (!(v as any[]).every((sub) => matchesWhere(row, sub))) return false;
        continue;
      }
      if (k === "OR") {
        if (!(v as any[]).some((sub) => matchesWhere(row, sub))) return false;
        continue;
      }
      if (k === "NOT") {
        const list = Array.isArray(v) ? v : [v];
        if (list.some((sub) => matchesWhere(row, sub))) return false;
        continue;
      }
      // Relation filters
      if (k === "variantAttributes" && v && typeof v === "object") {
        const attrs = [...itemVariantAttributes.values()].filter(
          (a) => a.variantItemId === row.id,
        );
        if ((v as any).some && !attrs.some((a) => matchesWhere(a, (v as any).some))) {
          return false;
        }
        continue;
      }
      if (k === "itemAddonGroups" && v && typeof v === "object") {
        const binds = [...itemAddonGroups.values()].filter(
          (b) => b.itemId === row.id,
        );
        if ((v as any).some && !binds.some((b) => matchesWhere(b, (v as any).some))) {
          return false;
        }
        continue;
      }
      if (k === "item" && v && typeof v === "object") {
        const itm = items.get(row.itemId);
        if (!itm || !matchesWhere(itm, v)) return false;
        continue;
      }
      if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
        const cond = v as Record<string, any>;
        if ("in" in cond) {
          if (!cond.in.includes(row[k])) return false;
          continue;
        }
        if ("notIn" in cond) {
          if (cond.notIn.includes(row[k])) return false;
          continue;
        }
        if ("not" in cond) {
          if (row[k] === cond.not) return false;
          continue;
        }
        if ("contains" in cond) {
          const hay = String(row[k] ?? "").toLowerCase();
          const needle = String(cond.contains).toLowerCase();
          if (!hay.includes(needle)) return false;
          continue;
        }
        if ("gte" in cond && !(row[k] >= cond.gte)) return false;
        if ("lte" in cond && !(row[k] <= cond.lte)) return false;
        if ("gt" in cond && !(row[k] > cond.gt)) return false;
        if ("lt" in cond && !(row[k] < cond.lt)) return false;
        if ("equals" in cond && row[k] !== cond.equals) return false;
        if ("gte" in cond || "lte" in cond || "gt" in cond || "lt" in cond || "equals" in cond) {
          continue;
        }
      }
      if (row[k] !== v) return false;
    }
    return true;
  }

  function hydrateVariantAttr(attr: any) {
    return {
      ...attr,
      option: variantOptions.get(attr.optionId) ?? null,
      optionValue: variantOptionValues.get(attr.optionValueId) ?? null,
    };
  }

  function hydrateItem(item: any, include?: any): any {
    if (!item) return null;
    const out: any = { ...item };
    if (include?.parentItem) {
      out.parentItem = item.parentItemId
        ? hydrateItem(items.get(item.parentItemId))
        : null;
    }
    if (include?.variantAttributes) {
      out.variantAttributes = [...itemVariantAttributes.values()]
        .filter((a) => a.variantItemId === item.id)
        .map(hydrateVariantAttr);
    }
    if (include?.templateOptions) {
      out.templateOptions = [...itemTemplateOptions.values()]
        .filter((vo) => vo.templateItemId === item.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(hydrateTemplateOption);
    }
    if (include?.variants) {
      out.variants = [...items.values()]
        .filter((v) => v.parentItemId === item.id)
        .map((v) => hydrateItem(v, { variantAttributes: true }));
    }
    if (include?.packs) {
      out.packs = [...itemPacks.values()].filter((p) => p.itemId === item.id);
    }
    if (include?.stockBalances) {
      out.stockBalances = [...stockBalances.values()]
        .filter((sb) => sb.itemId === item.id)
        .map((sb) => ({ ...sb, location: locations.get(sb.locationId) ?? null }));
    }
    if (include?._count) {
      out._count = {
        variants: [...items.values()].filter((v) => v.parentItemId === item.id).length,
      };
    }
    return out;
  }

  function hydrateOption(opt: any) {
    if (!opt) return null;
    return {
      ...opt,
      values: [...variantOptionValues.values()]
        .filter((v) => v.optionId === opt.id)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    };
  }

  function hydrateTemplateOption(tplOpt: any) {
    if (!tplOpt) return null;
    return {
      ...tplOpt,
      option: hydrateOption(variantOptions.get(tplOpt.optionId)),
      allowedValues: [...itemTemplateOptionValues.values()]
        .filter((av) => av.itemTemplateOptionId === tplOpt.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((av) => ({
          ...av,
          optionValue: variantOptionValues.get(av.optionValueId) ?? null,
        })),
    };
  }

  function hydrateAddonOption(opt: any) {
    if (!opt) return null;
    return {
      ...opt,
      componentItem: opt.componentItemId ? items.get(opt.componentItemId) ?? null : null,
      componentPack: opt.componentPackId ? itemPacks.get(opt.componentPackId) ?? null : null,
    };
  }

  function hydrateAddonGroup(group: any) {
    if (!group) return null;
    const options = [...addonOptions.values()]
      .filter((o) => o.addonGroupId === group.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(hydrateAddonOption);
    const bindingsCount = [...itemAddonGroups.values()].filter(
      (b) => b.addonGroupId === group.id,
    ).length;
    return {
      ...group,
      options,
      _count: {
        options: options.length,
        itemBindings: bindingsCount,
      },
    };
  }

  function hydrateItemAddonGroup(binding: any) {
    if (!binding) return null;
    return {
      ...binding,
      addonGroup: hydrateAddonGroup(addonGroups.get(binding.addonGroupId)),
      optionOverrides: [...itemAddonOptionOverrides.values()]
        .filter((ov) => ov.itemAddonGroupId === binding.id)
        .map((ov) => ({
          ...ov,
          addonOption: hydrateAddonOption(addonOptions.get(ov.addonOptionId)),
        })),
    };
  }

  function hydrateBom(bom: any) {
    if (!bom) return null;
    return {
      ...bom,
      item: items.get(bom.itemId) ?? null,
      pack: bom.packId ? itemPacks.get(bom.packId) ?? null : null,
      lines: [...bomLines.values()]
        .filter((l) => l.bomId === bom.id)
        .sort((a, b) => a.lineNumber - b.lineNumber)
        .map((l) => ({
          ...l,
          componentItem: items.get(l.componentItemId) ?? null,
          pack: l.packId ? itemPacks.get(l.packId) ?? null : null,
        })),
    };
  }

  function hydrateRouting(rt: any) {
    if (!rt) return null;
    return {
      ...rt,
      item: rt.itemId ? items.get(rt.itemId) ?? null : null,
      operations: [...routingOperations.values()]
        .filter((op) => op.routingId === rt.id)
        .sort((a, b) => a.sequence - b.sequence)
        .map((op) => ({
          ...op,
          workCenter: workCenters.get(op.workCenterId) ?? null,
        })),
    };
  }

  function hydrateOrder(ord: any) {
    if (!ord) return null;
    return {
      ...ord,
      location: locations.get(ord.locationId) ?? null,
      customer: ord.customerId ? customers.get(ord.customerId) ?? null : null,
      lines: [...orderLines.values()]
        .filter((l) => l.orderId === ord.id)
        .map((l) => ({
          ...l,
          item: hydrateItem(items.get(l.itemId), {
            variantAttributes: true,
            parentItem: true,
          }),
          addons: [...orderLineAddons.values()].filter(
            (a) => a.orderLineId === l.id,
          ),
        })),
      fulfillment: (() => {
        const f = [...orderFulfillments.values()].find((x) => x.orderId === ord.id);
        if (!f) return null;
        return {
          ...f,
          staffJobs: [...staffJobs.values()].filter(
            (j) => j.orderFulfillmentId === f.id || j.fulfillmentId === f.id,
          ),
          _count: { notifications: 0 },
        };
      })(),
      invoices: [...salesInvoices.values()].filter((inv) => inv.orderId === ord.id),
      payments: [...customerPayments.values()].filter((p) => p.orderId === ord.id),
      capacityReservations: [...orderCapacityReservations.values()].filter(
        (r) => r.orderId === ord.id,
      ),
      productionBatches: [...productionBatches.values()]
        .filter((b) => b.orderId === ord.id)
        .map(hydrateBatch),
    };
  }

  function hydrateBatch(batch: any) {
    if (!batch) return null;
    return {
      ...batch,
      location: locations.get(batch.locationId) ?? null,
      outputItem: batch.outputItemId
        ? hydrateItem(items.get(batch.outputItemId), {
            variantAttributes: true,
            parentItem: true,
          })
        : null,
      bom: batch.bomId ? hydrateBom(billOfMaterials.get(batch.bomId)) : null,
      routing: batch.routingId ? hydrateRouting(routings.get(batch.routingId)) : null,
      addons: [...productionBatchAddons.values()].filter(
        (a) => a.productionBatchId === batch.id,
      ),
      reservations: [...productionReservations.values()]
        .filter((r) => r.productionBatchId === batch.id)
        .map((r) => ({ ...r, item: items.get(r.itemId) ?? null })),
      operations: [...productionOperations.values()]
        .filter((op) => op.productionBatchId === batch.id)
        .sort((a, b) => a.sequence - b.sequence)
        .map((op) => ({
          ...op,
          workCenter: workCenters.get(op.workCenterId) ?? null,
        })),
      qcCheckpoints: [...productionQcCheckpoints.values()].filter(
        (qc) => qc.productionBatchId === batch.id,
      ),
      outputs: [...productionOutputs.values()].filter(
        (o) => o.productionBatchId === batch.id,
      ),
      sourceOrder: batch.sourceOrderId
        ? orders.get(batch.sourceOrderId) ?? null
        : null,
    };
  }

  function applySelect(row: any, select?: any): any {
    if (!row || !select) return row;
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(select)) {
      if (!v) continue;
      if (v === true) {
        out[k] = row[k];
      } else if (typeof v === "object" && row[k] !== undefined) {
        const subSelect = (v as any).select ?? (v as any).include;
        if (Array.isArray(row[k])) {
          out[k] = subSelect ? row[k].map((el: any) => applySelect(el, subSelect)) : row[k];
        } else {
          out[k] = subSelect ? applySelect(row[k], subSelect) : row[k];
        }
      }
    }
    return out;
  }

  function makeBasicDelegate(
    map: Map<string, any>,
    prefix: string,
    hydrate?: (row: any, include?: any) => any,
  ) {
    const h = hydrate ?? ((r: any) => r);
    const buildHydrateShape = (include?: any, select?: any) => {
      if (include) return include;
      if (!select) return undefined;
      const derived: Record<string, any> = {};
      for (const [k, v] of Object.entries(select)) {
        if (v && typeof v === "object") derived[k] = true;
      }
      return Object.keys(derived).length > 0 ? derived : undefined;
    };
    const sortRows = (rows: any[], orderBy?: any) => {
      if (!orderBy) return rows;
      const list = Array.isArray(orderBy) ? orderBy : [orderBy];
      return [...rows].sort((a, b) => {
        for (const clause of list) {
          for (const [k, dir] of Object.entries(clause)) {
            const av = a[k];
            const bv = b[k];
            if (av === bv) continue;
            const factor = dir === "desc" ? -1 : 1;
            if (typeof av === "boolean" && typeof bv === "boolean") {
              return (Number(av) - Number(bv)) * factor;
            }
            if (typeof av === "number" && typeof bv === "number") {
              return (av - bv) * factor;
            }
            return String(av ?? "").localeCompare(String(bv ?? "")) * factor;
          }
        }
        return 0;
      });
    };
    return {
      findFirst: async ({ where, include, select, orderBy }: any = {}) => {
        const rows = sortRows([...map.values()].filter((r) => matchesWhere(r, where)), orderBy);
        const found = rows[0];
        if (!found) return null;
        const hydrated = h(found, buildHydrateShape(include, select));
        return select ? applySelect(hydrated, select) : hydrated;
      },
      findFirstOrThrow: async ({ where, include, select, orderBy }: any = {}) => {
        const rows = sortRows([...map.values()].filter((r) => matchesWhere(r, where)), orderBy);
        const found = rows[0];
        if (!found) throw new Error(`Record not found in ${prefix}`);
        const hydrated = h(found, buildHydrateShape(include, select));
        return select ? applySelect(hydrated, select) : hydrated;
      },
      findUnique: async ({ where, include, select }: any = {}) => {
        const flat: Record<string, any> = {};
        for (const [k, v] of Object.entries(where ?? {})) {
          if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
            Object.assign(flat, v);
          } else {
            flat[k] = v;
          }
        }
        const found = [...map.values()].find((r) => matchesWhere(r, flat));
        if (!found) return null;
        const hydrated = h(found, buildHydrateShape(include, select));
        return select ? applySelect(hydrated, select) : hydrated;
      },
      findMany: async ({ where, include, select, take, skip, orderBy }: any = {}) => {
        let rows = sortRows([...map.values()].filter((r) => matchesWhere(r, where)), orderBy);
        if (skip) rows = rows.slice(skip);
        if (take !== undefined) rows = rows.slice(0, take);
        const shape = buildHydrateShape(include, select);
        return rows.map((r) => {
          const hydrated = h(r, shape);
          return select ? applySelect(hydrated, select) : hydrated;
        });
      },
      count: async ({ where }: any = {}) =>
        [...map.values()].filter((r) => matchesWhere(r, where)).length,
      create: async ({ data, include }: any) => {
        const row = {
          id: data.id ?? nextId(prefix),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        map.set(row.id, row);
        return h(row, include);
      },
      createMany: async ({ data }: any) => {
        const arr = Array.isArray(data) ? data : [];
        for (const d of arr) {
          const row = {
            id: d.id ?? nextId(prefix),
            createdAt: new Date(),
            updatedAt: new Date(),
            ...d,
          };
          map.set(row.id, row);
        }
        return { count: arr.length };
      },
      update: async ({ where, data, include }: any) => {
        const cur = map.get(where.id) ?? [...map.values()].find((r) => matchesWhere(r, where));
        if (!cur) throw new Error(`${prefix} not found for update`);
        const upd = { ...cur, ...data, updatedAt: new Date() };
        map.set(cur.id, upd);
        return h(upd, include);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, r] of map) {
          if (matchesWhere(r, where)) {
            map.set(id, { ...r, ...data, updatedAt: new Date() });
            count++;
          }
        }
        return { count };
      },
      delete: async ({ where }: any) => {
        const cur = map.get(where.id);
        if (cur) map.delete(where.id);
        return cur;
      },
      deleteMany: async ({ where }: any = {}) => {
        let count = 0;
        for (const [id, r] of map) {
          if (!where || matchesWhere(r, where)) {
            map.delete(id);
            count++;
          }
        }
        return { count };
      },
    };
  }

  const db: Record<string, any> = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(db),
    organization: makeBasicDelegate(organizations, "org"),
    organizationSettings: makeBasicDelegate(organizationSettings, "set"),
    user: makeBasicDelegate(users, "user"),
    member: {
      ...makeBasicDelegate(members, "mem"),
      findFirst: async ({ where }: any = {}) => {
        const found = [...members.values()].find((r) => matchesWhere(r, where));
        if (!found) return null;
        return {
          ...found,
          user: users.get(found.userId) ?? null,
          organization: organizations.get(found.organizationId) ?? null,
        };
      },
    },
    session: makeBasicDelegate(sessions, "sess", (s: any) => ({
      ...s,
      user: users.get(s.userId) ?? null,
    })),
    location: makeBasicDelegate(locations, "loc"),
    customer: makeBasicDelegate(customers, "cust"),
    customerAccount: makeBasicDelegate(customerAccounts, "ca"),
    customerSession: makeBasicDelegate(customerSessions, "csess", (cs: any) => {
      const ca = customerAccounts.get(cs.customerAccountId) ?? null;
      return {
        ...cs,
        organization: organizations.get(cs.organizationId) ?? null,
        customerAccount: ca
          ? {
              ...ca,
              customer: customers.get(ca.customerId) ?? null,
            }
          : null,
      };
    }),
    itemPack: makeBasicDelegate(itemPacks, "pack"),
    itemBundleComponent: makeBasicDelegate(itemBundleComponents, "bc"),
    servicePlan: makeBasicDelegate(servicePlans, "sp"),
    supplierItem: makeBasicDelegate(supplierItems, "si"),
    priceBook: makeBasicDelegate(priceBooks, "pb"),
    discountRule: makeBasicDelegate(discountRules, "dr"),
    stockBalance: {
      ...makeBasicDelegate(stockBalances, "sb"),
      upsert: async ({ where, create, update }: any) => {
        const flat = where.organizationId_itemId_locationId ?? where;
        const existing = [...stockBalances.values()].find((r) => matchesWhere(r, flat));
        if (existing) {
          const upd = { ...existing, ...update, updatedAt: new Date() };
          stockBalances.set(existing.id, upd);
          return upd;
        }
        const row = { id: nextId("sb"), createdAt: new Date(), updatedAt: new Date(), ...create };
        stockBalances.set(row.id, row);
        return row;
      },
    },
    stockLot: makeBasicDelegate(stockLots, "lot"),
    stockMovement: {
      create: async ({ data }: any) => {
        const row = { id: nextId("mov"), createdAt: new Date(), ...data };
        stockMovements.push(row);
        return row;
      },
      findMany: async ({ where }: any = {}) =>
        stockMovements.filter((r) => matchesWhere(r, where)),
    },
    workCenter: makeBasicDelegate(workCenters, "wc"),
    productWorkflowProfile: makeBasicDelegate(new Map(), "wfp"),
    orderCapacityReservation: makeBasicDelegate(orderCapacityReservations, "ocr"),
    capacityPolicy: makeBasicDelegate(capacityPolicies, "cpol"),
    staffProfile: makeBasicDelegate(staffProfiles, "st"),
    staffShift: makeBasicDelegate(staffShifts, "sh"),
    staffTimeOff: makeBasicDelegate(staffTimeOffs, "to"),
    staffJob: makeBasicDelegate(staffJobs, "sj"),
    workItem: makeBasicDelegate(workItems, "wi"),
    customerPayment: makeBasicDelegate(customerPayments, "pay"),
    paymentReceipt: makeBasicDelegate(paymentReceipts, "rcp"),
    salesInvoice: makeBasicDelegate(salesInvoices, "inv"),
    orderFulfillment: makeBasicDelegate(orderFulfillments, "ful"),
    orderLine: makeBasicDelegate(orderLines, "ol"),
    orderLineAddon: makeBasicDelegate(orderLineAddons, "ola"),
    productionBatchAddon: makeBasicDelegate(productionBatchAddons, "pba"),
    productionOperation: makeBasicDelegate(productionOperations, "pop"),
    productionQcCheckpoint: makeBasicDelegate(productionQcCheckpoints, "qc"),
    productionOutput: makeBasicDelegate(productionOutputs, "pout"),
    productionMaterialReservation: makeBasicDelegate(productionReservations, "pres"),
    productionCostAllocation: makeBasicDelegate(new Map(), "pca"),
    productionTimeLog: makeBasicDelegate(new Map(), "ptl"),
    productionConsumption: makeBasicDelegate(new Map(), "pcon"),
    expiryAlert: { updateMany: async () => ({ count: 0 }) },
    expiryPolicy: { findFirst: async () => null },
    auditLog: {
      create: async ({ data }: any) => {
        const row = { id: nextId("aud"), createdAt: new Date(), ...data };
        auditLogs.push(row);
        return row;
      },
    },

    item: {
      ...makeBasicDelegate(items, "itm", hydrateItem),
      findFirstOrThrow: async ({ where, include }: any = {}) => {
        const found = [...items.values()].find((r) => matchesWhere(r, where));
        if (!found) throw new Error("Item not found");
        return hydrateItem(found, include);
      },
      create: async ({ data, include }: any) => {
        const { variantAttributes: vaCreate, ...rest } = data;
        const row = {
          id: data.id ?? nextId("itm"),
          version: 1,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          ...rest,
        };
        items.set(row.id, row);
        if (vaCreate?.create) {
          for (const va of vaCreate.create) {
            const vaRow = { id: nextId("iva"), variantItemId: row.id, ...va };
            itemVariantAttributes.set(vaRow.id, vaRow);
          }
        }
        return hydrateItem(row, include);
      },
    },

    itemRevision: makeBasicDelegate(itemRevisions, "irev"),
    purchaseOrderLine: makeBasicDelegate(new Map(), "pol"),

    variantOption: {
      ...makeBasicDelegate(variantOptions, "vo", hydrateOption),
      findFirstOrThrow: async ({ where }: any = {}) => {
        const found = [...variantOptions.values()].find((r) => matchesWhere(r, where));
        if (!found) throw new Error("VariantOption not found");
        return hydrateOption(found);
      },
      create: async ({ data }: any) => {
        const { values, ...rest } = data;
        const row = { id: nextId("vo"), createdAt: new Date(), updatedAt: new Date(), ...rest };
        variantOptions.set(row.id, row);
        if (values?.create) {
          for (const v of values.create) {
            const vRow = { id: nextId("vov"), optionId: row.id, ...v };
            variantOptionValues.set(vRow.id, vRow);
          }
        }
        return hydrateOption(row);
      },
    },
    variantOptionValue: {
      ...makeBasicDelegate(variantOptionValues, "vov"),
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const row = { id: nextId("vov"), ...item };
          variantOptionValues.set(row.id, row);
        }
        return { count: data.length };
      },
    },
    itemTemplateOption: {
      ...makeBasicDelegate(itemTemplateOptions, "ito", hydrateTemplateOption),
      create: async ({ data }: any) => {
        const { allowedValues, ...rest } = data;
        const row = { id: nextId("ito"), createdAt: new Date(), ...rest };
        itemTemplateOptions.set(row.id, row);
        if (allowedValues?.create) {
          for (const av of allowedValues.create) {
            const avRow = { id: nextId("itov"), itemTemplateOptionId: row.id, ...av };
            itemTemplateOptionValues.set(avRow.id, avRow);
          }
        }
        return hydrateTemplateOption(row);
      },
      deleteMany: async ({ where }: any = {}) => {
        let count = 0;
        for (const [id, r] of itemTemplateOptions) {
          if (!where || matchesWhere(r, where)) {
            itemTemplateOptions.delete(id);
            for (const [avId, av] of itemTemplateOptionValues) {
              if (av.itemTemplateOptionId === id) itemTemplateOptionValues.delete(avId);
            }
            count++;
          }
        }
        return { count };
      },
    },
    itemVariantAttribute: makeBasicDelegate(itemVariantAttributes, "iva"),

    addonGroup: {
      ...makeBasicDelegate(addonGroups, "ag", hydrateAddonGroup),
      create: async ({ data }: any) => {
        const { options, ...rest } = data;
        const row = { id: nextId("ag"), createdAt: new Date(), updatedAt: new Date(), ...rest };
        addonGroups.set(row.id, row);
        if (options?.create) {
          for (const o of options.create) {
            const oRow = { id: nextId("ao"), addonGroupId: row.id, createdAt: new Date(), updatedAt: new Date(), ...o };
            addonOptions.set(oRow.id, oRow);
          }
        }
        return hydrateAddonGroup(row);
      },
    },
    addonOption: makeBasicDelegate(addonOptions, "ao", hydrateAddonOption),
    itemAddonGroup: {
      ...makeBasicDelegate(itemAddonGroups, "iag", hydrateItemAddonGroup),
      create: async ({ data }: any) => {
        const { optionOverrides, ...rest } = data;
        const row = { id: nextId("iag"), createdAt: new Date(), updatedAt: new Date(), ...rest };
        itemAddonGroups.set(row.id, row);
        if (optionOverrides?.create) {
          for (const ov of optionOverrides.create) {
            const ovRow = { id: nextId("iaov"), itemAddonGroupId: row.id, createdAt: new Date(), updatedAt: new Date(), ...ov };
            itemAddonOptionOverrides.set(ovRow.id, ovRow);
          }
        }
        return hydrateItemAddonGroup(row);
      },
      deleteMany: async ({ where }: any = {}) => {
        let count = 0;
        for (const [id, r] of itemAddonGroups) {
          if (!where || matchesWhere(r, where)) {
            itemAddonGroups.delete(id);
            for (const [ovId, ov] of itemAddonOptionOverrides) {
              if (ov.itemAddonGroupId === id) itemAddonOptionOverrides.delete(ovId);
            }
            count++;
          }
        }
        return { count };
      },
    },
    itemAddonOptionOverride: makeBasicDelegate(itemAddonOptionOverrides, "iaov"),

    billOfMaterial: {
      ...makeBasicDelegate(billOfMaterials, "bom", hydrateBom),
      create: async ({ data }: any) => {
        const { lines, ...rest } = data;
        const row = { id: nextId("bom"), version: 1, createdAt: new Date(), updatedAt: new Date(), ...rest };
        billOfMaterials.set(row.id, row);
        if (lines?.create) {
          for (const l of lines.create) {
            const lRow = { id: nextId("bl"), bomId: row.id, ...l };
            bomLines.set(lRow.id, lRow);
          }
        }
        return hydrateBom(row);
      },
    },
    bomLine: makeBasicDelegate(bomLines, "bl"),

    routing: {
      ...makeBasicDelegate(routings, "rt", hydrateRouting),
      create: async ({ data }: any) => {
        const { operations, ...rest } = data;
        const row = { id: nextId("rt"), version: 1, createdAt: new Date(), updatedAt: new Date(), ...rest };
        routings.set(row.id, row);
        if (operations?.create) {
          for (const op of operations.create) {
            const opRow = { id: nextId("ro"), routingId: row.id, ...op };
            routingOperations.set(opRow.id, opRow);
          }
        }
        return hydrateRouting(row);
      },
    },
    routingOperation: makeBasicDelegate(routingOperations, "ro"),

    order: {
      ...makeBasicDelegate(orders, "ord", hydrateOrder),
      create: async ({ data }: any) => {
        const { lines, ...rest } = data;
        const row = { id: nextId("ord"), createdAt: new Date(), updatedAt: new Date(), ...rest };
        orders.set(row.id, row);
        if (lines?.create) {
          for (const l of lines.create) {
            const { addons, ...lRest } = l;
            const lRow = { id: nextId("ol"), orderId: row.id, fulfilledQty: 0, fulfilledBaseQty: 0, reservedBaseQty: 0, ...lRest };
            orderLines.set(lRow.id, lRow);
            if (addons?.create) {
              for (const a of addons.create) {
                const aRow = { id: nextId("ola"), orderLineId: lRow.id, createdAt: new Date(), ...a };
                orderLineAddons.set(aRow.id, aRow);
              }
            }
          }
        }
        return hydrateOrder(row);
      },
      update: async ({ where, data }: any) => {
        const { lines, ...rest } = data;
        const cur = orders.get(where.id);
        const upd = { ...cur, ...rest, updatedAt: new Date() };
        orders.set(where.id, upd);
        if (lines?.deleteMany) {
          for (const [lid, l] of orderLines) {
            if (l.orderId === where.id) {
              orderLines.delete(lid);
              for (const [aid, a] of orderLineAddons) {
                if (a.orderLineId === lid) orderLineAddons.delete(aid);
              }
            }
          }
        }
        if (lines?.create) {
          for (const l of lines.create) {
            const { addons, ...lRest } = l;
            const lRow = { id: nextId("ol"), orderId: where.id, fulfilledQty: 0, fulfilledBaseQty: 0, reservedBaseQty: 0, ...lRest };
            orderLines.set(lRow.id, lRow);
            if (addons?.create) {
              for (const a of addons.create) {
                const aRow = { id: nextId("ola"), orderLineId: lRow.id, createdAt: new Date(), ...a };
                orderLineAddons.set(aRow.id, aRow);
              }
            }
          }
        }
        return hydrateOrder(upd);
      },
    },

    productionBatch: {
      ...makeBasicDelegate(productionBatches, "pb", hydrateBatch),
      findFirstOrThrow: async ({ where }: any) => {
        const b = [...productionBatches.values()].find((r) => matchesWhere(r, where));
        if (!b) throw new Error("ProductionBatch not found");
        return hydrateBatch(b);
      },
      create: async ({ data }: any) => {
        const { reservations, operations, addons, ...rest } = data;
        const row = { id: nextId("pb"), createdAt: new Date(), updatedAt: new Date(), ...rest };
        productionBatches.set(row.id, row);
        if (reservations?.create) {
          for (const r of reservations.create) {
            const rRow = { id: nextId("pres"), productionBatchId: row.id, reservedQty: 0, consumedQty: 0, ...r };
            productionReservations.set(rRow.id, rRow);
          }
        }
        if (operations?.create) {
          for (const op of operations.create) {
            const opRow = { id: nextId("pop"), productionBatchId: row.id, ...op };
            productionOperations.set(opRow.id, opRow);
          }
        }
        if (addons?.create) {
          for (const a of addons.create) {
            const aRow = { id: nextId("pba"), productionBatchId: row.id, createdAt: new Date(), ...a };
            productionBatchAddons.set(aRow.id, aRow);
          }
        }
        return hydrateBatch(row);
      },
    },
  };

  return {
    db,
    items,
    stockBalances,
    stockMovements,
    orderLines,
    orderLineAddons,
    productionBatches,
    productionBatchAddons,
    productionReservations,
    productionOperations,
    auditLogs,
    users,
    sessions,
    members,
  };
}

describe("Product Variants, Customizable Addons & Production Integration", () => {
  const store = createInMemoryStore();
  let app: NestFastifyApplication;

  const ownerTok = "tok_owner";
  const viewerTok = "tok_viewer";
  const org2Tok = "tok_org2";
  let portalJwt = "";

  let sizeOptId = "";
  let flavorOptId = "";
  let cakeTemplateId = "";
  let smallVanillaVariantId = "";
  let largeChocolateVariantId = "";
  let templateBomId = "";
  let templateRoutingId = "";
  let largeVariantBomId = "";
  let toppingGroupId = "";
  let strawberriesOptId = "";
  let goldLeafOptId = "";
  let sprinklesOptId = "";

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

    const redisStub = {
      get: async () => null,
      set: async () => "OK",
      del: async () => 1,
      setJson: async () => {},
      getJson: async () => null,
    };

    const analyticsStub = { captureDomainEvent: () => {} };
    const sentryStub = { captureException: () => {} };
    const attachmentsStub = {
      ensureOrganizationStoredObject: async () => null,
      listForEntity: async () => [],
    };
    const mpesaStub = { initiateOrderStkPush: async () => ({}) };
    const emailStub = { sendEmail: async () => {} };
    const crmClientStub = {};
    const crmConnectionStub = {};
    const notificationsStub = {
      dispatchFulfillmentNotification: async () => ({ dispatched: true }),
    };

    @Module({
      imports: [
        AuthModule.forRoot({
          auth: mockBetterAuth as any,
          disableGlobalAuthGuard: true,
          disableTrustedOriginsCors: true,
        }),
      ],
      controllers: [
        ItemsController,
        VariantsController,
        AddonsController,
        PricingController,
        ProductionEngineeringController,
        ProductionController,
        OrdersController,
        OrderPlanningController,
        CustomerPortalController,
      ],
      providers: [
        { provide: PrismaService, useValue: prismaServiceStub },
        { provide: RedisService, useValue: redisStub },
        { provide: AnalyticsService, useValue: analyticsStub },
        { provide: SentryService, useValue: sentryStub },
        { provide: AttachmentsService, useValue: attachmentsStub },
        { provide: MpesaPaymentService, useValue: mpesaStub },
        { provide: EmailService, useValue: emailStub },
        { provide: CustomerMatesClient, useValue: crmClientStub },
        { provide: CrmConnectionService, useValue: crmConnectionStub },
        { provide: CrmBridgeService, useValue: {} },
        { provide: FulfillmentNotificationsService, useValue: notificationsStub },
        { provide: PatService, useValue: { verifyToken: async () => null } },
        { provide: OAuthProviderService, useValue: { verifyAccessToken: async () => null } },
        { provide: OAuthClientsService, useValue: {} },
        InventoryService,
        AddonsService,
        ItemsService,
        VariantsService,
        PricingCatalogService,
        PricingEngineService,
        ProductionEngineeringService,
        ProductionExecutionService,
        ProductionService,
        StaffJobsService,
        OrdersService,
        { provide: InvoicesPaymentsService, useValue: {} },
        OrderPlanningService,
        CustomerAuthService,
        CustomerPortalService,
        CustomerAuthGuard,
        CustomerContextInterceptor,
        { provide: APP_GUARD, useClass: UnifiedAuthGuard },
        { provide: APP_FILTER, useClass: EnterpriseExceptionFilter },
      ],
    })
    class TestModule {}

    app = await NestFactory.create<NestFastifyApplication>(
      TestModule,
      new FastifyAdapter(),
      { logger: ["error", "warn"], abortOnError: false },
    );
    app.enableShutdownHooks();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const portalTokenResult = await signCustomerAccessJwt({
      customerAccountId: "ca_1",
      organizationId: "org_1",
      customerId: "cust_1",
      sessionId: "csess_1",
      tokenVersion: 1,
    });
    portalJwt = portalTokenResult.token;
  });

  after(async () => {
    await app?.close();
  });

  it("1. Creates variant options, product template, generates concrete variants, and resolves by attributes", async () => {
    const sizeRes = await app.inject({
      method: "POST",
      url: "/api/v1/variants/options",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        code: "SIZE",
        name: "Cake Size",
        displayType: VariantOptionDisplayType.SIZE,
        values: [
          { code: "SMALL", label: "6-inch Small" },
          { code: "LARGE", label: "10-inch Large" },
        ],
      },
    });
    assert.equal(sizeRes.statusCode, 201, sizeRes.body);
    const sizeOpt = sizeRes.json();
    sizeOptId = sizeOpt.id;

    const flavorRes = await app.inject({
      method: "POST",
      url: "/api/v1/variants/options",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        code: "FLAVOR",
        name: "Sponge Flavor",
        displayType: VariantOptionDisplayType.SELECT,
        values: [
          { code: "VANILLA", label: "Madagascar Vanilla" },
          { code: "CHOCOLATE", label: "Belgian Chocolate" },
        ],
      },
    });
    assert.equal(flavorRes.statusCode, 201, flavorRes.body);
    const flavorOpt = flavorRes.json();
    flavorOptId = flavorOpt.id;

    const tmplRes = await app.inject({
      method: "POST",
      url: "/api/v1/variants/templates",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        sku: "CAKE-CUSTOM",
        name: "Signature Celebration Cake",
        type: ItemType.SELLABLE,
        status: ItemStatus.ACTIVE,
        unitOfMeasure: "cake",
        salePriceCents: 4000,
        costPriceCents: 1200,
        options: [{ optionId: sizeOptId }, { optionId: flavorOptId }],
        autoGenerateMatrix: true,
      },
    });
    assert.equal(tmplRes.statusCode, 201, tmplRes.body);
    const tmplBody = tmplRes.json();
    cakeTemplateId = tmplBody.template.id;
    assert.equal(tmplBody.template.variantKind, ItemVariantKind.TEMPLATE);
    assert.equal(tmplBody.generatedMatrix.createdCount, 4);

    // Resolve Small Vanilla & Large Chocolate variants
    const svRes = await app.inject({
      method: "POST",
      url: `/api/v1/variants/templates/${cakeTemplateId}/resolve`,
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        attributes: [
          { optionCode: "SIZE", valueCode: "SMALL" },
          { optionCode: "FLAVOR", valueCode: "VANILLA" },
        ],
      },
    });
    assert.equal(svRes.statusCode, 201, svRes.body);
    smallVanillaVariantId = svRes.json().variant.id;

    const lcRes = await app.inject({
      method: "POST",
      url: `/api/v1/variants/templates/${cakeTemplateId}/resolve`,
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        attributes: [
          { optionCode: "SIZE", valueCode: "LARGE" },
          { optionCode: "FLAVOR", valueCode: "CHOCOLATE" },
        ],
      },
    });
    assert.equal(lcRes.statusCode, 201, lcRes.body);
    largeChocolateVariantId = lcRes.json().variant.id;

    // Set a variant price override for 10-inch Large Chocolate ($65 vs $40)
    const updRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/variants/${largeChocolateVariantId}`,
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        inheritParentPricing: false,
        salePriceOverrideCents: 6500,
      },
    });
    assert.equal(updRes.statusCode, 200, updRes.body);
    assert.equal(updRes.json().salePriceCents, 6500);
  });

  it("2. Resolves variant BOM/routing via parent template fallback and allows variant-specific BOM overrides", async () => {
    const bomRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/boms",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        code: "BOM-CAKE-TMPL",
        name: "Base Cake Template BOM",
        itemId: cakeTemplateId,
        yieldQty: 1,
        activate: true,
        isDefault: true,
        lines: [
          {
            componentItemId: "raw_flour",
            quantity: 2,
            scrapBps: 0,
            issueMethod: BomIssueMethod.MANUAL,
            subAssemblyStrategy: SubAssemblyStrategy.CONSUME_STOCK_ONLY,
            operationSequence: 10,
          },
        ],
      },
    });
    assert.equal(bomRes.statusCode, 201, bomRes.body);
    templateBomId = bomRes.json().id;

    const rtRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/routings",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        code: "RT-CAKE-TMPL",
        name: "Cake Bake & Decorate Routing",
        itemId: cakeTemplateId,
        activate: true,
        isDefault: true,
        operations: [
          {
            sequence: 10,
            operationCode: "BAKE",
            name: "Bake Sponge",
            workCenterId: "wc_bake",
            setupMinutes: 10,
            runMinutesPerUnit: 30,
          },
          {
            sequence: 20,
            operationCode: "DECORATE",
            name: "Frost & Garnish",
            workCenterId: "wc_bake",
            setupMinutes: 5,
            runMinutesPerUnit: 20,
          },
        ],
      },
    });
    assert.equal(rtRes.statusCode, 201, rtRes.body);
    templateRoutingId = rtRes.json().id;

    // Small Vanilla inherits template BOM + Routing
    const effSv = await app.inject({
      method: "GET",
      url: `/api/v1/production/items/${smallVanillaVariantId}/effective-engineering`,
      headers: { authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(effSv.statusCode, 200, effSv.body);
    const svEng = effSv.json().effectiveEngineering;
    assert.equal(svEng.bom.id, templateBomId);
    assert.equal(svEng.bom.inheritedFromTemplate, true);
    assert.equal(svEng.routing.id, templateRoutingId);
    assert.equal(svEng.routing.inheritedFromTemplate, true);

    // Give Large Chocolate its own 4kg flour BOM while still falling back to template routing
    const vBomRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/boms",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        code: "BOM-CAKE-LRG",
        name: "Large Cake Heavy BOM",
        itemId: largeChocolateVariantId,
        yieldQty: 1,
        activate: true,
        isDefault: true,
        lines: [
          {
            componentItemId: "raw_flour",
            quantity: 4,
            scrapBps: 0,
            issueMethod: BomIssueMethod.MANUAL,
            subAssemblyStrategy: SubAssemblyStrategy.CONSUME_STOCK_ONLY,
            operationSequence: 10,
          },
        ],
      },
    });
    assert.equal(vBomRes.statusCode, 201, vBomRes.body);
    largeVariantBomId = vBomRes.json().id;

    const effLc = await app.inject({
      method: "GET",
      url: `/api/v1/production/items/${largeChocolateVariantId}/effective-engineering`,
      headers: { authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(effLc.statusCode, 200, effLc.body);
    const lcEng = effLc.json().effectiveEngineering;
    assert.equal(lcEng.bom.id, largeVariantBomId);
    assert.equal(lcEng.bom.inheritedFromTemplate, false);
    assert.equal(lcEng.routing.id, templateRoutingId);
    assert.equal(lcEng.routing.inheritedFromTemplate, true);
  });

  it("3. Configures reusable AddonGroups with per-template free allowance, per-variant price overrides, and inventory-linked components", async () => {
    const grpRes = await app.inject({
      method: "POST",
      url: "/api/v1/addons/groups",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        code: "TOPPINGS",
        name: "Cake Toppings",
        selectionMode: AddonSelectionMode.MULTIPLE,
        minSelections: 0,
        maxSelections: 3,
        isRequired: false,
        options: [
          {
            code: "STRAWBERRIES",
            name: "Fresh Strawberries",
            priceDeltaCents: 400,
            chargeScope: AddonChargeScope.PER_UNIT,
            maxQuantity: 2,
            componentItemId: "raw_strawberries",
            componentQuantity: 1,
            scrapBps: 0,
            operationSequence: 20,
            productionInstructions: "Slice and arrange strawberries on top.",
            sortOrder: 1,
          },
          {
            code: "GOLD_LEAF",
            name: "Edible Gold Leaf",
            priceDeltaCents: 1000,
            chargeScope: AddonChargeScope.FLAT_PER_LINE,
            maxQuantity: 1,
            componentItemId: "raw_gold_leaf",
            componentQuantity: 1,
            scrapBps: 0,
            operationSequence: 20,
            productionInstructions: "Apply 1 gold leaf sheet using tweezers.",
            sortOrder: 2,
          },
          {
            code: "SPRINKLES",
            name: "Rainbow Sprinkles",
            priceDeltaCents: 200,
            chargeScope: AddonChargeScope.PER_UNIT,
            maxQuantity: 1,
            operationSequence: 20,
            productionInstructions: "Dust evenly around top rim.",
            sortOrder: 3,
          },
        ],
      },
    });
    assert.equal(grpRes.statusCode, 201, grpRes.body);
    const grp = grpRes.json();
    toppingGroupId = grp.id;
    strawberriesOptId = grp.options.find((o: any) => o.code === "STRAWBERRIES").id;
    goldLeafOptId = grp.options.find((o: any) => o.code === "GOLD_LEAF").id;
    sprinklesOptId = grp.options.find((o: any) => o.code === "SPRINKLES").id;

    // Bind TOPPINGS to Cake Template with 1 included free selection
    const bindTmplRes = await app.inject({
      method: "PUT",
      url: `/api/v1/addons/items/${cakeTemplateId}`,
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        groups: [
          {
            addonGroupId: toppingGroupId,
            includedFreeSelections: 1,
          },
        ],
      },
    });
    assert.equal(bindTmplRes.statusCode, 200, bindTmplRes.body);

    // Override Large Chocolate variant: 0 free selections, strawberries cost $6 (+600c) & disabled sprinkles
    const bindLcRes = await app.inject({
      method: "PUT",
      url: `/api/v1/addons/items/${largeChocolateVariantId}/groups/${toppingGroupId}`,
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        includedFreeSelections: 0,
        optionOverrides: [
          {
            addonOptionId: strawberriesOptId,
            priceDeltaCentsOverride: 600,
          },
          {
            addonOptionId: sprinklesOptId,
            isEnabled: false,
          },
        ],
      },
    });
    assert.equal(bindLcRes.statusCode, 200, bindLcRes.body);

    // Verify Small Vanilla inherits template free allowance + base prices
    const svAddonsRes = await app.inject({
      method: "GET",
      url: `/api/v1/addons/items/${smallVanillaVariantId}`,
      headers: { authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(svAddonsRes.statusCode, 200);
    assert.equal(svAddonsRes.json().addonGroups[0].includedFreeSelections, 1);
    assert.equal(svAddonsRes.json().addonGroups[0].inheritedFromTemplate, true);
    assert.equal(svAddonsRes.json().addonGroups[0].options.length, 3);

    // Verify Large Chocolate uses its override
    const lcAddonsRes = await app.inject({
      method: "GET",
      url: `/api/v1/addons/items/${largeChocolateVariantId}`,
      headers: { authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(lcAddonsRes.statusCode, 200);
    const lcGroup = lcAddonsRes.json().addonGroups[0];
    assert.equal(lcGroup.includedFreeSelections, 0);
    assert.equal(lcGroup.options.length, 2); // SPRINKLES disabled
    const lcStraw = lcGroup.options.find((o: any) => o.code === "STRAWBERRIES");
    assert.equal(lcStraw.priceDeltaCents, 600);
  });

  it("4. Quotes prices with addons & free allowances, blocks direct TEMPLATE usage on orders, and deducts addon stock on POS & B2B fulfillment", async () => {
    // Reject TEMPLATE directly in POS order
    const tmplPos = await app.inject({
      method: "POST",
      url: "/api/v1/orders/pos/checkout",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        locationId: "loc_1",
        paymentMethod: "CASH",
        cashTenderedCents: 5000,
        lines: [{ itemId: cakeTemplateId, quantity: 1 }],
      },
    });
    assert.equal(tmplPos.statusCode, 400);

    // Quote 2 Small Vanilla cakes ($40 each) with Strawberries (1st free -> $4 * 2 = $8? Wait: sortOrder 1 gets 1 free qty -> qty 1 free, so $0!) + Gold Leaf ($10 flat per line)
    const quoteRes = await app.inject({
      method: "POST",
      url: "/api/v1/pricing/quote",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        lines: [
          {
            itemId: smallVanillaVariantId,
            quantity: 2,
            addonSelections: [
              { groupCode: "TOPPINGS", optionCode: "STRAWBERRIES", quantity: 1 },
              { groupCode: "TOPPINGS", optionCode: "GOLD_LEAF", quantity: 1 },
            ],
          },
        ],
      },
    });
    assert.equal(quoteRes.statusCode, 201, quoteRes.body);
    const quote = quoteRes.json();
    // Base = 2 * 4000 = 8000; Strawberries (free allowance covers qty 1) = 0; Gold Leaf flat = 1000 => 9000
    assert.equal(quote.totalCents, 9000);
    assert.equal(quote.lines[0].addonsTotalCents, 1000);

    // Reject disabled addon (SPRINKLES) on Large Chocolate
    const badAddonQuote = await app.inject({
      method: "POST",
      url: "/api/v1/pricing/quote",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        lines: [
          {
            itemId: largeChocolateVariantId,
            quantity: 1,
            addonSelections: [{ groupCode: "TOPPINGS", optionCode: "SPRINKLES" }],
          },
        ],
      },
    });
    assert.equal(badAddonQuote.statusCode, 400);

    // Seed finished variant stock for POS + B2B fulfillment test
    store.stockBalances.set("sb_sv", {
      id: "sb_sv",
      organizationId: "org_1",
      itemId: smallVanillaVariantId,
      locationId: "loc_1",
      onHandQty: 10,
      reservedQty: 0,
      updatedAt: new Date(),
    });

    const strawBefore = store.stockBalances.get("sb_straw").onHandQty;
    const goldBefore = store.stockBalances.get("sb_gold").onHandQty;

    // POS Checkout for 2 Small Vanilla cakes with 1x Strawberries (2 portions total) + 1x Gold Leaf (2 sheets total)
    const posRes = await app.inject({
      method: "POST",
      url: "/api/v1/orders/pos/checkout",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        locationId: "loc_1",
        paymentMethod: "CASH",
        cashTenderedCents: 10000,
        lines: [
          {
            itemId: smallVanillaVariantId,
            quantity: 2,
            addonSelections: [
              { addonOptionId: strawberriesOptId, quantity: 1 },
              { addonOptionId: goldLeafOptId, quantity: 1 },
            ],
          },
        ],
      },
    });
    assert.equal(posRes.statusCode, 201, posRes.body);
    const posOrder = posRes.json().order;
    assert.equal(posOrder.totalCents, 9000);
    assert.equal(posOrder.lines[0].addons.length, 2);
    assert.equal(store.stockBalances.get("sb_sv").onHandQty, 8);
    assert.equal(store.stockBalances.get("sb_straw").onHandQty, strawBefore - 2);
    assert.equal(store.stockBalances.get("sb_gold").onHandQty, goldBefore - 2);

    // B2B Order -> Confirm -> Fulfill (verify main reservedBaseQty vs addon deduction)
    const b2bCreate = await app.inject({
      method: "POST",
      url: "/api/v1/orders/b2b",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        locationId: "loc_1",
        customerId: "cust_1",
        lines: [
          {
            itemId: smallVanillaVariantId,
            quantity: 2,
            addonSelections: [{ addonOptionId: goldLeafOptId, quantity: 1 }],
          },
        ],
      },
    });
    assert.equal(b2bCreate.statusCode, 201, b2bCreate.body);
    const b2bOrderId = b2bCreate.json().id;
    const b2bLineId = b2bCreate.json().lines[0].id;

    const b2bConfirm = await app.inject({
      method: "POST",
      url: `/api/v1/orders/${b2bOrderId}/confirm`,
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: { issueInvoice: false },
    });
    assert.equal(b2bConfirm.statusCode, 201, b2bConfirm.body);
    assert.equal(store.stockBalances.get("sb_sv").reservedQty, 2);

    const goldPreB2b = store.stockBalances.get("sb_gold").onHandQty;
    const b2bFulfill = await app.inject({
      method: "POST",
      url: `/api/v1/orders/${b2bOrderId}/fulfill`,
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        lines: [{ orderLineId: b2bLineId, quantity: 2 }],
      },
    });
    assert.equal(b2bFulfill.statusCode, 201, b2bFulfill.body);
    assert.equal(store.stockBalances.get("sb_sv").onHandQty, 6);
    assert.equal(store.stockBalances.get("sb_sv").reservedQty, 0);
    assert.equal(store.stockBalances.get("sb_gold").onHandQty, goldPreB2b - 2);
  });

  it("5. Creates stock ProductionBatch by templateItemId + variantAttributes + addonSelections with BOM/routing fallback & operation notes", async () => {
    // Reject creating a batch directly for TEMPLATE without variantAttributes
    const directTmplBatch = await app.inject({
      method: "POST",
      url: "/api/v1/production/batches",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        locationId: "loc_1",
        outputItemId: cakeTemplateId,
        plannedOutputQty: 2,
      },
    });
    assert.equal(directTmplBatch.statusCode, 400);

    // Create batch for Large Chocolate cake via templateItemId + variantAttributes + Strawberries addon
    const batchRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/batches",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        locationId: "loc_1",
        templateItemId: cakeTemplateId,
        variantAttributes: [
          { optionCode: "SIZE", valueCode: "LARGE" },
          { optionCode: "FLAVOR", valueCode: "CHOCOLATE" },
        ],
        plannedOutputQty: 3,
        addonSelections: [
          {
            groupCode: "TOPPINGS",
            optionCode: "STRAWBERRIES",
            quantity: 1,
            customNote: "Extra neat fan pattern",
          },
        ],
      },
    });
    assert.equal(batchRes.statusCode, 201, batchRes.body);
    const batch = batchRes.json();
    assert.equal(batch.outputItemId, largeChocolateVariantId);
    assert.equal(batch.bomId, largeVariantBomId); // Variant BOM override
    assert.equal(batch.routingId, templateRoutingId); // Fallback to Template Routing
    assert.equal(batch.addons.length, 1);
    assert.equal(batch.addons[0].optionCode, "STRAWBERRIES");

    // Material reservations: 3 * 4kg = 12 flour + 3 * 1 portion = 3 strawberries
    const flourRes = batch.reservations.find((r: any) => r.itemId === "raw_flour");
    const strawRes = batch.reservations.find((r: any) => r.itemId === "raw_strawberries");
    assert.equal(flourRes.requiredBaseQty, 12);
    assert.equal(strawRes.requiredBaseQty, 3);

    // Sequence 20 operation (DECORATE) receives addon instructions!
    const decorateOp = batch.operations.find((op: any) => op.sequence === 20);
    assert.ok(decorateOp.instructions.includes("Slice and arrange strawberries on top."));
    assert.ok(decorateOp.instructions.includes("Extra neat fan pattern"));
  });

  it("6. Exposes redacted catalog + addons in Customer Portal and creates MTO variant+addon ProductionBatch", async () => {
    const catRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/catalog",
      headers: { authorization: `Bearer ${portalJwt}` },
    });
    assert.equal(catRes.statusCode, 200, catRes.body);
    const catalogItems = catRes.json().items;
    const templateEntry = catalogItems.find((i: any) => i.id === cakeTemplateId);
    assert.ok(templateEntry);
    // Strict redaction of internal costs & raw BOM data
    assert.equal("costPriceCents" in templateEntry, false);

    const detailRes = await app.inject({
      method: "GET",
      url: `/api/v1/customer-portal/catalog/${largeChocolateVariantId}`,
      headers: { authorization: `Bearer ${portalJwt}` },
    });
    assert.equal(detailRes.statusCode, 200, detailRes.body);
    const detail = detailRes.json();
    assert.equal("costPriceCents" in detail.item, false);
    assert.equal(detail.item.addonGroups.length, 1);
    const strawOption = detail.item.addonGroups[0].options.find(
      (o: any) => o.code === "STRAWBERRIES",
    );
    assert.equal(strawOption.priceDeltaCents, 600);
    assert.equal("componentItemId" in strawOption, false);
    assert.equal("scrapBps" in strawOption, false);

    // Portal availability check & custom preorder submission with variant + addons
    const availRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/availability",
      headers: { authorization: `Bearer ${portalJwt}` },
      payload: {
        locationId: "loc_1",
        orderType: OrderType.CUSTOM,
        lines: [
          {
            itemId: largeChocolateVariantId,
            quantity: 2,
            isCustom: true,
            addonSelections: [
              { groupCode: "TOPPINGS", optionCode: "GOLD_LEAF", quantity: 1 },
            ],
          },
        ],
      },
    });
    assert.equal(availRes.statusCode, 201, availRes.body);
    assert.equal(availRes.json().summary.overallStatus, "MADE_TO_ORDER");

    const submitOrderRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/orders",
      headers: { authorization: `Bearer ${portalJwt}` },
      payload: {
        locationId: "loc_1",
        orderType: OrderType.CUSTOM,
        notes: "Happy Birthday Gold Cake",
        lines: [
          {
            itemId: largeChocolateVariantId,
            quantity: 2,
            isCustom: true,
            customNotes: "Write Happy 30th in gold",
            addonSelections: [
              { groupCode: "TOPPINGS", optionCode: "GOLD_LEAF", quantity: 1 },
            ],
          },
        ],
      },
    });
    assert.equal(submitOrderRes.statusCode, 201, submitOrderRes.body);
    const createdOrderId = submitOrderRes.json().order.id;

    // Fetch staff order-planning tracking view to confirm MTO variant+addon ProductionBatch was created
    const trackingRes = await app.inject({
      method: "GET",
      url: `/api/v1/order-planning/orders/${createdOrderId}/tracking`,
      headers: { authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(trackingRes.statusCode, 200, trackingRes.body);
    const trackingPayload = trackingRes.json();
    assert.equal(trackingPayload.production.batches.length, 1);

    const mtoBatch = store.productionBatches.get(trackingPayload.production.batches[0].id);
    assert.equal(mtoBatch.outputItemId, largeChocolateVariantId);
    const mtoAddons = [...store.productionBatchAddons.values()].filter(
      (a) => a.productionBatchId === mtoBatch.id,
    );
    assert.equal(mtoAddons.length, 1);
    assert.equal(mtoAddons[0].optionCode, "GOLD_LEAF");

    const mtoReservations = [...store.productionReservations.values()].filter(
      (r) => r.productionBatchId === mtoBatch.id,
    );
    const goldRes = mtoReservations.find((r) => r.itemId === "raw_gold_leaf");
    assert.equal(goldRes.requiredBaseQty, 2);

    const mtoOps = [...store.productionOperations.values()].filter(
      (op) => op.productionBatchId === mtoBatch.id,
    );
    const op20 = mtoOps.find((op) => op.sequence === 20);
    assert.ok(op20.instructions.includes("Apply 1 gold leaf sheet using tweezers."));
  });

  it("7. Enforces RBAC permissions and strict cross-organization tenant isolation", async () => {
    // Viewer lacks item:create
    const viewerRes = await app.inject({
      method: "POST",
      url: "/api/v1/addons/groups",
      headers: { authorization: `Bearer ${viewerTok}` },
      payload: { code: "NOPE", name: "Blocked" },
    });
    assert.equal(viewerRes.statusCode, 403);

    // Org 2 cannot read Org 1 addon group or template engineering
    const crossAddon = await app.inject({
      method: "GET",
      url: `/api/v1/addons/groups/${toppingGroupId}`,
      headers: { authorization: `Bearer ${org2Tok}` },
    });
    assert.equal(crossAddon.statusCode, 404);

    const crossVariant = await app.inject({
      method: "GET",
      url: `/api/v1/variants/${largeChocolateVariantId}`,
      headers: { authorization: `Bearer ${org2Tok}` },
    });
    assert.equal(crossVariant.statusCode, 404);

    const crossEng = await app.inject({
      method: "GET",
      url: `/api/v1/production/items/${largeChocolateVariantId}/effective-engineering`,
      headers: { authorization: `Bearer ${org2Tok}` },
    });
    assert.equal(crossEng.statusCode, 404);
  });

  it("8. Blocks deleting bound AddonGroup and allows deleting unbound AddonGroup", async () => {
    const blockedDel = await app.inject({
      method: "DELETE",
      url: `/api/v1/addons/groups/${toppingGroupId}`,
      headers: { authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(blockedDel.statusCode, 400);

    const tempGroupRes = await app.inject({
      method: "POST",
      url: "/api/v1/addons/groups",
      headers: { authorization: `Bearer ${ownerTok}` },
      payload: {
        code: "TEMP_GLAZE",
        name: "Temporary Glaze",
        options: [{ code: "CLEAR", name: "Clear Glaze", priceDeltaCents: 100 }],
      },
    });
    assert.equal(tempGroupRes.statusCode, 201, tempGroupRes.body);
    const tempGroupId = tempGroupRes.json().id;

    const okDel = await app.inject({
      method: "DELETE",
      url: `/api/v1/addons/groups/${tempGroupId}`,
      headers: { authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(okDel.statusCode, 200, okDel.body);
    assert.equal(okDel.json().deletedGroupId, tempGroupId);

    const fetchDeleted = await app.inject({
      method: "GET",
      url: `/api/v1/addons/groups/${tempGroupId}`,
      headers: { authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(fetchDeleted.statusCode, 404);
  });
});
