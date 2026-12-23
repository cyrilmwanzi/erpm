import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CustomerPaymentStatus,
  LocationStatus,
  OrderChannel,
  OrderStatus,
  StaffStatus,
  StockMovementType,
} from "@scace/db";
import { hashPinSecret } from "../auth/crypto.utils.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { InvoicesPaymentsService } from "./invoices-payments.service.js";
import { OrdersService } from "./orders.service.js";

function createTestFixture() {
  const managerPin = "4829";
  const managerHash = hashPinSecret(managerPin);
  const orders = new Map<string, any>();
  const payments = new Map<string, any>();
  const receipts = new Map<string, any>();
  const stockBalances = new Map<string, any>();
  const stockMovements: any[] = [];
  const auditLogs: any[] = [];

  stockBalances.set("item_a", {
    id: "sb_a",
    organizationId: "org_1",
    itemId: "item_a",
    locationId: "loc_1",
    onHandQty: 20,
    reservedQty: 0,
  });
  stockBalances.set("item_b", {
    id: "sb_b",
    organizationId: "org_1",
    itemId: "item_b",
    locationId: "loc_1",
    onHandQty: 10,
    reservedQty: 0,
  });

  const prismaRaw: any = {
    $transaction: async (cb: (tx: any) => Promise<any>) => cb(prismaRaw),
    staffDeviceCredential: {
      findMany: async () => [
        {
          id: "cred_mgr",
          staffId: "staff_mgr",
          pinHash: managerHash,
          isActive: true,
          staff: {
            id: "staff_mgr",
            status: StaffStatus.ACTIVE,
            member: { userId: "user_mgr", role: "manager" },
          },
        },
        {
          id: "cred_cashier",
          staffId: "staff_cashier",
          pinHash: hashPinSecret("1111"),
          isActive: true,
          staff: {
            id: "staff_cashier",
            status: StaffStatus.ACTIVE,
            member: { userId: "user_cashier", role: "member" },
          },
        },
      ],
    },
    location: {
      findFirst: async () => ({
        id: "loc_1",
        code: "MAIN",
        name: "Main Branch",
        type: "BRANCH",
        status: LocationStatus.ACTIVE,
      }),
    },
    customer: { findFirst: async () => null },
    organization: { findUnique: async () => ({ id: "org_1", name: "Scace" }) },
    organizationSettings: {
      findUnique: async () => ({
        companyLegalName: "Scace Ltd",
        defaultCurrency: "KES",
      }),
    },
    item: {
      findFirst: async ({ where }: any) => ({
        id: where.id,
        sku: where.id === "item_a" ? "SKU-A" : "SKU-B",
        trackInventory: true,
        isBundle: false,
      }),
      findFirstOrThrow: async ({ where }: any) => ({
        id: where.id,
        sku: where.id === "item_a" ? "SKU-A" : "SKU-B",
        trackInventory: true,
        isBundle: false,
      }),
      findMany: async ({ where }: any) =>
        (where.id?.in ?? []).map((id: string) => ({
          id,
          sku: id === "item_a" ? "SKU-A" : "SKU-B",
          name: id === "item_a" ? "Item A" : "Item B",
          trackInventory: true,
          isBundle: false,
          bundleComponents: [],
        })),
    },
    stockBalance: {
      findUnique: async ({ where }: any) => {
        const itemId = where.organizationId_itemId_locationId.itemId;
        return stockBalances.get(itemId) ?? null;
      },
      findMany: async () => Array.from(stockBalances.values()),
      update: async ({ where, data }: any) => {
        const entry = Array.from(stockBalances.values()).find((s) => s.id === where.id);
        if (entry) Object.assign(entry, data);
        return entry;
      },
      create: async ({ data }: any) => {
        const rec = { id: `sb_${data.itemId}`, ...data };
        stockBalances.set(data.itemId, rec);
        return rec;
      },
      updateMany: async ({ where, data }: any) => {
        const entry = Array.from(stockBalances.values()).find((s) => s.id === where.id);
        if (!entry) return { count: 0 };
        if (data.onHandQty?.decrement) entry.onHandQty -= data.onHandQty.decrement;
        if (data.onHandQty?.increment) entry.onHandQty += data.onHandQty.increment;
        return { count: 1 };
      },
    },
    stockLot: {
      findMany: async () => [],
    },
    stockMovement: {
      create: async ({ data }: any) => {
        stockMovements.push(data);
        return data;
      },
    },
    order: {
      create: async ({ data }: any) => {
        const id = `ord_${orders.size + 1}`;
        const lines = (data.lines?.create ?? []).map((l: any, idx: number) => ({
          id: `ol_${id}_${idx + 1}`,
          ...l,
          addons: [],
          item: {
            id: l.itemId,
            sku: l.sku,
            trackInventory: true,
            isBundle: false,
          },
        }));
        const rec = {
          id,
          ...data,
          location: { id: "loc_1", code: "MAIN", name: "Main Branch", type: "BRANCH" },
          customer: null,
          lines,
        };
        orders.set(id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const rec = orders.get(where.id);
        if (rec) Object.assign(rec, data);
        return rec;
      },
    },
    customerPayment: {
      create: async ({ data }: any) => {
        const id = `pay_${payments.size + 1}`;
        const rec = { id, ...data };
        payments.set(id, rec);
        return rec;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const pay of payments.values()) {
          if (where.id && typeof where.id === "string" && pay.id !== where.id) continue;
          if (where.id?.not && pay.id === where.id.not) continue;
          if (where.orderId && pay.orderId !== where.orderId) continue;
          if (where.status && pay.status !== where.status) continue;
          Object.assign(pay, data);
          count += 1;
        }
        return { count };
      },
    },
    paymentReceipt: {
      create: async ({ data }: any) => {
        const id = `rcp_${receipts.size + 1}`;
        const rec = { id, ...data };
        receipts.set(id, rec);
        return rec;
      },
      findFirst: async ({ where }: any) => {
        const rec = receipts.get(where.id);
        if (!rec) return null;
        return {
          ...rec,
          payment: payments.get(rec.paymentId),
          order: orders.get(rec.orderId),
          salesInvoice: null,
        };
      },
      update: async ({ where, data }: any) => {
        const rec = receipts.get(where.id);
        if (rec) Object.assign(rec, data);
        return rec;
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        auditLogs.push(data);
        return data;
      },
    },
  };

  const pricingEngine: any = {
    calculateQuote: async (_tenant: any, req: any) => {
      const lines = req.lines.map((l: any) => {
        const unit =
          l.overrideUnitPriceCents ?? (l.itemId === "item_a" ? 10000 : 20000);
        const lineSubtotal = unit * l.quantity;
        return {
          itemId: l.itemId,
          packId: null,
          servicePlanId: null,
          sku: l.itemId === "item_a" ? "SKU-A" : "SKU-B",
          name: l.itemId === "item_a" ? "Item A" : "Item B",
          unitOfMeasure: "EACH",
          unitsPerPack: 1,
          quantity: l.quantity,
          totalBaseUnits: l.quantity,
          bonusUnits: 0,
          variantKind: "STANDARD",
          pricingModel: "STANDARD",
          listUnitPriceCents: l.itemId === "item_a" ? 10000 : 20000,
          effectiveUnitPriceCents: unit,
          tierSubtotalCents: lineSubtotal,
          addonsTotalCents: 0,
          selectedAddons: [],
          appliedTiers: [],
          appliedDiscounts: [],
          lineDiscountCents: 0,
          finalLineTotalCents: lineSubtotal,
          bundleBreakdown: null,
          parentItemId: null,
          pricingInheritedFromParent: false,
          variantAttributes: null,
        };
      });
      const subtotal = lines.reduce((s: number, l: any) => s + l.finalLineTotalCents, 0);
      return {
        currency: "KES",
        promoCodes: req.promoCodes ?? [],
        lines,
        subtotalAfterTiersCents: subtotal,
        totalDiscountCents: 0,
        totalCents: subtotal,
      };
    },
  };

  const analytics: any = { captureDomainEvent: () => undefined };
  const tenant: AuthenticatedOrganization = {
    userId: "user_cashier",
    organizationId: "org_1",
    role: "member",
    memberId: "mem_1",
    deviceLocationId: "loc_1",
  } as any;

  const ordersService = new OrdersService(
    { raw: prismaRaw } as any,
    pricingEngine,
    analytics,
    {} as any,
  );
  const invoicesService = new InvoicesPaymentsService(
    { raw: prismaRaw } as any,
    {} as any,
    {} as any,
    analytics,
  );

  return {
    managerPin,
    tenant,
    ordersService,
    invoicesService,
    orders,
    payments,
    receipts,
    stockBalances,
    stockMovements,
    auditLogs,
  };
}

