import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException } from "@nestjs/common";
import {
  ExpiryEnforcementMode,
  ItemStatus,
  ItemType,
  LocationStatus,
  LotAllocationStrategy,
  LowStockAlertSeverity,
  LowStockAlertStatus,
  PurchaseOrderStatus,
  ReplenishmentDraftScope,
  ReplenishmentDraftStatus,
  StaffNotificationCategory,
  SupplierStatus,
  ThresholdSource,
} from "@scace/db";
import { ExpiryService } from "../expiry/expiry.service.js";
import { resolveEffectiveLowStockThreshold } from "./low-stock.utils.js";
import { ReplenishmentService } from "./replenishment.service.js";

function createReplenishmentHarness() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const locations = new Map<string, any>([
    [
      "loc_main",
      {
        id: "loc_main",
        organizationId: "org_1",
        code: "MAIN",
        name: "Main Warehouse",
        status: LocationStatus.ACTIVE,
      },
    ],
    [
      "loc_east",
      {
        id: "loc_east",
        organizationId: "org_1",
        code: "EAST",
        name: "East Branch",
        status: LocationStatus.ACTIVE,
      },
    ],
  ]);

  const items = new Map<string, any>([
    [
      "item_flour",
      {
        id: "item_flour",
        organizationId: "org_1",
        sku: "RM-FLOUR-25",
        name: "Bread Flour 25kg",
        type: ItemType.RAW_MATERIAL,
        unitOfMeasure: "bag",
        costPriceCents: 2000,
        currency: "USD",
        reorderPoint: 15,
        targetStockQty: 50,
        trackInventory: true,
        trackExpiry: true,
        shelfLifeDays: 180,
        expiryWarningDays: 30,
        expiryCriticalDays: 7,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        status: ItemStatus.ACTIVE,
      },
    ],
    [
      "item_butter",
      {
        id: "item_butter",
        organizationId: "org_1",
        sku: "RM-BUTTER-10",
        name: "Cultured Butter 10kg",
        type: ItemType.RAW_MATERIAL,
        unitOfMeasure: "block",
        costPriceCents: 4500,
        currency: "USD",
        reorderPoint: null,
        targetStockQty: null,
        trackInventory: true,
        trackExpiry: true,
        shelfLifeDays: 60,
        expiryWarningDays: 14,
        expiryCriticalDays: 3,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        status: ItemStatus.ACTIVE,
      },
    ],
    [
      "item_loaf",
      {
        id: "item_loaf",
        organizationId: "org_1",
        sku: "FG-SOURDOUGH",
        name: "Country Sourdough Loaf",
        type: ItemType.SELLABLE,
        unitOfMeasure: "loaf",
        costPriceCents: 350,
        currency: "USD",
        reorderPoint: 10,
        targetStockQty: 40,
        trackInventory: true,
        trackExpiry: true,
        shelfLifeDays: 3,
        expiryWarningDays: 2,
        expiryCriticalDays: 1,
        lotAllocationStrategy: LotAllocationStrategy.FEFO,
        status: ItemStatus.ACTIVE,
      },
    ],
  ]);

  const suppliers = new Map<string, any>([
    [
      "sup_mill",
      {
        id: "sup_mill",
        organizationId: "org_1",
        code: "SUP-MILL",
        name: "Valley Grain Mill",
        currency: "USD",
        status: SupplierStatus.ACTIVE,
      },
    ],
    [
      "sup_dairy",
      {
        id: "sup_dairy",
        organizationId: "org_1",
        code: "SUP-DAIRY",
        name: "Highland Creamery",
        currency: "USD",
        status: SupplierStatus.ACTIVE,
      },
    ],
  ]);

  const supplierItems: any[] = [
    {
      id: "si_1",
      organizationId: "org_1",
      itemId: "item_flour",
      supplierId: "sup_mill",
      unitCostCents: 1950,
      currency: "USD",
      minOrderQty: 10,
      isPreferred: true,
      isActive: true,
    },
    {
      id: "si_2",
      organizationId: "org_1",
      itemId: "item_butter",
      supplierId: "sup_dairy",
      unitCostCents: 4400,
      currency: "USD",
      minOrderQty: 5,
      isPreferred: true,
      isActive: true,
    },
  ];

  const stockBalances = new Map<string, any>([
    [
      "item_flour:loc_main",
      {
        id: "sb_1",
        organizationId: "org_1",
        itemId: "item_flour",
        locationId: "loc_main",
        onHandQty: 8,
        reservedQty: 2,
        reorderPointOverride: null,
        targetStockQtyOverride: null,
        lowStockAlertsEnabled: true,
      },
    ],
    [
      "item_flour:loc_east",
      {
        id: "sb_2",
        organizationId: "org_1",
        itemId: "item_flour",
        locationId: "loc_east",
        onHandQty: 4,
        reservedQty: 4,
        reorderPointOverride: 12,
        targetStockQtyOverride: 30,
        lowStockAlertsEnabled: true,
      },
    ],
    [
      "item_butter:loc_main",
      {
        id: "sb_3",
        organizationId: "org_1",
        itemId: "item_butter",
        locationId: "loc_main",
        onHandQty: 5,
        reservedQty: 0,
        reorderPointOverride: null,
        targetStockQtyOverride: null,
        lowStockAlertsEnabled: true,
      },
    ],
    [
      "item_butter:loc_east",
      {
        id: "sb_4",
        organizationId: "org_1",
        itemId: "item_butter",
        locationId: "loc_east",
        onHandQty: 0,
        reservedQty: 0,
        reorderPointOverride: null,
        targetStockQtyOverride: null,
        lowStockAlertsEnabled: false, // suppressed!
      },
    ],
    [
      "item_loaf:loc_main",
      {
        id: "sb_5",
        organizationId: "org_1",
        itemId: "item_loaf",
        locationId: "loc_main",
        onHandQty: 60,
        reservedQty: 0,
        reorderPointOverride: null,
        targetStockQtyOverride: null,
        lowStockAlertsEnabled: true,
      },
    ],
    [
      "item_loaf:loc_east",
      {
        id: "sb_6",
        organizationId: "org_1",
        itemId: "item_loaf",
        locationId: "loc_east",
        onHandQty: 50,
        reservedQty: 0,
        reorderPointOverride: null,
        targetStockQtyOverride: null,
        lowStockAlertsEnabled: true,
      },
    ],
  ]);

  let lowStockPolicy: any = {
    id: "pol_ls_1",
    organizationId: "org_1",
    defaultReorderPoint: 10,
    defaultTargetStockQty: 25,
    scanIntervalMinutes: 60,
    isScannerActive: true,
    lastScannedAt: null,
    lastScanSummary: null,
  };

  let expiryPolicy: any = {
    id: "pol_exp_1",
    organizationId: "org_1",
    warningDays: 30,
    criticalDays: 7,
    enforcementMode: ExpiryEnforcementMode.BLOCK_EXPIRED,
    autoQuarantineExpired: false,
    autoQuarantineOnCriticalDays: null,
    scanIntervalMinutes: 60,
    isScannerActive: true,
    lastScannedAt: null,
    lastScanSummary: null,
  };

  const lowStockAlerts = new Map<string, any>();
  const drafts = new Map<string, any>();
  const draftLines = new Map<string, any>();
  const purchaseOrders = new Map<string, any>();
  const expiryAlerts = new Map<string, any>();
  const notificationsSent: any[] = [];
  const outboxEvents: any[] = [];

  const stockLots: any[] = [
    {
      id: "lot_raw_near",
      organizationId: "org_1",
      itemId: "item_flour",
      locationId: "loc_main",
      lotNumber: "LOT-RM-01",
      batchCode: null,
      goodsReceiptLineId: "grl_1",
      producedFromBatches: [],
      onHandQty: 20,
      quarantinedQty: 0,
      unitCostCents: 2000,
      receivedAt: new Date(),
      expiresAt: new Date(Date.now() + 5 * 86_400_000),
      createdAt: new Date(),
    },
    {
      id: "lot_prod_expired",
      organizationId: "org_1",
      itemId: "item_loaf",
      locationId: "loc_main",
      lotNumber: "LOT-FG-01",
      batchCode: "BCH-001",
      goodsReceiptLineId: null,
      producedFromBatches: [{ id: "batch_1" }],
      onHandQty: 12,
      quarantinedQty: 0,
      unitCostCents: 350,
      receivedAt: new Date(),
      expiresAt: new Date(Date.now() - 2 * 86_400_000),
      createdAt: new Date(),
    },
  ];

  const attachDraftRelations = (draft: any) => {
    const lines = Array.from(draftLines.values())
      .filter((l) => l.draftId === draft.id)
      .map((l) => ({
        ...l,
        item: items.get(l.itemId),
        location: locations.get(l.locationId),
        supplier: l.supplierId ? suppliers.get(l.supplierId) ?? null : null,
        generatedPurchaseOrder: l.generatedPurchaseOrderId
          ? purchaseOrders.get(l.generatedPurchaseOrderId) ?? null
          : null,
      }));
    return {
      ...draft,
      location: draft.locationId ? locations.get(draft.locationId) ?? null : null,
      lines,
    };
  };

  const mockTx: any = {
    lowStockPolicy: {
      findUnique: async ({ where }: any) =>
        lowStockPolicy.organizationId === where.organizationId ? lowStockPolicy : null,
      upsert: async ({ create, update }: any) => {
        lowStockPolicy = { ...lowStockPolicy, ...create, ...update };
        return lowStockPolicy;
      },
    },
    stockExpiryPolicy: {
      findUnique: async ({ where }: any) =>
        expiryPolicy.organizationId === where.organizationId ? expiryPolicy : null,
      upsert: async ({ create, update }: any) => {
        expiryPolicy = { ...expiryPolicy, ...create, ...update };
        return expiryPolicy;
      },
    },
    expiryPolicy: {
      findUnique: async ({ where }: any) =>
        expiryPolicy.organizationId === where.organizationId ? expiryPolicy : null,
      upsert: async ({ create, update }: any) => {
        expiryPolicy = { ...expiryPolicy, ...create, ...update };
        return expiryPolicy;
      },
    },
    item: {
      findMany: async ({ where }: any) =>
        Array.from(items.values()).filter((i) => i.organizationId === where.organizationId),
      findFirst: async ({ where }: any) => {
        const i = items.get(where.id);
        return i && i.organizationId === where.organizationId ? i : null;
      },
    },
    location: {
      findMany: async ({ where }: any) =>
        Array.from(locations.values()).filter((l) => l.organizationId === where.organizationId),
      findFirst: async ({ where }: any) => {
        if (where.id) {
          const l = locations.get(where.id);
          return l && l.organizationId === where.organizationId ? l : null;
        }
        return (
          Array.from(locations.values()).find(
            (l) => l.organizationId === where.organizationId,
          ) ?? null
        );
      },
    },
    stockBalance: {
      findMany: async ({ where }: any) =>
        Array.from(stockBalances.values()).filter(
          (b) => b.organizationId === where.organizationId,
        ),
      findUnique: async ({ where }: any) => {
        const k = where.organizationId_itemId_locationId;
        return stockBalances.get(`${k.itemId}:${k.locationId}`) ?? null;
      },
      upsert: async ({ where, create, update }: any) => {
        const k = where.organizationId_itemId_locationId;
        const key = `${k.itemId}:${k.locationId}`;
        const existing = stockBalances.get(key);
        const next = existing
          ? { ...existing, ...update }
          : { id: nextId("sb"), onHandQty: 0, reservedQty: 0, ...create };
        stockBalances.set(key, next);
        return next;
      },
    },
    supplier: {
      findFirst: async ({ where }: any) => {
        const s = suppliers.get(where.id);
        return s && s.organizationId === where.organizationId ? s : null;
      },
    },
    supplierItem: {
      findMany: async ({ where }: any) =>
        supplierItems
          .filter(
            (si) =>
              si.organizationId === where.organizationId &&
              (!where.itemId || si.itemId === where.itemId) &&
              si.isActive,
          )
          .map((si) => ({ ...si, supplier: suppliers.get(si.supplierId) })),
      findFirst: async ({ where }: any) => {
        const match = supplierItems.find(
          (si) =>
            si.organizationId === where.organizationId &&
            (!where.itemId || si.itemId === where.itemId) &&
            (!where.supplierId || si.supplierId === where.supplierId) &&
            si.isActive,
        );
        return match ? { ...match, supplier: suppliers.get(match.supplierId) } : null;
      },
    },
    lowStockAlert: {
      findMany: async ({ where }: any) =>
        Array.from(lowStockAlerts.values())
          .filter((a) => {
            if (a.organizationId !== where.organizationId) return false;
            if (where.status?.in && !where.status.in.includes(a.status)) return false;
            if (where.locationId && a.locationId !== where.locationId) return false;
            return true;
          })
          .map((a) => ({
            ...a,
            item: items.get(a.itemId),
            location: locations.get(a.locationId),
            preferredSupplier: a.preferredSupplierId
              ? suppliers.get(a.preferredSupplierId) ?? null
              : null,
          })),
      findFirst: async ({ where }: any) =>
        Array.from(lowStockAlerts.values()).find(
          (a) =>
            a.organizationId === where.organizationId &&
            (!where.dedupeKey || a.dedupeKey === where.dedupeKey) &&
            (!where.id || a.id === where.id),
        ) ?? null,
      create: async ({ data }: any) => {
        const row = { id: nextId("lsa"), createdAt: new Date(), updatedAt: new Date(), ...data };
        lowStockAlerts.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const existing = lowStockAlerts.get(where.id);
        const next = { ...existing, ...data, updatedAt: new Date() };
        lowStockAlerts.set(where.id, next);
        return next;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const a of lowStockAlerts.values()) {
          if (where.id?.in && !where.id.in.includes(a.id)) continue;
          Object.assign(a, data);
          count += 1;
        }
        return { count };
      },
    },
    replenishmentDraft: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId("draft"),
          status: ReplenishmentDraftStatus.DRAFT,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        drafts.set(row.id, row);
        return row;
      },
      findFirst: async ({ where }: any) => {
        const d = drafts.get(where.id);
        if (!d || d.organizationId !== where.organizationId) return null;
        return attachDraftRelations(d);
      },
      update: async ({ where, data }: any) => {
        const d = drafts.get(where.id);
        const next = { ...d, ...data, updatedAt: new Date() };
        drafts.set(where.id, next);
        return attachDraftRelations(next);
      },
    },
    replenishmentDraftLine: {
      upsert: async ({ where, create, update }: any) => {
        const k = where.organizationId_draftId_itemId_locationId;
        const existing = Array.from(draftLines.values()).find(
          (l) =>
            l.organizationId === k.organizationId &&
            l.draftId === k.draftId &&
            l.itemId === k.itemId &&
            l.locationId === k.locationId,
        );
        if (existing) {
          const next = { ...existing, ...update };
          draftLines.set(existing.id, next);
          return next;
        }
        const row = { id: nextId("dline"), createdAt: new Date(), updatedAt: new Date(), ...create };
        draftLines.set(row.id, row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const l of draftLines.values()) {
          if (l.draftId !== where.draftId) continue;
          if (where.id?.in && !where.id.in.includes(l.id)) continue;
          Object.assign(l, data);
          count += 1;
        }
        return { count };
      },
    },
    purchaseOrder: {
      create: async ({ data }: any) => {
        const { lines, ...rest } = data;
        const po = {
          id: nextId("po"),
          ...rest,
          lines: (lines?.create ?? []).map((ln: any) => ({ id: nextId("pol"), ...ln })),
          supplier: suppliers.get(rest.supplierId),
          location: locations.get(rest.locationId),
        };
        purchaseOrders.set(po.id, po);
        return po;
      },
    },
    stockLot: {
      findMany: async ({ where }: any) =>
        stockLots
          .filter((l) => {
            if (l.organizationId !== where.organizationId) return false;
            const item = items.get(l.itemId);
            if (where.item?.type && item?.type !== where.item.type) return false;
            if (where.batchCode?.not === null && !l.batchCode) return false;
            if (where.batchCode === null && l.batchCode !== null) return false;
            if (where.goodsReceiptLineId?.not === null && !l.goodsReceiptLineId) return false;
            if (where.goodsReceiptLineId === null && l.goodsReceiptLineId !== null) return false;
            return true;
          })
          .map((l) => ({
            ...l,
            item: items.get(l.itemId),
            location: locations.get(l.locationId),
          })),
      update: async ({ where, data }: any) => {
        const lot = stockLots.find((l) => l.id === where.id);
        Object.assign(lot, data);
        return lot;
      },
    },
    stockExpiryAlert: {
      findMany: async ({ where }: any) =>
        Array.from(expiryAlerts.values())
          .filter((a) => {
            if (a.organizationId !== where.organizationId) return false;
            if (where.status?.in && !where.status.in.includes(a.status)) return false;
            return true;
          })
          .map((a) => ({
            ...a,
            item: items.get(a.itemId),
            location: locations.get(a.locationId),
            stockLot: stockLots.find((l) => l.id === a.stockLotId) ?? null,
          })),
      findFirst: async ({ where }: any) =>
        Array.from(expiryAlerts.values()).find(
          (a) =>
            a.organizationId === where.organizationId &&
            (!where.dedupeKey || a.dedupeKey === where.dedupeKey) &&
            (!where.stockLotId || a.stockLotId === where.stockLotId),
        ) ?? null,
      findUnique: async ({ where }: any) => {
        const k = where.organizationId_dedupeKey;
        if (!k) return null;
        return (
          Array.from(expiryAlerts.values()).find(
            (a) => a.organizationId === k.organizationId && a.dedupeKey === k.dedupeKey,
          ) ?? null
        );
      },
      create: async ({ data }: any) => {
        const row = { id: nextId("ea"), createdAt: new Date(), updatedAt: new Date(), ...data };
        expiryAlerts.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = expiryAlerts.get(where.id);
        const next = { ...row, ...data };
        expiryAlerts.set(where.id, next);
        return next;
      },
    },
    expiryAlert: {
      findMany: async ({ where }: any) =>
        Array.from(expiryAlerts.values())
          .filter((a) => {
            if (a.organizationId !== where.organizationId) return false;
            if (where.status?.in && !where.status.in.includes(a.status)) return false;
            return true;
          })
          .map((a) => ({
            ...a,
            item: items.get(a.itemId),
            location: locations.get(a.locationId),
            stockLot: stockLots.find((l) => l.id === a.stockLotId) ?? null,
          })),
      findFirst: async ({ where }: any) =>
        Array.from(expiryAlerts.values()).find(
          (a) => a.organizationId === where.organizationId && a.dedupeKey === where.dedupeKey,
        ) ?? null,
      create: async ({ data }: any) => {
        const row = { id: nextId("ea"), createdAt: new Date(), updatedAt: new Date(), ...data };
        expiryAlerts.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = expiryAlerts.get(where.id);
        const next = { ...row, ...data };
        expiryAlerts.set(where.id, next);
        return next;
      },
    },
    auditLog: {
      create: async ({ data }: any) => ({ id: nextId("aud"), ...data }),
    },
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockTx),
  };

  const prismaService: any = { raw: mockTx };
  const staffNotificationsService: any = {
    notifyUsers: async (input: any) => {
      notificationsSent.push(input);
      return { createdCount: 1 };
    },
  };
  const outboxService: any = {
    emitEvent: async (input: any) => {
      outboxEvents.push(input);
      return { event: { id: nextId("evt") }, queuedCount: 0 };
    },
  };

  const redisService: any = {
    getClient: () => null,
    isEnabled: () => false,
  };
  const analyticsService: any = {
    invalidateOrganization: async () => {},
    captureDomainEvent: () => {},
  };

  const replenishmentService = new ReplenishmentService(prismaService, staffNotificationsService);
  const expiryService = new ExpiryService(
    prismaService,
    redisService,
    outboxService,
    analyticsService,
    undefined,
    staffNotificationsService,
  );

  return {
    tenant: { organizationId: "org_1", userId: "usr_mgr", role: "manager" } as any,
    replenishmentService,
    expiryService,
    stockBalances,
    lowStockAlerts,
    purchaseOrders,
    notificationsSent,
    outboxEvents,
    draftLines,
    drafts,
  };
}

