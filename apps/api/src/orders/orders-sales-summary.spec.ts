import "reflect-metadata";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException } from "@nestjs/common";
import {
  CustomerPaymentStatus,
  LocationStatus,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
} from "@scace/db";
import { OrdersController } from "./orders.controller.js";
import { OrdersService } from "./orders.service.js";

function createSalesSummaryMocks() {
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 3_600_000);
  const threeDaysAgo = new Date(now.getTime() - 3 * 86_400_000);
  const fifteenDaysAgo = new Date(now.getTime() - 15 * 86_400_000);
  const fortyDaysAgo = new Date(now.getTime() - 40 * 86_400_000);

  const locations = [
    {
      id: "loc_main",
      organizationId: "org_1",
      code: "MAIN",
      name: "Nairobi CBD",
      type: "RETAIL_STORE",
      status: LocationStatus.ACTIVE,
      isDefault: true,
    },
    {
      id: "loc_west",
      organizationId: "org_1",
      code: "WEST",
      name: "Westlands",
      type: "RETAIL_STORE",
      status: LocationStatus.ACTIVE,
      isDefault: false,
    },
    {
      id: "loc_north",
      organizationId: "org_1",
      code: "NORTH",
      name: "Thika Road",
      type: "WAREHOUSE",
      status: LocationStatus.ACTIVE,
      isDefault: false,
    },
    {
      id: "loc_org2",
      organizationId: "org_2",
      code: "OTHER",
      name: "Org 2 Branch",
      type: "RETAIL_STORE",
      status: LocationStatus.ACTIVE,
      isDefault: true,
    },
  ];

  const orders = [
    {
      id: "ord_1",
      organizationId: "org_1",
      orderNumber: "POS-1001",
      locationId: "loc_main",
      channel: OrderChannel.POS,
      status: OrderStatus.COMPLETED,
      currency: "KES",
      totalCents: 250_000,
      paidAmountCents: 250_000,
      metadata: null,
      createdAt: oneHourAgo,
      location: { id: "loc_main", code: "MAIN", name: "Nairobi CBD", type: "RETAIL_STORE" },
      payments: [
        {
          id: "pay_1",
          method: PaymentMethod.MPESA,
          status: CustomerPaymentStatus.COMPLETED,
          amountAppliedCents: 250_000,
          reference: "UBK123MPESA",
          notes: null,
        },
      ],
      paymentTransactions: [],
    },
    {
      id: "ord_2",
      organizationId: "org_1",
      orderNumber: "POS-1002",
      locationId: "loc_main",
      channel: OrderChannel.POS,
      status: OrderStatus.COMPLETED,
      currency: "KES",
      totalCents: 150_000,
      paidAmountCents: 150_000,
      metadata: null,
      createdAt: oneHourAgo,
      location: { id: "loc_main", code: "MAIN", name: "Nairobi CBD", type: "RETAIL_STORE" },
      payments: [
        {
          id: "pay_2",
          method: PaymentMethod.CASH,
          status: CustomerPaymentStatus.COMPLETED,
          amountAppliedCents: 150_000,
          reference: null,
          notes: "Cash drawer",
        },
      ],
      paymentTransactions: [],
    },
    {
      id: "ord_3",
      organizationId: "org_1",
      orderNumber: "POS-1003",
      locationId: "loc_west",
      channel: OrderChannel.POS,
      status: OrderStatus.COMPLETED,
      currency: "KES",
      totalCents: 300_000,
      paidAmountCents: 300_000,
      metadata: { paymentMethod: "CARD" },
      createdAt: oneHourAgo,
      location: { id: "loc_west", code: "WEST", name: "Westlands", type: "RETAIL_STORE" },
      payments: [
        {
          id: "pay_3",
          method: PaymentMethod.CASH,
          status: CustomerPaymentStatus.COMPLETED,
          amountAppliedCents: 300_000,
          reference: "CARD-AUTH-9981",
          notes: "Visa terminal",
        },
      ],
      paymentTransactions: [],
    },
    {
      id: "ord_draft",
      organizationId: "org_1",
      orderNumber: "POS-HOLD-1",
      locationId: "loc_main",
      channel: OrderChannel.POS,
      status: OrderStatus.DRAFT,
      currency: "KES",
      totalCents: 999_000,
      paidAmountCents: 0,
      metadata: null,
      createdAt: oneHourAgo,
      location: { id: "loc_main", code: "MAIN", name: "Nairobi CBD", type: "RETAIL_STORE" },
      payments: [],
      paymentTransactions: [],
    },
    {
      id: "ord_cancelled",
      organizationId: "org_1",
      orderNumber: "POS-VOID-1",
      locationId: "loc_west",
      channel: OrderChannel.POS,
      status: OrderStatus.CANCELLED,
      currency: "KES",
      totalCents: 500_000,
      paidAmountCents: 0,
      metadata: null,
      createdAt: oneHourAgo,
      location: { id: "loc_west", code: "WEST", name: "Westlands", type: "RETAIL_STORE" },
      payments: [],
      paymentTransactions: [],
    },
    {
      id: "ord_3d",
      organizationId: "org_1",
      orderNumber: "POS-3D-1",
      locationId: "loc_west",
      channel: OrderChannel.POS,
      status: OrderStatus.COMPLETED,
      currency: "KES",
      totalCents: 400_000,
      paidAmountCents: 400_000,
      metadata: null,
      createdAt: threeDaysAgo,
      location: { id: "loc_west", code: "WEST", name: "Westlands", type: "RETAIL_STORE" },
      payments: [
        {
          id: "pay_3d",
          method: PaymentMethod.MPESA,
          status: CustomerPaymentStatus.COMPLETED,
          amountAppliedCents: 400_000,
          reference: "MPESA3D",
          notes: null,
        },
      ],
      paymentTransactions: [],
    },
    {
      id: "ord_15d",
      organizationId: "org_1",
      orderNumber: "B2B-15D-1",
      locationId: "loc_main",
      channel: OrderChannel.B2B,
      status: OrderStatus.CONFIRMED,
      currency: "KES",
      totalCents: 500_000,
      paidAmountCents: 500_000,
      metadata: { paymentMethod: "CARD" },
      createdAt: fifteenDaysAgo,
      location: { id: "loc_main", code: "MAIN", name: "Nairobi CBD", type: "RETAIL_STORE" },
      payments: [],
      paymentTransactions: [],
    },
    {
      id: "ord_40d_outside",
      organizationId: "org_1",
      orderNumber: "POS-40D-OLD",
      locationId: "loc_main",
      channel: OrderChannel.POS,
      status: OrderStatus.COMPLETED,
      currency: "KES",
      totalCents: 800_000,
      paidAmountCents: 800_000,
      metadata: null,
      createdAt: fortyDaysAgo,
      location: { id: "loc_main", code: "MAIN", name: "Nairobi CBD", type: "RETAIL_STORE" },
      payments: [],
      paymentTransactions: [],
    },
    {
      id: "ord_org2",
      organizationId: "org_2",
      orderNumber: "POS-ORG2-1",
      locationId: "loc_org2",
      channel: OrderChannel.POS,
      status: OrderStatus.COMPLETED,
      currency: "KES",
      totalCents: 777_000,
      paidAmountCents: 777_000,
      metadata: null,
      createdAt: oneHourAgo,
      location: { id: "loc_org2", code: "OTHER", name: "Org 2 Branch", type: "RETAIL_STORE" },
      payments: [],
      paymentTransactions: [],
    },
  ];

  const prisma = {
    organizationSettings: {
      findUnique: async ({ where }: any) =>
        where.organizationId === "org_1"
          ? { timezone: "UTC", defaultCurrency: "KES" }
          : { timezone: "UTC", defaultCurrency: "USD" },
    },
    location: {
      findMany: async ({ where }: any) =>
        locations.filter(
          (l) =>
            l.organizationId === where.organizationId &&
            (!where.id || l.id === where.id),
        ),
    },
    order: {
      findMany: async ({ where }: any) => {
        const orgId = where?.organizationId;
        const gte = where?.createdAt?.gte as Date | undefined;
        const lte = where?.createdAt?.lte as Date | undefined;
        return orders.filter((o) => {
          if (orgId && o.organizationId !== orgId) return false;
          if (where?.locationId && o.locationId !== where.locationId) return false;
          if (where?.channel && o.channel !== where.channel) return false;
          if (gte && o.createdAt.getTime() < gte.getTime()) return false;
          if (lte && o.createdAt.getTime() > lte.getTime()) return false;
          return true;
        });
      },
    },
  };

  // Mimic scoped behavior where organizationId is injected automatically by tenant isolation
  const scopedForOrg = (orgId: string) => ({
    ...prisma,
    order: {
      findMany: async (args: any) =>
        prisma.order.findMany({
          ...args,
          where: { ...(args?.where ?? {}), organizationId: orgId },
        }),
    },
  });

  let activeOrgId = "org_1";
  const prismaService = {
    raw: prisma,
    get scoped() {
      return scopedForOrg(activeOrgId);
    },
    setActiveOrg(orgId: string) {
      activeOrgId = orgId;
    },
  };

  const ordersService = new OrdersService(
    prismaService as never,
    {} as never,
    { captureDomainEvent: () => undefined } as never,
    {} as never,
  );
  const controller = new OrdersController(
    ordersService,
    {} as never,
    {} as never,
  );

  return { ordersService, controller, prismaService };
}