describe("POS split payments, manual discounts, manager PIN, and partial refunds", () => {
  it("enforces manager PIN for manual discounts and price overrides", async () => {
    const fx = createTestFixture();

    await assert.rejects(
      () =>
        fx.ordersService.posCheckout(fx.tenant, {
          locationId: "loc_1",
          cartDiscount: { type: "PERCENT", value: 10, reason: "VIP" },
          lines: [{ itemId: "item_a", quantity: 1 }],
        }),
      /Manager PIN is required/,
    );

    await assert.rejects(
      () =>
        fx.ordersService.posCheckout(fx.tenant, {
          locationId: "loc_1",
          managerPin: "1111", // non-manager cashier PIN
          lines: [{ itemId: "item_a", quantity: 1, overrideUnitPriceCents: 8000 }],
        }),
      /Invalid manager PIN/,
    );
  });

  it("applies line + cart manual discounts and completes a multi-tender split checkout", async () => {
    const fx = createTestFixture();
    // item_a: 2 x 10000 = 20000, line 10% off -> 18000 (-2000)
    // item_b: 1 x 20000 = 20000
    // after line discounts = 38000
    // cart fixed 3000 off -> 35000 total
    await assert.rejects(
      () =>
        fx.ordersService.posCheckout(fx.tenant, {
          locationId: "loc_1",
          managerPin: fx.managerPin,
          cartDiscount: { type: "FIXED", value: 3000 },
          tenders: [
            { channel: "CASH", amountCents: 10000 },
            { channel: "CARD", amountCents: 10000 },
          ],
          lines: [
            {
              itemId: "item_a",
              quantity: 2,
              manualDiscount: { type: "PERCENT", value: 10 },
            },
            { itemId: "item_b", quantity: 1 },
          ],
        }),
      /must equal POS total/,
    );

    const res: any = await fx.ordersService.posCheckout(fx.tenant, {
      locationId: "loc_1",
      managerPin: fx.managerPin,
      cartDiscount: { type: "FIXED", value: 3000, reason: "Loyalty" },
      tenders: [
        { channel: "CASH", amountCents: 15000, cashTenderedCents: 20000 },
        { channel: "CARD", amountCents: 10000, reference: "CARD-991" },
        { channel: "AIRTEL_MONEY", amountCents: 10000, reference: "AIR-772" },
      ],
      lines: [
        {
          itemId: "item_a",
          quantity: 2,
          manualDiscount: { type: "PERCENT", value: 10, reason: "Bundle" },
        },
        { itemId: "item_b", quantity: 1 },
      ],
    });

    assert.equal(res.order.totalCents, 35000);
    assert.equal(res.order.discountTotalCents, 5000);
    assert.equal(fx.payments.size, 3);
    assert.equal(res.receipt.changeGivenCents, 5000);
    assert.equal(res.receipt.snapshot.tenders.length, 3);
    assert.equal(res.receipt.snapshot.manualDiscounts.length, 2);
    assert.equal(res.receipt.snapshot.managerApprovedByUserId, "user_mgr");
    assert.equal(fx.stockBalances.get("item_a").onHandQty, 18);
    assert.equal(fx.stockBalances.get("item_b").onHandQty, 9);
  });

  it("supports partial refunds with per-line restock/damaged choices and requires manager PIN", async () => {
    const fx = createTestFixture();
    const sale: any = await fx.ordersService.posCheckout(fx.tenant, {
      locationId: "loc_1",
      tenders: [
        { channel: "CASH", amountCents: 20000 },
        { channel: "CARD", amountCents: 20000, reference: "VISA-123" },
      ],
      lines: [
        { itemId: "item_a", quantity: 2 },
        { itemId: "item_b", quantity: 1 },
      ],
    });

    const receiptId = sale.receipt.id;
    const lineA = sale.order.lines[0];
    const lineB = sale.order.lines[1];

    // Missing PIN rejected
    await assert.rejects(
      () =>
        fx.invoicesService.refundReceipt(fx.tenant, receiptId, {
          reason: "Missing PIN",
          lines: [{ orderLineId: lineA.id, quantity: 1, disposition: "RESTOCK" }],
        }),
      /Manager PIN is required/,
    );

    // Partial refund: 1 of item_a RESTOCK, 1 of item_b DAMAGED
    const partial = await fx.invoicesService.refundReceipt(fx.tenant, receiptId, {
      reason: "Box crushed on item B",
      managerPin: fx.managerPin,
      refundMethod: "CASH",
      lines: [
        { orderLineId: lineA.id, quantity: 1, disposition: "RESTOCK" },
        { orderLineId: lineB.id, quantity: 1, disposition: "DAMAGED" },
      ],
    });

    assert.equal(partial.isPartial, true);
    assert.equal(partial.refundStatus, "PARTIALLY_REFUNDED");
    assert.equal(partial.amountRefundedCents, 30000);
    assert.equal(fx.orders.get(sale.order.id).status, OrderStatus.COMPLETED);
    assert.equal(fx.stockBalances.get("item_a").onHandQty, 19); // restocked +1
    assert.equal(fx.stockBalances.get("item_b").onHandQty, 9); // damaged -> NOT restocked
    assert.ok(
      fx.stockMovements.some(
        (m) => m.itemId === "item_a" && m.type === StockMovementType.SALE_RETURN && m.quantityDelta === 1,
      ),
    );
    assert.ok(
      fx.stockMovements.some(
        (m) => m.itemId === "item_b" && m.type === StockMovementType.EXPIRY_WRITEOFF && m.quantityDelta === 0,
      ),
    );

    // Cannot over-refund already returned quantity
    await assert.rejects(
      () =>
        fx.invoicesService.refundReceipt(fx.tenant, receiptId, {
          reason: "Duplicate return",
          managerPin: fx.managerPin,
          lines: [{ orderLineId: lineB.id, quantity: 1, disposition: "RESTOCK" }],
        }),
      /Only 0 remaining refundable/,
    );

    // Final partial refund closes out receipt & voids all split payments
    const finalRefund = await fx.invoicesService.refundReceipt(fx.tenant, receiptId, {
      reason: "Final item returned",
      managerPin: fx.managerPin,
      lines: [{ orderLineId: lineA.id, quantity: 1, disposition: "RESTOCK" }],
    });

    assert.equal(finalRefund.isPartial, false);
    assert.equal(finalRefund.refundStatus, "REFUNDED");
    assert.equal(finalRefund.amountRefundedCents, 10000);
    assert.equal(fx.orders.get(sale.order.id).status, OrderStatus.CANCELLED);
    assert.equal(fx.stockBalances.get("item_a").onHandQty, 20);
    for (const pay of fx.payments.values()) {
      assert.equal(pay.status, CustomerPaymentStatus.VOIDED);
    }
    assert.equal(fx.receipts.get(receiptId).snapshot.refunds.length, 2);
  });
});