describe("Low-Stock 3-Tier Threshold Resolution", () => {
  it("resolves LOCATION -> ITEM -> ORG_DEFAULT precedence, respects alert suppression, and applies supplier MOQ", () => {
    const policy = { defaultReorderPoint: 10, defaultTargetStockQty: 25 };

    const fromOrg = resolveEffectiveLowStockThreshold(
      { onHandQty: 8, reservedQty: 0, reorderPointOverride: null, targetStockQtyOverride: null, lowStockAlertsEnabled: true },
      { reorderPoint: null, targetStockQty: null },
      policy,
    );
    assert.equal(fromOrg.thresholdSource, ThresholdSource.ORG_DEFAULT);
    assert.equal(fromOrg.effectiveThreshold, 10);
    assert.equal(fromOrg.isLowStock, true);
    assert.equal(fromOrg.severity, LowStockAlertSeverity.WARNING);
    assert.equal(fromOrg.suggestedOrderQty, 17);

    const fromItem = resolveEffectiveLowStockThreshold(
      { onHandQty: 5, reservedQty: 5, reorderPointOverride: null, targetStockQtyOverride: null, lowStockAlertsEnabled: true },
      { reorderPoint: 15, targetStockQty: 50 },
      policy,
      60, // MOQ higher than target deficit
    );
    assert.equal(fromItem.thresholdSource, ThresholdSource.ITEM);
    assert.equal(fromItem.effectiveThreshold, 15);
    assert.equal(fromItem.severity, LowStockAlertSeverity.CRITICAL);
    assert.equal(fromItem.suggestedOrderQty, 60);

    const fromLoc = resolveEffectiveLowStockThreshold(
      { onHandQty: 14, reservedQty: 0, reorderPointOverride: 12, targetStockQtyOverride: 30, lowStockAlertsEnabled: true },
      { reorderPoint: 20, targetStockQty: 50 },
      policy,
    );
    assert.equal(fromLoc.thresholdSource, ThresholdSource.LOCATION);
    assert.equal(fromLoc.effectiveThreshold, 12);
    assert.equal(fromLoc.isLowStock, false);

    const suppressed = resolveEffectiveLowStockThreshold(
      { onHandQty: 0, reservedQty: 0, reorderPointOverride: null, targetStockQtyOverride: null, lowStockAlertsEnabled: false },
      { reorderPoint: 10, targetStockQty: 30 },
      policy,
    );
    assert.equal(suppressed.isLowStock, false);
    assert.equal(suppressed.severity, null);
  });
});