describe("Orders Sales Summary & Payment Channel Splits", () => {
  it("computes organization-wide and per-branch totals for today, 7d, and 30d with M-Pesa, Cash, and Card splits", async () => {
    const { controller, prismaService } = createSalesSummaryMocks();
    const tenant = {
      organizationId: "org_1",
      memberId: "mem_admin",
      role: "admin",
      userId: "user_admin",
    };

    prismaService.setActiveOrg("org_1");

    // 1. Today window
    const todaySummary = await controller.getSalesSummary(tenant, {
      period: "today",
    });
    assert.equal(todaySummary.period, "today");
    assert.equal(todaySummary.currency, "KES");
    assert.equal(todaySummary.totals.orderCount, 3);
    assert.equal(todaySummary.totals.cancelledOrderCount, 1);
    assert.equal(todaySummary.totals.branchCount, 3);
    assert.equal(todaySummary.totals.activeBranchCount, 2);
    assert.equal(todaySummary.totals.totalSalesCents, 700_000);
    assert.equal(todaySummary.totals.channelSplit.mpesaCents, 250_000);
    assert.equal(todaySummary.totals.channelSplit.cashCents, 150_000);
    assert.equal(todaySummary.totals.channelSplit.cardCents, 300_000);

    const mainToday = todaySummary.branches.find((b) => b.locationCode === "MAIN")!;
    assert.equal(mainToday.totalSalesCents, 400_000);
    assert.equal(mainToday.orderCount, 2);
    assert.equal(mainToday.channelSplit.mpesaCents, 250_000);
    assert.equal(mainToday.channelSplit.cashCents, 150_000);

    const westToday = todaySummary.branches.find((b) => b.locationCode === "WEST")!;
    assert.equal(westToday.totalSalesCents, 300_000);
    assert.equal(westToday.channelSplit.cardCents, 300_000);

    const northToday = todaySummary.branches.find((b) => b.locationCode === "NORTH")!;
    assert.equal(northToday.totalSalesCents, 0);
    assert.equal(northToday.orderCount, 0);

    // 2. 7d window includes ord_3d
    const weekSummary = await controller.getSalesSummary(tenant, {
      period: "7d",
    });
    assert.equal(weekSummary.totals.orderCount, 4);
    assert.equal(weekSummary.totals.totalSalesCents, 1_100_000);
    assert.equal(weekSummary.totals.channelSplit.mpesaCents, 650_000);

    // 3. 30d window includes ord_15d (Card B2B), excludes ord_40d_outside
    const monthSummary = await controller.getSalesSummary(tenant, {
      period: "30d",
    });
    assert.equal(monthSummary.totals.orderCount, 5);
    assert.equal(monthSummary.totals.totalSalesCents, 1_600_000);
    assert.equal(monthSummary.totals.channelSplit.cardCents, 800_000);

    // 4. Branch-scoped query
    const westOnly = await controller.getSalesSummary(tenant, {
      period: "7d",
      locationId: "loc_west",
    });
    assert.equal(westOnly.branches.length, 1);
    assert.equal(westOnly.totals.totalSalesCents, 700_000);
    assert.equal(westOnly.totals.channelSplit.mpesaCents, 400_000);
    assert.equal(westOnly.totals.channelSplit.cardCents, 300_000);

    // 5. Rejects invalid period
    await assert.rejects(
      () => controller.getSalesSummary(tenant, { period: "90d" }),
      BadRequestException,
    );
  });

  it("exposes resolved paymentMethod on listOrders items and maintains org isolation", async () => {
    const { controller, prismaService } = createSalesSummaryMocks();
    const tenantOrg1 = {
      organizationId: "org_1",
      memberId: "mem_admin",
      role: "admin",
      userId: "user_admin",
    };

    prismaService.setActiveOrg("org_1");
    const listRes = await controller.listOrders(tenantOrg1, { limit: 10 });
    const ord1 = listRes.items.find((o: any) => o.id === "ord_1");
    const ord2 = listRes.items.find((o: any) => o.id === "ord_2");
    const ord3 = listRes.items.find((o: any) => o.id === "ord_3");
    assert.equal(ord1?.paymentMethod, "MPESA");
    assert.equal(ord2?.paymentMethod, "CASH");
    assert.equal(ord3?.paymentMethod, "CARD");
    assert.equal(
      listRes.items.some((o: any) => o.organizationId === "org_2"),
      false,
    );

    const tenantOrg2 = {
      organizationId: "org_2",
      memberId: "mem_org2",
      role: "owner",
      userId: "user_org2",
    };
    prismaService.setActiveOrg("org_2");
    const org2Summary = await controller.getSalesSummary(tenantOrg2, {
      period: "today",
    });
    assert.equal(org2Summary.totals.totalSalesCents, 777_000);
    assert.equal(org2Summary.branches.length, 1);
    assert.equal(org2Summary.branches[0]?.locationCode, "OTHER");
  });
});