describe("Low-Stock Alerts, In-App Only Notifications & Supplier-Grouped Draft POs", () => {
  it("creates, auto-resolves low-stock alerts, emits strictly in-app notifications (skipPush: true), and groups org-wide POs by supplier", async () => {
    const h = createReplenishmentHarness();

    const scan1 = await h.replenishmentService.runScanForOrganization("org_1", "MANUAL");
    assert.equal(scan1.lowStockCount, 3); // flour@main, flour@east, butter@main (butter@east suppressed)
    assert.equal(scan1.alertsCreated, 3);
    assert.equal(scan1.alertsAutoResolved, 0);

    // Every low-stock notification must be strictly in-app only
    assert.equal(h.notificationsSent.length, 3);
    for (const notif of h.notificationsSent) {
      assert.equal(notif.category, StaffNotificationCategory.LOW_STOCK);
      assert.equal(notif.skipPush, true);
    }
    // Zero email/outbox fan-out for low-stock alerts
    assert.equal(h.outboxEvents.length, 0);

    // Idempotent second scan does not duplicate alerts or notifications
    const scan2 = await h.replenishmentService.runScanForOrganization("org_1", "MANUAL");
    assert.equal(scan2.alertsCreated, 0);
    assert.equal(h.notificationsSent.length, 3);

    // Create organization-wide draft populated from open low-stock alerts
    const draft = await h.replenishmentService.createDraft(h.tenant, {
      title: "Weekly Org Restock",
      scope: ReplenishmentDraftScope.ORGANIZATION,
      populateFromLowStock: true,
    });
    assert.equal(draft.lines.length, 3);

    // Preview groups lines automatically by supplier (2 suppliers: Valley Grain Mill + Highland Creamery)
    const preview = await h.replenishmentService.previewPurchaseOrders(h.tenant, draft.id, "loc_main");
    assert.equal(preview.canGenerate, true);
    assert.equal(preview.supplierGroups.length, 2);

    const millGroup = preview.supplierGroups.find((g) => g.supplierId === "sup_mill");
    assert.ok(millGroup);
    assert.equal(millGroup.items.length, 1); // flour merged across MAIN + EAST!
    assert.equal(millGroup.items[0]!.locationBreakdown.length, 2);

    // Generate draft POs automatically grouped by supplier
    const generated = await h.replenishmentService.generatePurchaseOrders(h.tenant, draft.id, {
      defaultLocationId: "loc_main",
    });
    assert.equal(generated.purchaseOrdersCreated, 2);

    const millPo = generated.purchaseOrders.find((p: any) => p.supplierId === "sup_mill");
    assert.ok(millPo);
    assert.equal(millPo.status, PurchaseOrderStatus.DRAFT);
    assert.match(millPo.notes ?? "", /Branch breakdown:/);
    assert.match(millPo.notes ?? "", /Main Warehouse:/);
    assert.match(millPo.notes ?? "", /East Branch:/);

    const convertedDraft = h.drafts.get(draft.id);
    assert.equal(convertedDraft.status, ReplenishmentDraftStatus.CONVERTED);

    // Confirm recovery auto-resolves alert
    h.stockBalances.get("item_butter:loc_main").onHandQty = 30;
    const scan3 = await h.replenishmentService.runScanForOrganization("org_1", "MANUAL");
    assert.equal(scan3.alertsAutoResolved, 1);
    const butterAlert = Array.from(h.lowStockAlerts.values()).find(
      (a) => a.itemId === "item_butter" && a.locationId === "loc_main",
    );
    assert.equal(butterAlert.status, LowStockAlertStatus.RESOLVED);
  });

  it("rejects PO generation when any draft line lacks an assigned supplier", async () => {
    const h = createReplenishmentHarness();
    const draft = await h.replenishmentService.createDraft(h.tenant, {
      scope: ReplenishmentDraftScope.LOCATION,
      locationId: "loc_main",
      lines: [
        {
          itemId: "item_loaf", // no preferred supplier
          locationId: "loc_main",
          orderQty: 20,
        },
      ],
    });

    await assert.rejects(
      () => h.replenishmentService.generatePurchaseOrders(h.tenant, draft.id),
      BadRequestException,
    );
  });
});

describe("Expiry In-App Notifications & Filtering", () => {
  it("dispatches deduplicated in-app EXPIRY notifications with skipPush: true for raw and produced lots", async () => {
    const h = createReplenishmentHarness();

    const scan = await h.expiryService.runScanForOrganization("org_1", "MANUAL");
    assert.equal(scan.alertsCreated, 2);

    const expiryNotifs = h.notificationsSent.filter(
      (n) => n.category === StaffNotificationCategory.EXPIRY,
    );
    assert.equal(expiryNotifs.length, 2);
    for (const notif of expiryNotifs) {
      assert.equal(notif.skipPush, true);
    }

    // Filter lots by origin & itemType
    const producedLots = await h.expiryService.listLots(h.tenant, {
      limit: 50,
      origin: "PRODUCED",
    });
    assert.equal(producedLots.items.length, 1);
    assert.equal(producedLots.items[0]!.lotNumber, "LOT-FG-01");
    assert.equal(producedLots.items[0]!.origin, "PRODUCED");

    const rawLots = await h.expiryService.listLots(h.tenant, {
      limit: 50,
      itemType: ItemType.RAW_MATERIAL,
      origin: "PURCHASED",
    });
    assert.equal(rawLots.items.length, 1);
    assert.equal(rawLots.items[0]!.lotNumber, "LOT-RM-01");
  });
});
