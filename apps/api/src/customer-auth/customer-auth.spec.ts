import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import {
  CustomerAccountStatus,
  CustomerOtpChannel,
  CustomerPaymentStatus,
  CustomerPoStatus,
  CustomerStatus,
  CustomerType,
  DeliveryAttemptOutcome,
  DeliveryMode,
  DeliveryPodMethod,
  DeliveryStage,
  FulfillmentStatus,
  FulfillmentType,
  ItemStatus,
  ItemVariantKind,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  SalesInvoiceStatus,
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
import { CustomersController } from "../customers/customers.controller.js";
import { CustomersService } from "../customers/customers.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { EmailService } from "../email/email.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { EnterpriseExceptionFilter } from "../observability/enterprise-exception.filter.js";
import { SentryService } from "../observability/sentry.service.js";
import { RedisService } from "../redis/redis.service.js";
import { CustomerAuthController } from "./customer-auth.controller.js";
import { CustomerAuthGuard, CustomerContextInterceptor } from "./customer-auth.guard.js";
import { CustomerAuthService } from "./customer-auth.service.js";
import { CustomerPortalController } from "./customer-portal.controller.js";
import { CustomerPortalService } from "./customer-portal.service.js";

interface CapturedOtp {
  channel: "EMAIL" | "PHONE";
  to: string;
  otp: string;
  typeOrPurpose: string;
}

function createInMemoryCustomerAuthStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const organizations = new Map<string, any>([
    ["org_1", { id: "org_1", name: "Roastery Co", slug: "roastery-co", logo: null }],
    ["org_2", { id: "org_2", name: "Bakery Ltd", slug: "bakery-ltd", logo: null }],
  ]);

  const organizationSettings = new Map<string, any>([
    ["set_1", { id: "set_1", organizationId: "org_1", defaultCurrency: "USD" }],
    ["set_2", { id: "set_2", organizationId: "org_2", defaultCurrency: "EUR" }],
  ]);

  const users = new Map<string, any>([
    [
      "user_admin_1",
      {
        id: "user_admin_1",
        email: "admin@roastery.test",
        name: "Roastery Admin",
        emailVerified: true,
        role: "admin",
      },
    ],
  ]);

  const members = new Map<string, any>([
    [
      "mem_admin_1",
      {
        id: "mem_admin_1",
        organizationId: "org_1",
        userId: "user_admin_1",
        role: "owner",
        permissions: getResolvedPermissionsForRole("owner"),
      },
    ],
  ]);

  const sessions = new Map<string, any>();

  const customers = new Map<string, any>([
    [
      "cust_preexisting",
      {
        id: "cust_preexisting",
        organizationId: "org_1",
        code: "CUS-PRE-01",
        type: CustomerType.BUSINESS,
        status: CustomerStatus.ACTIVE,
        name: "Preexisting Cafe",
        companyName: "Preexisting Cafe LLC",
        email: "preexisting@cafe.test",
        phone: "+15550001001",
        taxId: "TAX-101",
        currency: "USD",
        paymentTermsDays: 30,
        billingAddressLine1: "100 Main St",
        billingAddressLine2: null,
        billingCity: "Portland",
        billingState: "OR",
        billingPostalCode: "97201",
        billingCountry: "US",
        shippingAddressLine1: "100 Main St",
        shippingAddressLine2: null,
        shippingCity: "Portland",
        shippingState: "OR",
        shippingPostalCode: "97201",
        shippingCountry: "US",
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "cust_other",
      {
        id: "cust_other",
        organizationId: "org_1",
        code: "CUS-OTHER-02",
        type: CustomerType.INDIVIDUAL,
        status: CustomerStatus.ACTIVE,
        name: "Other Customer",
        companyName: null,
        email: "other@example.test",
        phone: "+15550002002",
        taxId: null,
        currency: "USD",
        paymentTermsDays: 0,
        billingAddressLine1: null,
        billingAddressLine2: null,
        billingCity: null,
        billingState: null,
        billingPostalCode: null,
        billingCountry: null,
        shippingAddressLine1: null,
        shippingAddressLine2: null,
        shippingCity: null,
        shippingState: null,
        shippingPostalCode: null,
        shippingCountry: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    [
      "cust_admin_target",
      {
        id: "cust_admin_target",
        organizationId: "org_1",
        code: "CUS-ADM-03",
        type: CustomerType.BUSINESS,
        status: CustomerStatus.ACTIVE,
        name: "Managed Partner",
        companyName: "Managed Partner Inc",
        email: "partner@managed.test",
        phone: "+15550003003",
        taxId: null,
        currency: "USD",
        paymentTermsDays: 30,
        billingAddressLine1: null,
        billingAddressLine2: null,
        billingCity: null,
        billingState: null,
        billingPostalCode: null,
        billingCountry: null,
        shippingAddressLine1: null,
        shippingAddressLine2: null,
        shippingCity: null,
        shippingState: null,
        shippingPostalCode: null,
        shippingCountry: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
  ]);

  const customerAccounts = new Map<string, any>();
  const customerSessions = new Map<string, any>();
  const customerOtpChallenges = new Map<string, any>();

  const locations = new Map<string, any>([
    [
      "loc_1",
      {
        id: "loc_1",
        organizationId: "org_1",
        code: "WH-1",
        name: "Portland Warehouse",
      },
    ],
  ]);

  const items = new Map<string, any>([
    [
      "item_beans",
      {
        id: "item_beans",
        organizationId: "org_1",
        sku: "BEAN-ESP-1KG",
        name: "Espresso Whole Bean 1kg",
        description: "Dark roast espresso blend",
        unitOfMeasure: "bag",
        salePriceCents: 2400,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.STANDARD,
      },
    ],
    [
      "item_template",
      {
        id: "item_template",
        organizationId: "org_1",
        sku: "TPL-ROAST",
        name: "Template Item",
        description: "Template parent",
        unitOfMeasure: "unit",
        salePriceCents: 1000,
        status: ItemStatus.ACTIVE,
        variantKind: ItemVariantKind.TEMPLATE,
      },
    ],
  ]);

  const orders = new Map<string, any>([
    [
      "ord_pre_1",
      {
        id: "ord_pre_1",
        organizationId: "org_1",
        customerId: "cust_preexisting",
        locationId: "loc_1",
        orderNumber: "ORD-2026-001",
        channel: OrderChannel.B2B,
        status: OrderStatus.FULFILLED,
        customerPoNumber: "PO-EXT-90",
        customerPurchaseOrderId: null,
        currency: "USD",
        subtotalCents: 4800,
        discountTotalCents: 0,
        taxCents: 0,
        totalCents: 4800,
        paidAmountCents: 4800,
        notes: "Morning batch",
        confirmedAt: new Date("2026-02-01T10:00:00Z"),
        fulfilledAt: new Date("2026-02-02T10:00:00Z"),
        completedAt: null,
        cancelledAt: null,
        cancelReason: null,
        createdAt: new Date("2026-02-01T09:00:00Z"),
        updatedAt: new Date("2026-02-02T10:00:00Z"),
      },
    ],
    [
      "ord_other_1",
      {
        id: "ord_other_1",
        organizationId: "org_1",
        customerId: "cust_other",
        locationId: "loc_1",
        orderNumber: "ORD-2026-999",
        channel: OrderChannel.POS,
        status: OrderStatus.CONFIRMED,
        customerPoNumber: null,
        customerPurchaseOrderId: null,
        currency: "USD",
        subtotalCents: 1200,
        discountTotalCents: 0,
        taxCents: 0,
        totalCents: 1200,
        paidAmountCents: 0,
        notes: null,
        confirmedAt: new Date("2026-02-01T10:00:00Z"),
        fulfilledAt: null,
        completedAt: null,
        cancelledAt: null,
        cancelReason: null,
        createdAt: new Date("2026-02-01T09:00:00Z"),
        updatedAt: new Date("2026-02-01T10:00:00Z"),
      },
    ],
  ]);

  const orderLines = new Map<string, any>([
    [
      "ol_1",
      {
        id: "ol_1",
        organizationId: "org_1",
        orderId: "ord_pre_1",
        itemId: "item_beans",
        sku: "BEAN-ESP-1KG",
        name: "Espresso Whole Bean 1kg",
        description: "Dark roast espresso blend",
        unitOfMeasure: "bag",
        unitsPerPack: 1,
        quantity: 2,
        fulfilledQty: 2,
        unitPriceCents: 2400,
        discountCents: 0,
        lineTotalCents: 4800,
        createdAt: new Date("2026-02-01T09:00:00Z"),
      },
    ],
  ]);

  const salesInvoices = new Map<string, any>([
    [
      "inv_pre_1",
      {
        id: "inv_pre_1",
        organizationId: "org_1",
        customerId: "cust_preexisting",
        orderId: "ord_pre_1",
        customerPurchaseOrderId: null,
        customerPoNumber: "PO-EXT-90",
        invoiceNumber: "INV-2026-001",
        status: SalesInvoiceStatus.PAID,
        currency: "USD",
        paymentTermsDays: 30,
        subtotalCents: 4800,
        discountTotalCents: 0,
        taxCents: 0,
        totalCents: 4800,
        paidAmountCents: 4800,
        issuedAt: new Date("2026-02-01T12:00:00Z"),
        dueAt: new Date("2026-03-03T12:00:00Z"),
        paidAt: new Date("2026-02-05T12:00:00Z"),
        voidedAt: null,
        voidReason: null,
        notes: "Thank you for your business",
        customerSnapshot: null,
        organizationSnapshot: { name: "Roastery Co", companyLegalName: "Roastery Co LLC" },
        createdAt: new Date("2026-02-01T12:00:00Z"),
        updatedAt: new Date("2026-02-05T12:00:00Z"),
      },
    ],
    [
      "inv_other_1",
      {
        id: "inv_other_1",
        organizationId: "org_1",
        customerId: "cust_other",
        orderId: "ord_other_1",
        customerPurchaseOrderId: null,
        customerPoNumber: null,
        invoiceNumber: "INV-2026-999",
        status: SalesInvoiceStatus.ISSUED,
        currency: "USD",
        paymentTermsDays: 0,
        subtotalCents: 1200,
        discountTotalCents: 0,
        taxCents: 0,
        totalCents: 1200,
        paidAmountCents: 0,
        issuedAt: new Date("2026-02-01T12:00:00Z"),
        dueAt: new Date("2026-02-01T12:00:00Z"),
        paidAt: null,
        voidedAt: null,
        voidReason: null,
        notes: null,
        customerSnapshot: null,
        organizationSnapshot: null,
        createdAt: new Date("2026-02-01T12:00:00Z"),
        updatedAt: new Date("2026-02-01T12:00:00Z"),
      },
    ],
  ]);

  const salesInvoiceLines = new Map<string, any>([
    [
      "sil_1",
      {
        id: "sil_1",
        organizationId: "org_1",
        invoiceId: "inv_pre_1",
        sku: "BEAN-ESP-1KG",
        description: "Espresso Whole Bean 1kg",
        unitOfMeasure: "bag",
        quantity: 2,
        unitPriceCents: 2400,
        discountCents: 0,
        lineTotalCents: 4800,
        createdAt: new Date("2026-02-01T12:00:00Z"),
      },
    ],
  ]);

  const customerPayments = new Map<string, any>([
    [
      "cpay_1",
      {
        id: "cpay_1",
        organizationId: "org_1",
        customerId: "cust_preexisting",
        salesInvoiceId: "inv_pre_1",
        paymentNumber: "PAY-2026-001",
        method: PaymentMethod.MPESA,
        status: CustomerPaymentStatus.COMPLETED,
        currency: "USD",
        amountAppliedCents: 4800,
        receivedAt: new Date("2026-02-05T12:00:00Z"),
      },
    ],
  ]);

  const paymentReceipts = new Map<string, any>([
    [
      "rec_1",
      {
        id: "rec_1",
        organizationId: "org_1",
        paymentId: "cpay_1",
        receiptNumber: "RCPT-2026-001",
        issuedAt: new Date("2026-02-05T12:01:00Z"),
      },
    ],
  ]);

  const orderFulfillments = new Map<string, any>([
    [
      "ful_pre_1",
      {
        id: "ful_pre_1",
        organizationId: "org_1",
        customerId: "cust_preexisting",
        orderId: "ord_pre_1",
        locationId: "loc_1",
        fulfillmentNumber: "FUL-2026-001",
        type: FulfillmentType.DELIVERY,
        status: FulfillmentStatus.COMPLETED,
        deliveryMode: DeliveryMode.IN_HOUSE,
        deliveryStage: DeliveryStage.DELIVERED,
        trackingCode: "TRK-PRE-001",
        parcelCount: 1,
        totalWeightGrams: 2000,
        codExpectedCents: 0,
        codCollectedCents: 0,
        codStatus: null,
        requiredPodMethod: DeliveryPodMethod.SIGNATURE,
        podOtpVerifiedAt: null,
        attemptCount: 1,
        maxAttempts: 3,
        lastAttemptAt: new Date("2026-02-02T14:00:00Z"),
        nextRetryAt: null,
        returnedAt: null,
        returnReason: null,
        scheduledFulfillmentAt: new Date("2026-02-02T12:00:00Z"),
        pickupWindowStart: null,
        pickupWindowEnd: null,
        pickupInstructions: null,
        handoffConfirmedAt: null,
        deliveryAddressLine1: "100 Main St",
        deliveryAddressLine2: null,
        deliveryCity: "Portland",
        deliveryState: "OR",
        deliveryPostalCode: "97201",
        deliveryCountry: "US",
        deliveryInstructions: "Leave at loading dock",
        deliveryWindowStart: new Date("2026-02-02T13:00:00Z"),
        deliveryWindowEnd: new Date("2026-02-02T16:00:00Z"),
        courierName: "Fleet Van 2",
        outForDeliveryAt: new Date("2026-02-02T12:30:00Z"),
        readyAt: new Date("2026-02-02T11:00:00Z"),
        deliveredAt: new Date("2026-02-02T14:00:00Z"),
        completedAt: new Date("2026-02-02T14:05:00Z"),
        cancelledAt: null,
        cancelReason: null,
        createdAt: new Date("2026-02-02T10:00:00Z"),
        updatedAt: new Date("2026-02-02T14:05:00Z"),
      },
    ],
    [
      "ful_other_1",
      {
        id: "ful_other_1",
        organizationId: "org_1",
        customerId: "cust_other",
        orderId: "ord_other_1",
        locationId: "loc_1",
        fulfillmentNumber: "FUL-2026-999",
        type: FulfillmentType.PICKUP,
        status: FulfillmentStatus.PENDING,
        deliveryMode: DeliveryMode.IN_HOUSE,
        deliveryStage: DeliveryStage.NONE,
        trackingCode: "TRK-OTHER-999",
        parcelCount: 1,
        totalWeightGrams: 500,
        codExpectedCents: 0,
        codCollectedCents: 0,
        codStatus: null,
        requiredPodMethod: null,
        podOtpVerifiedAt: null,
        attemptCount: 0,
        maxAttempts: 3,
        lastAttemptAt: null,
        nextRetryAt: null,
        returnedAt: null,
        returnReason: null,
        scheduledFulfillmentAt: null,
        pickupWindowStart: null,
        pickupWindowEnd: null,
        pickupInstructions: null,
        handoffConfirmedAt: null,
        deliveryAddressLine1: null,
        deliveryAddressLine2: null,
        deliveryCity: null,
        deliveryState: null,
        deliveryPostalCode: null,
        deliveryCountry: null,
        deliveryInstructions: null,
        deliveryWindowStart: null,
        deliveryWindowEnd: null,
        courierName: null,
        outForDeliveryAt: null,
        readyAt: null,
        deliveredAt: null,
        completedAt: null,
        cancelledAt: null,
        cancelReason: null,
        createdAt: new Date("2026-02-02T10:00:00Z"),
        updatedAt: new Date("2026-02-02T10:00:00Z"),
      },
    ],
  ]);

  const deliveryAttempts = new Map<string, any>([
    [
      "att_1",
      {
        id: "att_1",
        organizationId: "org_1",
        fulfillmentId: "ful_pre_1",
        attemptNumber: 1,
        outcome: DeliveryAttemptOutcome.SUCCEEDED,
        failureReason: null,
        attemptedAt: new Date("2026-02-02T14:00:00Z"),
        nextRetryAt: null,
      },
    ],
  ]);

  const deliveryProofs = new Map<string, any>([
    [
      "pod_1",
      {
        id: "pod_1",
        organizationId: "org_1",
        fulfillmentId: "ful_pre_1",
        method: DeliveryPodMethod.SIGNATURE,
        recipientName: "Alex Manager",
        recipientRelation: "Receiving Clerk",
        otpVerified: false,
        capturedAt: new Date("2026-02-02T14:00:00Z"),
      },
    ],
  ]);

  const thirdPartyShipments = new Map<string, any>();
  const deliveryRunStops = new Map<string, any>();

  const customerPurchaseOrders = new Map<string, any>([
    [
      "cpo_confirmed",
      {
        id: "cpo_confirmed",
        organizationId: "org_1",
        customerId: "cust_preexisting",
        internalRef: "CPO-EXISTING-1",
        poNumber: "PO-LOCKED-1",
        status: CustomerPoStatus.CONFIRMED,
        currency: "USD",
        paymentTermsDays: 30,
        subtotalCents: 2400,
        discountTotalCents: 0,
        taxCents: 0,
        totalCents: 2400,
        invoicedAmountCents: 0,
        issueDate: new Date("2026-02-10T00:00:00Z"),
        effectiveDate: null,
        expiryDate: null,
        notes: null,
        confirmedAt: new Date("2026-02-10T01:00:00Z"),
        cancelledAt: null,
        cancelReason: null,
        createdAt: new Date("2026-02-10T00:00:00Z"),
        updatedAt: new Date("2026-02-10T01:00:00Z"),
      },
    ],
    [
      "cpo_other",
      {
        id: "cpo_other",
        organizationId: "org_1",
        customerId: "cust_other",
        internalRef: "CPO-OTHER-9",
        poNumber: "PO-OTHER-9",
        status: CustomerPoStatus.RECEIVED,
        currency: "USD",
        paymentTermsDays: 0,
        subtotalCents: 2400,
        discountTotalCents: 0,
        taxCents: 0,
        totalCents: 2400,
        invoicedAmountCents: 0,
        issueDate: new Date("2026-02-10T00:00:00Z"),
        effectiveDate: null,
        expiryDate: null,
        notes: null,
        confirmedAt: null,
        cancelledAt: null,
        cancelReason: null,
        createdAt: new Date("2026-02-10T00:00:00Z"),
        updatedAt: new Date("2026-02-10T00:00:00Z"),
      },
    ],
  ]);

  const customerPurchaseOrderLines = new Map<string, any>();
  const auditLogs: any[] = [];

  const tableMaps: Record<string, Map<string, any>> = {
    organization: organizations,
    organizationSettings,
    user: users,
    member: members,
    session: sessions,
    customer: customers,
    customerAccount: customerAccounts,
    customerSession: customerSessions,
    customerOtpChallenge: customerOtpChallenges,
    location: locations,
    item: items,
    order: orders,
    orderLine: orderLines,
    salesInvoice: salesInvoices,
    salesInvoiceLine: salesInvoiceLines,
    customerPayment: customerPayments,
    paymentReceipt: paymentReceipts,
    orderFulfillment: orderFulfillments,
    deliveryAttempt: deliveryAttempts,
    deliveryProof: deliveryProofs,
    thirdPartyShipment: thirdPartyShipments,
    deliveryRunStop: deliveryRunStops,
    customerPurchaseOrder: customerPurchaseOrders,
    customerPurchaseOrderLine: customerPurchaseOrderLines,
  };

  function matchCondition(val: any, cond: any): boolean {
    if (cond === undefined) return true;
    if (cond === null || typeof cond !== "object" || cond instanceof Date) {
      if (val instanceof Date && cond instanceof Date) {
        return val.getTime() === cond.getTime();
      }
      return val === cond;
    }
    if ("equals" in cond) return matchCondition(val, cond.equals);
    if ("not" in cond) {
      if (cond.not === null) return val !== null && val !== undefined;
      return val !== cond.not;
    }
    if ("in" in cond && Array.isArray(cond.in)) {
      return cond.in.includes(val);
    }
    if ("gt" in cond) {
      const target = cond.gt instanceof Date ? cond.gt.getTime() : cond.gt;
      const actual = val instanceof Date ? val.getTime() : val;
      return typeof actual === "number" && actual > target;
    }
    if ("lt" in cond) {
      const target = cond.lt instanceof Date ? cond.lt.getTime() : cond.lt;
      const actual = val instanceof Date ? val.getTime() : val;
      return typeof actual === "number" && actual < target;
    }
    if ("contains" in cond) {
      if (typeof val !== "string") return false;
      const hay = cond.mode === "insensitive" ? val.toLowerCase() : val;
      const needle =
        cond.mode === "insensitive"
          ? String(cond.contains).toLowerCase()
          : String(cond.contains);
      return hay.includes(needle);
    }
    if ("none" in cond || "some" in cond) {
      return true;
    }
    return true;
  }

  function matchWhere(table: string, row: any, where: any): boolean {
    if (!where) return true;
    for (const [k, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (k === "OR" && Array.isArray(cond)) {
        if (!cond.some((sub) => matchWhere(table, row, sub))) return false;
        continue;
      }
      if (k === "AND" && Array.isArray(cond)) {
        if (!cond.every((sub) => matchWhere(table, row, sub))) return false;
        continue;
      }
      if (
        table === "customer" &&
        k === "portalAccounts" &&
        cond &&
        typeof cond === "object" &&
        "none" in cond
      ) {
        const linked = Array.from(customerAccounts.values()).some(
          (acc) => acc.customerId === row.id,
        );
        if (linked) return false;
        continue;
      }
      if (
        k.includes("_") &&
        !(k in row) &&
        cond &&
        typeof cond === "object" &&
        !Array.isArray(cond) &&
        !(cond instanceof Date)
      ) {
        if (!matchWhere(table, row, cond)) return false;
        continue;
      }
      if (!matchCondition(row[k], cond)) return false;
    }
    return true;
  }

  function applyScalarData(existing: any, data: Record<string, any>): any {
    const next = { ...existing };
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue;
      if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
        if ("increment" in v) {
          next[k] = (Number(next[k] ?? 0) || 0) + Number(v.increment);
          continue;
        }
        if ("create" in v) {
          continue;
        }
      }
      next[k] = v;
    }
    next.updatedAt = new Date();
    return next;
  }

  function projectRow(table: string, row: any, args: { select?: any; include?: any } = {}): any {
    if (!row) return null;
    const enriched = { ...row };

    const needRel = (rel: string) =>
      Boolean(args.include?.[rel] || args.select?.[rel]);

    if (table === "organization") {
      if (needRel("organizationSettings")) {
        enriched.organizationSettings =
          Array.from(organizationSettings.values()).find(
            (s) => s.organizationId === row.id,
          ) ?? null;
      }
    }

    if (table === "customerAccount") {
      if (needRel("customer")) {
        enriched.customer = projectRow(
          "customer",
          customers.get(row.customerId) ?? null,
          typeof args.include?.customer === "object"
            ? args.include.customer
            : typeof args.select?.customer === "object"
              ? args.select.customer
              : {},
        );
      }
      if (args.select?._count || args.include?._count) {
        const now = new Date();
        enriched._count = {
          sessions: Array.from(customerSessions.values()).filter(
            (s) =>
              s.customerAccountId === row.id &&
              !s.revokedAt &&
              s.expiresAt > now,
          ).length,
        };
      }
    }

    if (table === "customerSession") {
      if (needRel("organization")) {
        enriched.organization = organizations.get(row.organizationId) ?? null;
      }
      if (needRel("customerAccount")) {
        const acc = customerAccounts.get(row.customerAccountId) ?? null;
        enriched.customerAccount = acc
          ? projectRow(
              "customerAccount",
              acc,
              typeof args.include?.customerAccount === "object"
                ? args.include.customerAccount
                : {},
            )
          : null;
      }
    }

    if (table === "order") {
      if (needRel("location")) {
        enriched.location = locations.get(row.locationId) ?? null;
      }
      if (needRel("lines")) {
        enriched.lines = Array.from(orderLines.values()).filter(
          (l) => l.orderId === row.id,
        );
      }
      if (needRel("invoices")) {
        enriched.invoices = Array.from(salesInvoices.values()).filter(
          (inv) => inv.orderId === row.id,
        );
      }
      if (needRel("fulfillment")) {
        enriched.fulfillment =
          Array.from(orderFulfillments.values()).find((f) => f.orderId === row.id) ??
          null;
      }
      if (args.select?._count || args.include?._count) {
        enriched._count = {
          lines: Array.from(orderLines.values()).filter((l) => l.orderId === row.id)
            .length,
          invoices: Array.from(salesInvoices.values()).filter(
            (inv) => inv.orderId === row.id,
          ).length,
        };
      }
    }

    if (table === "salesInvoice") {
      if (needRel("order")) {
        enriched.order = orders.get(row.orderId) ?? null;
      }
      if (needRel("customer")) {
        enriched.customer = customers.get(row.customerId) ?? null;
      }
      if (needRel("lines")) {
        enriched.lines = Array.from(salesInvoiceLines.values()).filter(
          (l) => l.invoiceId === row.id,
        );
      }
      if (needRel("payments")) {
        enriched.payments = Array.from(customerPayments.values())
          .filter((p) => p.salesInvoiceId === row.id)
          .map((p) => ({
            ...p,
            receipt:
              Array.from(paymentReceipts.values()).find(
                (r) => r.paymentId === p.id,
              ) ?? null,
          }));
      }
    }

    if (table === "orderFulfillment") {
      if (needRel("order")) {
        enriched.order = orders.get(row.orderId) ?? null;
      }
      if (needRel("location")) {
        enriched.location = locations.get(row.locationId) ?? null;
      }
      if (needRel("deliveryAttempts")) {
        enriched.deliveryAttempts = Array.from(deliveryAttempts.values()).filter(
          (a) => a.fulfillmentId === row.id,
        );
      }
      if (needRel("deliveryProofs")) {
        enriched.deliveryProofs = Array.from(deliveryProofs.values()).filter(
          (p) => p.fulfillmentId === row.id,
        );
      }
      if (needRel("thirdPartyShipments")) {
        enriched.thirdPartyShipments = Array.from(
          thirdPartyShipments.values(),
        ).filter((s) => s.fulfillmentId === row.id);
      }
      if (needRel("runStops")) {
        enriched.runStops = Array.from(deliveryRunStops.values()).filter(
          (rs) => rs.fulfillmentId === row.id,
        );
      }
    }

    if (table === "customerPurchaseOrder") {
      if (needRel("lines")) {
        enriched.lines = Array.from(customerPurchaseOrderLines.values()).filter(
          (l) => l.customerPurchaseOrderId === row.id,
        );
      }
      if (needRel("orders")) {
        const orderWhere =
          typeof args.include?.orders === "object"
            ? args.include.orders?.where
            : undefined;
        enriched.orders = Array.from(orders.values()).filter(
          (o) =>
            o.customerPurchaseOrderId === row.id &&
            matchWhere("order", o, orderWhere),
        );
      }
      if (needRel("invoices")) {
        enriched.invoices = Array.from(salesInvoices.values()).filter(
          (inv) => inv.customerPurchaseOrderId === row.id,
        );
      }
      if (args.select?._count || args.include?._count) {
        enriched._count = {
          lines: Array.from(customerPurchaseOrderLines.values()).filter(
            (l) => l.customerPurchaseOrderId === row.id,
          ).length,
          orders: Array.from(orders.values()).filter(
            (o) => o.customerPurchaseOrderId === row.id,
          ).length,
          invoices: Array.from(salesInvoices.values()).filter(
            (inv) => inv.customerPurchaseOrderId === row.id,
          ).length,
        };
      }
    }

    if (args.select) {
      const selected: Record<string, any> = {};
      for (const [key, flag] of Object.entries(args.select)) {
        if (flag) {
          selected[key] = enriched[key] ?? null;
        }
      }
      return selected;
    }

    return enriched;
  }

  function sortRows(rows: any[], orderBy: any): any[] {
    if (!orderBy) return rows;
    const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
    return rows.slice().sort((a, b) => {
      for (const spec of specs) {
        for (const [k, dir] of Object.entries(spec)) {
          const av = a[k] instanceof Date ? a[k].getTime() : a[k] ?? "";
          const bv = b[k] instanceof Date ? b[k].getTime() : b[k] ?? "";
          if (av < bv) return dir === "desc" ? 1 : -1;
          if (av > bv) return dir === "desc" ? -1 : 1;
        }
      }
      return 0;
    });
  }

  const makeMapDelegate = (table: string, map: Map<string, any>) => ({
    findFirst: async (args: any = {}) => {
      let rows = Array.from(map.values()).filter((r) =>
        matchWhere(table, r, args.where),
      );
      rows = sortRows(rows, args.orderBy);
      return rows[0] ? projectRow(table, rows[0], args) : null;
    },
    findUnique: async (args: any = {}) => {
      const entries = Object.entries(args.where ?? {});
      if (entries.length === 1 && entries[0]?.[0] === "id") {
        const hit = map.get(String(entries[0]![1]));
        return hit ? projectRow(table, hit, args) : null;
      }
      const rows = Array.from(map.values()).filter((r) =>
        matchWhere(table, r, args.where),
      );
      return rows[0] ? projectRow(table, rows[0], args) : null;
    },
    findMany: async (args: any = {}) => {
      let rows = Array.from(map.values()).filter((r) =>
        matchWhere(table, r, args.where),
      );
      rows = sortRows(rows, args.orderBy);
      if (args.cursor?.id) {
        const idx = rows.findIndex((r) => r.id === args.cursor.id);
        if (idx >= 0) {
          rows = rows.slice(idx + (args.skip ?? 0));
        }
      }
      if (typeof args.take === "number") {
        rows = rows.slice(0, args.take);
      }
      return rows.map((r) => projectRow(table, r, args));
    },
    create: async (args: any) => {
      const data = args.data ?? {};
      const id = data.id ?? nextId(table);
      const now = new Date();
      const defaults: Record<string, any> =
        table === "customerAccount"
          ? {
              emailVerified: false,
              phoneVerified: false,
              failedLoginAttempts: 0,
              lockedUntil: null,
              tokenVersion: 1,
              lastLoginAt: null,
              lastLoginIp: null,
              invitedByUserId: null,
              suspendedAt: null,
              suspendedByUserId: null,
              suspendedReason: null,
            }
          : table === "customerSession"
            ? {
                revokedAt: null,
                revokedReason: null,
                userAgent: null,
                ipAddress: null,
              }
            : table === "customerOtpChallenge"
              ? {
                  attempts: 0,
                  maxAttempts: 5,
                  consumedAt: null,
                }
              : table === "customerPurchaseOrder"
                ? {
                    invoicedAmountCents: 0,
                    effectiveDate: null,
                    confirmedAt: null,
                    cancelledAt: null,
                    cancelReason: null,
                  }
                : {};

      const record: Record<string, any> = {
        createdAt: now,
        updatedAt: now,
        ...defaults,
        ...data,
        id,
      };

      if (table === "customerPurchaseOrder" && data.lines?.create) {
        delete record.lines;
        const linesToCreate = Array.isArray(data.lines.create)
          ? data.lines.create
          : [data.lines.create];
        for (const line of linesToCreate) {
          const lineId = nextId("cpol");
          customerPurchaseOrderLines.set(lineId, {
            id: lineId,
            customerPurchaseOrderId: id,
            invoicedQuantity: 0,
            notes: null,
            createdAt: new Date(),
            ...line,
          });
        }
      }

      map.set(id, record);
      return projectRow(table, record, args);
    },
    update: async (args: any) => {
      for (const [id, row] of map.entries()) {
        if (matchWhere(table, row, args.where)) {
          const updated = applyScalarData(row, args.data ?? {});
          map.set(id, updated);
          return projectRow(table, updated, args);
        }
      }
      throw new Error(`Not found in ${table}`);
    },
    updateMany: async (args: any) => {
      let count = 0;
      for (const [id, row] of map.entries()) {
        if (matchWhere(table, row, args.where)) {
          const updated = applyScalarData(row, args.data ?? {});
          map.set(id, updated);
          count++;
        }
      }
      return { count };
    },
  });

  const rawClient: any = {
    organization: makeMapDelegate("organization", organizations),
    organizationSettings: makeMapDelegate("organizationSettings", organizationSettings),
    user: makeMapDelegate("user", users),
    member: makeMapDelegate("member", members),
    session: makeMapDelegate("session", sessions),
    customer: makeMapDelegate("customer", customers),
    customerAccount: makeMapDelegate("customerAccount", customerAccounts),
    customerSession: makeMapDelegate("customerSession", customerSessions),
    customerOtpChallenge: makeMapDelegate(
      "customerOtpChallenge",
      customerOtpChallenges,
    ),
    location: makeMapDelegate("location", locations),
    item: makeMapDelegate("item", items),
    order: makeMapDelegate("order", orders),
    orderLine: makeMapDelegate("orderLine", orderLines),
    salesInvoice: makeMapDelegate("salesInvoice", salesInvoices),
    salesInvoiceLine: makeMapDelegate("salesInvoiceLine", salesInvoiceLines),
    customerPayment: makeMapDelegate("customerPayment", customerPayments),
    paymentReceipt: makeMapDelegate("paymentReceipt", paymentReceipts),
    orderFulfillment: makeMapDelegate("orderFulfillment", orderFulfillments),
    deliveryAttempt: makeMapDelegate("deliveryAttempt", deliveryAttempts),
    deliveryProof: makeMapDelegate("deliveryProof", deliveryProofs),
    thirdPartyShipment: makeMapDelegate("thirdPartyShipment", thirdPartyShipments),
    deliveryRunStop: makeMapDelegate("deliveryRunStop", deliveryRunStops),
    customerPurchaseOrder: makeMapDelegate(
      "customerPurchaseOrder",
      customerPurchaseOrders,
    ),
    customerPurchaseOrderLine: makeMapDelegate(
      "customerPurchaseOrderLine",
      customerPurchaseOrderLines,
    ),
    auditLog: {
      findMany: async ({ where, take }: any = {}) => {
        let rows = auditLogs
          .filter((r) => matchWhere("auditLog", r, where))
          .slice()
          .reverse();
        if (typeof take === "number") rows = rows.slice(0, take);
        return rows;
      },
      create: async ({ data }: any) => {
        const rec = { id: nextId("audit"), createdAt: new Date(), ...data };
        auditLogs.push(rec);
        return rec;
      },
    },
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(rawClient),
    $extends: () => rawClient,
  };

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
    rawClient,
    scopedClient,
    maps: tableMaps,
    auditLogs,
  };
}

const activeStore = createInMemoryCustomerAuthStore();
const activeRedisMap = new Map<string, string>();
const capturedOtps: CapturedOtp[] = [];

function getLatestOtp(channel: "EMAIL" | "PHONE", to: string): string {
  const match = [...capturedOtps]
    .reverse()
    .find((entry) => entry.channel === channel && entry.to === to);
  assert.ok(match, `Expected captured ${channel} OTP for ${to}`);
  return match.otp;
}

function expireOtpCooldown(identifier: string) {
  const past = new Date(Date.now() - 60_000);
  const challenges = activeStore.maps.customerOtpChallenge;
  if (!challenges) return;
  for (const ch of challenges.values()) {
    if (ch.identifier === identifier && !ch.consumedAt) {
      ch.createdAt = past;
    }
  }
}

function extractCookieValue(
  setCookieHeader: string | string[] | undefined,
  cookieName: string,
): { rawHeader: string; value: string } {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const rawHeader = list.find((item) => item.startsWith(`${cookieName}=`));
  assert.ok(rawHeader, `Expected Set-Cookie for ${cookieName}`);
  const firstSegment = rawHeader.split(";")[0] ?? "";
  const eq = firstSegment.indexOf("=");
  const value = eq >= 0 ? decodeURIComponent(firstSegment.slice(eq + 1)) : "";
  return { rawHeader, value };
}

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
    CustomerAuthController,
    CustomerPortalController,
    CustomersController,
  ],
  providers: [
    CustomerAuthService,
    CustomerPortalService,
    CustomerAuthGuard,
    CustomerContextInterceptor,
    CustomersService,
    {
      provide: PatService,
      useValue: {
        verifyToken: async (token: string) => {
          if (token === "scace_pat_admin_org1") {
            return {
              patId: "pat_1",
              userId: "user_admin_1",
              organizationId: "org_1",
              scopes: ["customer:read", "customer:update"],
              user: {
                id: "user_admin_1",
                email: "admin@roastery.test",
                name: "Roastery Admin",
                emailVerified: true,
              },
            };
          }
          return null;
        },
      },
    },
    {
      provide: OAuthProviderService,
      useValue: { verifyAccessToken: async () => null },
    },
    {
      provide: OAuthClientsService,
      useValue: {},
    },
    {
      provide: EmailService,
      useValue: {
        sendEmailOtp: async (params: {
          to: string;
          otp: string;
          type: string;
        }) => {
          capturedOtps.push({
            channel: "EMAIL",
            to: params.to,
            otp: params.otp,
            typeOrPurpose: params.type,
          });
        },
      },
    },
    {
      provide: CrmConnectionService,
      useValue: {
        resolveActiveConnection: async () => ({
          organizationId: "org_1",
          baseUrl: "https://crm.example.test",
          apiKey: "test-crm-key",
        }),
      },
    },
    {
      provide: CustomerMatesClient,
      useValue: {
        sendCommunication: async (
          _ctx: unknown,
          payload: { channel: string; to: string; message: string; metadata?: Record<string, unknown> },
        ) => {
          const codeMatch = payload.message.match(/code is (\d{6})/i);
          if (codeMatch?.[1]) {
            capturedOtps.push({
              channel: "PHONE",
              to: payload.to,
              otp: codeMatch[1],
              typeOrPurpose: String(payload.metadata?.purpose ?? "SMS"),
            });
          }
          return { id: "sms_1" };
        },
      },
    },
    {
      provide: PrismaService,
      useValue: {
        raw: activeStore.rawClient,
        scoped: activeStore.scopedClient,
        ping: async () => true,
      },
    },
    {
      provide: RedisService,
      useValue: {
        getJson: async <T>(key: string): Promise<T | null> => {
          const val = activeRedisMap.get(key);
          return val ? (JSON.parse(val) as T) : null;
        },
        consumeJson: async <T>(key: string): Promise<T | null> => {
          const val = activeRedisMap.get(key);
          if (!val) return null;
          activeRedisMap.delete(key);
          return JSON.parse(val) as T;
        },
        setJson: async (key: string, value: unknown) => {
          activeRedisMap.set(key, JSON.stringify(value));
        },
        del: async (key: string) => {
          activeRedisMap.delete(key);
        },
      },
    },
    {
      provide: SentryService,
      useValue: { captureException: () => null },
    },
    {
      provide: AnalyticsService,
      useValue: { captureDomainEvent: () => undefined },
    },
    { provide: APP_GUARD, useClass: UnifiedAuthGuard },
    { provide: APP_FILTER, useClass: EnterpriseExceptionFilter },
  ],
})
class CustomerAuthTestModule {}

describe("Customer Authentication & Customer Portal API", () => {
  let app: NestFastifyApplication;
  let primaryAccessToken = "";
  let primaryRefreshToken = "";
  let primaryCookieToken = "";
  let primaryAccountId = "";
  let createdPoId = "";

  before(async () => {
    process.env.NODE_ENV = "test";
    process.env.BETTER_AUTH_SECRET =
      process.env.BETTER_AUTH_SECRET ?? "test-secret-key-minimum-32-characters-long";
    process.env.CUSTOMER_AUTH_JWT_SECRET =
      "customer-jwt-secret-minimum-32-characters-long";
    process.env.CORS_ALLOWED_ORIGINS =
      "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3001";

    app = await NestFactory.create<NestFastifyApplication>(
      CustomerAuthTestModule,
      new FastifyAdapter(),
      { logger: false },
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  after(async () => {
    await app.close();
  });

  it("registers a customer by email + password, links existing unportalized Customer, and verifies registration via OTP with HttpOnly/Partitioned cookie", async () => {
    const regRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/register",
      payload: {
        organizationSlug: "roastery-co",
        email: "PreExisting@Cafe.Test",
        password: "StrongPassword123!",
        name: "Preexisting Cafe",
      },
    });
    assert.equal(regRes.statusCode, 201);
    const regBody = regRes.json();
    assert.equal(regBody.organizationId, "org_1");
    assert.equal(regBody.customerId, "cust_preexisting");
    assert.equal(regBody.status, CustomerAccountStatus.PENDING_VERIFICATION);
    assert.equal(regBody.verificationRequired, true);
    primaryAccountId = regBody.accountId;

    // Password login before verification is blocked (403)
    const unverifiedLoginRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/login",
      payload: {
        organizationSlug: "roastery-co",
        identifier: "preexisting@cafe.test",
        password: "StrongPassword123!",
      },
    });
    assert.equal(unverifiedLoginRes.statusCode, 403);

    const otp = getLatestOtp("EMAIL", "preexisting@cafe.test");
    const verifyRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/verify",
      payload: {
        organizationId: "org_1",
        channel: CustomerOtpChannel.EMAIL,
        identifier: "preexisting@cafe.test",
        code: otp,
      },
    });
    assert.equal(verifyRes.statusCode, 200);
    const verifyBody = verifyRes.json();
    assert.equal(verifyBody.tokenType, "Bearer");
    assert.equal(verifyBody.account.status, CustomerAccountStatus.ACTIVE);
    assert.equal(verifyBody.account.emailVerified, true);
    assert.equal(verifyBody.customer.id, "cust_preexisting");

    const cookie = extractCookieValue(verifyRes.headers["set-cookie"], "scace_cust_rt");
    assert.ok(cookie.rawHeader.includes("Path=/api/v1/customer-auth"));
    assert.ok(cookie.rawHeader.includes("HttpOnly"));
    assert.ok(cookie.rawHeader.includes("Secure"));
    assert.ok(cookie.rawHeader.includes("SameSite=None"));
    assert.ok(cookie.rawHeader.includes("Partitioned"));

    primaryAccessToken = verifyBody.accessToken;
    primaryRefreshToken = verifyBody.refreshToken;
    primaryCookieToken = cookie.value;
    assert.equal(primaryRefreshToken, primaryCookieToken);
  });

  it("registers a phone-only customer in a separate organization with isolated uniqueness and verifies via SMS OTP", async () => {
    const regRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/register",
      headers: { "x-organization-slug": "bakery-ltd" },
      payload: {
        phone: "+1 (555) 888-7766",
        name: "Phone Walk-In",
        type: CustomerType.INDIVIDUAL,
      },
    });
    assert.equal(regRes.statusCode, 201);
    const regBody = regRes.json();
    assert.equal(regBody.organizationId, "org_2");
    assert.equal(regBody.channel, CustomerOtpChannel.PHONE);

    // Immediate resend triggers 429 cooldown
    const cooldownRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/otp/request",
      payload: {
        organizationId: "org_2",
        channel: CustomerOtpChannel.PHONE,
        identifier: "+15558887766",
        purpose: "REGISTER_VERIFY",
      },
    });
    assert.equal(cooldownRes.statusCode, 429);

    const smsOtp = getLatestOtp("PHONE", "+15558887766");
    // Wrong OTP attempt increments counter and returns 401
    const badVerify = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/verify",
      payload: {
        organizationId: "org_2",
        channel: CustomerOtpChannel.PHONE,
        identifier: "+15558887766",
        code: "000000",
      },
    });
    assert.equal(badVerify.statusCode, 401);

    const goodVerify = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/verify",
      payload: {
        organizationId: "org_2",
        channel: CustomerOtpChannel.PHONE,
        identifier: "+15558887766",
        code: smsOtp,
      },
    });
    assert.equal(goodVerify.statusCode, 200);
    const body = goodVerify.json();
    assert.equal(body.account.phoneVerified, true);
    assert.equal(body.organization.id, "org_2");
  });

  it("enforces OTP cooldown, OTP sign-in, and non-enumerating unknown-account response", async () => {
    // Unknown account still returns uniform 200 sent: true
    const unknownRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/otp/request",
      payload: {
        organizationId: "org_1",
        channel: CustomerOtpChannel.EMAIL,
        identifier: "nobody@cafe.test",
        purpose: "SIGN_IN",
      },
    });
    assert.equal(unknownRes.statusCode, 200);
    assert.equal(unknownRes.json().sent, true);

    const reqRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/otp/request",
      payload: {
        organizationId: "org_1",
        channel: CustomerOtpChannel.EMAIL,
        identifier: "preexisting@cafe.test",
        purpose: "SIGN_IN",
      },
    });
    assert.equal(reqRes.statusCode, 200);

    const signInOtp = getLatestOtp("EMAIL", "preexisting@cafe.test");
    const signInRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/otp/verify",
      payload: {
        organizationId: "org_1",
        channel: CustomerOtpChannel.EMAIL,
        identifier: "preexisting@cafe.test",
        code: signInOtp,
      },
    });
    assert.equal(signInRes.statusCode, 200);
    assert.ok(signInRes.json().accessToken);
    // Keep this active session token for portal tests since test 4 revokes primaryRefreshToken's family
    primaryAccessToken = signInRes.json().accessToken;
  });

  it("enforces refresh CSRF on cookie-only calls, rotates refresh tokens, and revokes the token family on reuse detection", async () => {
    // Cookie refresh WITHOUT Origin/Referer or X-Requested-With -> 403 CSRF rejection
    const csrfBlocked = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/refresh",
      headers: {
        cookie: `scace_cust_rt=${encodeURIComponent(primaryCookieToken)}`,
      },
      payload: {},
    });
    assert.equal(csrfBlocked.statusCode, 403);

    // Cookie refresh WITH untrusted Origin -> 403
    const untrustedOriginBlocked = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/refresh",
      headers: {
        origin: "https://evil.attacker.test",
        cookie: `scace_cust_rt=${encodeURIComponent(primaryCookieToken)}`,
      },
      payload: {},
    });
    assert.equal(untrustedOriginBlocked.statusCode, 403);

    // Cookie refresh WITH trusted Origin succeeds & rotates cookie/refresh token
    const rotatedRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/refresh",
      headers: {
        origin: "http://localhost:3001",
        host: "localhost:3001",
        cookie: `scace_cust_rt=${encodeURIComponent(primaryCookieToken)}`,
      },
      payload: {},
    });
    assert.equal(rotatedRes.statusCode, 200);
    const rotatedBody = rotatedRes.json();
    assert.notEqual(rotatedBody.refreshToken, primaryRefreshToken);
    const nextCookie = extractCookieValue(rotatedRes.headers["set-cookie"], "scace_cust_rt");

    // Replaying the previously rotated primaryRefreshToken triggers reuse detection
    // and revokes the active rotated descendant in the same family
    const reuseRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/refresh",
      payload: { refreshToken: primaryRefreshToken },
    });
    assert.equal(reuseRes.statusCode, 401);

    // Descendant token from that family is now also revoked (401)
    const descendantRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/refresh",
      headers: {
        "x-requested-with": "fetch",
        cookie: `scace_cust_rt=${encodeURIComponent(nextCookie.value)}`,
      },
      payload: {},
    });
    assert.equal(descendantRes.statusCode, 401);
  });

  it("enforces strict isolation between customer JWTs and ERP staff routes/tokens, plus org/customer tenant scoping", async () => {
    // 1. Customer JWT cannot access ERP staff endpoints -> 401
    const staffRouteWithCustomerJwt = await app.inject({
      method: "GET",
      url: "/api/v1/customers",
      headers: {
        authorization: `Bearer ${primaryAccessToken}`,
        "x-organization-id": "org_1",
      },
    });
    assert.equal(staffRouteWithCustomerJwt.statusCode, 401);

    // 2. Staff PAT cannot access customer portal endpoints -> 401
    const customerPortalWithStaffPat = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/profile",
      headers: {
        authorization: "Bearer scace_pat_admin_org1",
      },
    });
    assert.equal(customerPortalWithStaffPat.statusCode, 401);

    // 3. Customer JWT with mismatched X-Organization-Id -> 403
    const wrongOrgRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/profile",
      headers: {
        authorization: `Bearer ${primaryAccessToken}`,
        "x-organization-id": "org_2",
      },
    });
    assert.equal(wrongOrgRes.statusCode, 403);

    // 4. Customer cannot view another customer's order, invoice, delivery, or PO -> 404
    const [otherOrder, otherInv, otherDel, otherPo] = await Promise.all([
      app.inject({
        method: "GET",
        url: "/api/v1/customer-portal/orders/ord_other_1",
        headers: { authorization: `Bearer ${primaryAccessToken}` },
      }),
      app.inject({
        method: "GET",
        url: "/api/v1/customer-portal/invoices/inv_other_1/pdf",
        headers: { authorization: `Bearer ${primaryAccessToken}` },
      }),
      app.inject({
        method: "GET",
        url: "/api/v1/customer-portal/deliveries/ful_other_1",
        headers: { authorization: `Bearer ${primaryAccessToken}` },
      }),
      app.inject({
        method: "GET",
        url: "/api/v1/customer-portal/purchase-orders/cpo_other",
        headers: { authorization: `Bearer ${primaryAccessToken}` },
      }),
    ]);
    assert.equal(otherOrder.statusCode, 404);
    assert.equal(otherInv.statusCode, 404);
    assert.equal(otherDel.statusCode, 404);
    assert.equal(otherPo.statusCode, 404);
  });

  it("serves customer portal profile, orders, invoices (JSON/HTML/PDF), deliveries, and PO submission/cancellation", async () => {
    // Profile GET + PATCH
    const profRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/profile",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
    });
    assert.equal(profRes.statusCode, 200);
    assert.equal(profRes.json().customer.id, "cust_preexisting");

    const patchProfRes = await app.inject({
      method: "PATCH",
      url: "/api/v1/customer-portal/profile",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
      payload: {
        shippingAddressLine1: "250 Dockside Ave",
        shippingCity: "Seattle",
      },
    });
    assert.equal(patchProfRes.statusCode, 200);
    assert.equal(patchProfRes.json().customer.shippingCity, "Seattle");

    // Orders list + detail
    const ordersRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/orders",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
    });
    assert.equal(ordersRes.statusCode, 200);
    assert.equal(ordersRes.json().items.length, 1);
    assert.equal(ordersRes.json().items[0].id, "ord_pre_1");

    const orderDetailRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/orders/ord_pre_1",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
    });
    assert.equal(orderDetailRes.statusCode, 200);
    assert.equal(orderDetailRes.json().lines.length, 1);

    // Invoices list + JSON + HTML (CSP + nosniff) + PDF (%PDF-1.4 + nosniff)
    const invsRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/invoices",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
    });
    assert.equal(invsRes.statusCode, 200);
    assert.equal(invsRes.json().items.length, 1);
    assert.equal(invsRes.json().items[0].balanceDueCents, 0);

    const invHtmlRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/invoices/inv_pre_1/html",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
    });
    assert.equal(invHtmlRes.statusCode, 200);
    assert.equal(invHtmlRes.headers["x-content-type-options"], "nosniff");
    assert.ok(String(invHtmlRes.headers["content-security-policy"]).includes("default-src 'none'"));
    assert.ok(invHtmlRes.body.includes("INV-2026-001"));

    const invPdfRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/invoices/inv_pre_1/pdf",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
    });
    assert.equal(invPdfRes.statusCode, 200);
    assert.equal(invPdfRes.headers["content-type"], "application/pdf");
    assert.equal(invPdfRes.headers["x-content-type-options"], "nosniff");
    assert.ok(invPdfRes.rawPayload.subarray(0, 8).toString("utf8").startsWith("%PDF-1.4"));

    // Deliveries list + detail
    const delivRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/deliveries/ful_pre_1",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
    });
    assert.equal(delivRes.statusCode, 200);
    assert.equal(delivRes.json().trackingCode, "TRK-PRE-001");
    assert.equal(delivRes.json().deliveryAttempts.length, 1);
    assert.equal(delivRes.json().deliveryProofs.length, 1);

    // Purchase orders: reject template SKU
    const badPoRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/purchase-orders",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
      payload: {
        poNumber: "PO-CUST-BAD",
        lines: [{ itemId: "item_template", quantity: 1 }],
      },
    });
    assert.equal(badPoRes.statusCode, 400);

    // Submit PO priced server-side from catalog
    const createPoRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/purchase-orders",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
      payload: {
        poNumber: "PO-CUST-2026-01",
        notes: "Deliver Friday",
        lines: [{ itemId: "item_beans", quantity: 3 }],
      },
    });
    assert.equal(createPoRes.statusCode, 201);
    const createdPo = createPoRes.json();
    createdPoId = createdPo.id;
    assert.equal(createdPo.status, CustomerPoStatus.RECEIVED);
    assert.equal(createdPo.totalCents, 7200);
    assert.equal(createdPo.lines[0].unitPriceCents, 2400);

    // Cancel RECEIVED PO succeeds
    const cancelReceivedRes = await app.inject({
      method: "POST",
      url: `/api/v1/customer-portal/purchase-orders/${createdPoId}/cancel`,
      headers: { authorization: `Bearer ${primaryAccessToken}` },
      payload: { reason: "Adjusted quantity" },
    });
    assert.equal(cancelReceivedRes.statusCode, 201);
    assert.equal(cancelReceivedRes.json().status, CustomerPoStatus.CANCELLED);

    // Cancel CONFIRMED PO is rejected
    const cancelConfirmedRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/purchase-orders/cpo_confirmed/cancel",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
      payload: {},
    });
    assert.equal(cancelConfirmedRes.statusCode, 400);
  });

  it("supports contact OTP verification, password change/reset session invalidation, and lockout after 5 wrong passwords", async () => {
    // Contact OTP update (add/verify new email)
    expireOtpCooldown("preexisting+billing@cafe.test");
    const reqContact = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/profile/contact/request-otp",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
      payload: {
        channel: CustomerOtpChannel.EMAIL,
        identifier: "preexisting+billing@cafe.test",
      },
    });
    assert.equal(reqContact.statusCode, 201);

    const contactOtp = getLatestOtp("EMAIL", "preexisting+billing@cafe.test");
    const verifyContact = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/profile/contact/verify-otp",
      headers: { authorization: `Bearer ${primaryAccessToken}` },
      payload: {
        channel: CustomerOtpChannel.EMAIL,
        identifier: "preexisting+billing@cafe.test",
        code: contactOtp,
      },
    });
    assert.equal(verifyContact.statusCode, 201);
    assert.equal(verifyContact.json().account.email, "preexisting+billing@cafe.test");
    assert.equal(verifyContact.json().customer.email, "preexisting+billing@cafe.test");

    // Change password increments tokenVersion -> old token invalid, returned token valid
    const oldToken = primaryAccessToken;
    const changePwRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-portal/profile/change-password",
      headers: { authorization: `Bearer ${oldToken}` },
      payload: {
        currentPassword: "StrongPassword123!",
        newPassword: "UpdatedPassword456!",
      },
    });
    assert.equal(changePwRes.statusCode, 201);
    const updatedToken = changePwRes.json().accessToken;

    const oldTokenCheck = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/profile",
      headers: { authorization: `Bearer ${oldToken}` },
    });
    assert.equal(oldTokenCheck.statusCode, 401);

    const newTokenCheck = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/profile",
      headers: { authorization: `Bearer ${updatedToken}` },
    });
    assert.equal(newTokenCheck.statusCode, 200);

    // 5 failed password logins trigger temporary lockout (403 on 6th even with correct password)
    for (let i = 0; i < 5; i++) {
      const failRes = await app.inject({
        method: "POST",
        url: "/api/v1/customer-auth/login",
        payload: {
          organizationId: "org_1",
          identifier: "preexisting+billing@cafe.test",
          password: "WrongPassword999!",
        },
      });
      assert.equal(failRes.statusCode, 401);
    }

    const lockedLogin = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/login",
      payload: {
        organizationId: "org_1",
        identifier: "preexisting+billing@cafe.test",
        password: "UpdatedPassword456!",
      },
    });
    assert.equal(lockedLogin.statusCode, 403);

    // Forgot + reset password clears lockout, invalidates old sessions, allows login with new password
    expireOtpCooldown("preexisting+billing@cafe.test");
    const forgotRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/password/forgot",
      payload: {
        organizationId: "org_1",
        channel: CustomerOtpChannel.EMAIL,
        identifier: "preexisting+billing@cafe.test",
      },
    });
    assert.equal(forgotRes.statusCode, 200);
    const resetOtp = getLatestOtp("EMAIL", "preexisting+billing@cafe.test");

    const resetRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/password/reset",
      payload: {
        organizationId: "org_1",
        channel: CustomerOtpChannel.EMAIL,
        identifier: "preexisting+billing@cafe.test",
        code: resetOtp,
        newPassword: "ResetPassword789!",
      },
    });
    assert.equal(resetRes.statusCode, 200);

    // Token issued before reset is now revoked (401)
    const revokedAfterReset = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/profile",
      headers: { authorization: `Bearer ${updatedToken}` },
    });
    assert.equal(revokedAfterReset.statusCode, 401);

    // Login with reset password succeeds
    const reLoginRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/login",
      payload: {
        organizationId: "org_1",
        identifier: "preexisting+billing@cafe.test",
        password: "ResetPassword789!",
      },
    });
    assert.equal(reLoginRes.statusCode, 200);
    primaryAccessToken = reLoginRes.json().accessToken;
    assert.ok(primaryAccountId);
  });

  it("allows ERP admins to provision, inspect, suspend, reactivate, and revoke sessions for customer portal accounts", async () => {
    const provRes = await app.inject({
      method: "POST",
      url: "/api/v1/customers/cust_admin_target/portal-account",
      headers: {
        authorization: "Bearer scace_pat_admin_org1",
        "x-organization-id": "org_1",
      },
      payload: {
        password: "PartnerInitialPass1!",
        preVerified: true,
      },
    });
    assert.equal(provRes.statusCode, 201);
    const provisioned = provRes.json();
    assert.equal(provisioned.status, CustomerAccountStatus.ACTIVE);
    assert.equal(provisioned.email, "partner@managed.test");

    // Provisioned partner logs in
    const partnerLogin = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/login",
      payload: {
        organizationSlug: "roastery-co",
        identifier: "partner@managed.test",
        password: "PartnerInitialPass1!",
      },
    });
    assert.equal(partnerLogin.statusCode, 200);
    const partnerAccessToken = partnerLogin.json().accessToken;

    // Admin lists portal accounts and sees 1 active session
    const listAccRes = await app.inject({
      method: "GET",
      url: "/api/v1/customers/cust_admin_target/portal-account",
      headers: {
        authorization: "Bearer scace_pat_admin_org1",
        "x-organization-id": "org_1",
      },
    });
    assert.equal(listAccRes.statusCode, 200);
    assert.equal(listAccRes.json().items[0]._count.sessions, 1);

    // Admin suspends the account -> immediately blocks partner's existing JWT
    const suspendRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/customers/cust_admin_target/portal-account/${provisioned.id}/status`,
      headers: {
        authorization: "Bearer scace_pat_admin_org1",
        "x-organization-id": "org_1",
      },
      payload: {
        status: "SUSPENDED",
        reason: "Contract hold",
      },
    });
    assert.equal(suspendRes.statusCode, 200);
    assert.equal(suspendRes.json().status, CustomerAccountStatus.SUSPENDED);
    assert.equal(suspendRes.json().revokedSessions, 1);

    const blockedPartnerCall = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/profile",
      headers: { authorization: `Bearer ${partnerAccessToken}` },
    });
    assert.equal(blockedPartnerCall.statusCode, 401);

    // Admin reactivates, partner signs in, then customer self-service lists sessions + logout-all
    const reactivateRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/customers/cust_admin_target/portal-account/${provisioned.id}/status`,
      headers: {
        authorization: "Bearer scace_pat_admin_org1",
        "x-organization-id": "org_1",
      },
      payload: { status: "ACTIVE" },
    });
    assert.equal(reactivateRes.statusCode, 200);

    const partnerLogin2 = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/login",
      payload: {
        organizationId: "org_1",
        identifier: "partner@managed.test",
        password: "PartnerInitialPass1!",
      },
    });
    assert.equal(partnerLogin2.statusCode, 200);
    const pToken2 = partnerLogin2.json().accessToken;

    const sessionsRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-auth/sessions",
      headers: { authorization: `Bearer ${pToken2}` },
    });
    assert.equal(sessionsRes.statusCode, 200);
    assert.equal(sessionsRes.json().items.length, 1);
    assert.equal(sessionsRes.json().items[0].isCurrent, true);

    const logoutAllRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/logout-all",
      headers: { authorization: `Bearer ${pToken2}` },
    });
    assert.equal(logoutAllRes.statusCode, 200);
    assert.equal(logoutAllRes.json().loggedOutAll, true);
    const clearCookieHeader = String(logoutAllRes.headers["set-cookie"] ?? "");
    assert.ok(clearCookieHeader.includes("Max-Age=0"));

    const afterLogoutAll = await app.inject({
      method: "GET",
      url: "/api/v1/customer-portal/profile",
      headers: { authorization: `Bearer ${pToken2}` },
    });
    assert.equal(afterLogoutAll.statusCode, 401);

    // Admin revoke-sessions endpoint works cleanly on active customer account
    const adminRevokeRes = await app.inject({
      method: "POST",
      url: `/api/v1/customers/cust_admin_target/portal-account/${provisioned.id}/revoke-sessions`,
      headers: {
        authorization: "Bearer scace_pat_admin_org1",
        "x-organization-id": "org_1",
      },
    });
    assert.equal(adminRevokeRes.statusCode, 201);
    assert.equal(adminRevokeRes.json().revoked, true);
  });

  it("supports <org-slug>.customers.auth.scace.io tenant lookup, host org resolution, CSRF origin check, and single-use ecommerce exchange handoff", async () => {
    // 1. Public tenant discovery via subdomain Host header
    const tenantHostRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-auth/tenant",
      headers: {
        host: "roastery-co.customers.auth.scace.io",
      },
    });
    assert.equal(tenantHostRes.statusCode, 200);
    assert.equal(tenantHostRes.json().slug, "roastery-co");
    assert.equal(tenantHostRes.json().name, "Roastery Co");
    assert.equal(tenantHostRes.json().defaultCurrency, "USD");

    // 2. Public tenant discovery via explicit query slug + 404 on unknown slug
    const tenantQueryRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-auth/tenant?slug=bakery-ltd",
    });
    assert.equal(tenantQueryRes.statusCode, 200);
    assert.equal(tenantQueryRes.json().slug, "bakery-ltd");

    const tenantMissingRes = await app.inject({
      method: "GET",
      url: "/api/v1/customer-auth/tenant?slug=nonexistent-store",
    });
    assert.equal(tenantMissingRes.statusCode, 404);

    // 3. Reject conflicting explicit slug vs customer subdomain host
    const conflictLogin = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/login",
      headers: {
        host: "roastery-co.customers.auth.scace.io",
      },
      payload: {
        organizationSlug: "bakery-ltd",
        identifier: "preexisting@cafe.test",
        password: "NewCafePassword2!",
      },
    });
    assert.equal(conflictLogin.statusCode, 400);

    // 4. Register & verify a fresh shopper using only x-forwarded-host subdomain
    const shopEmail = "shopper@storefront.test";
    const subReg = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/register",
      headers: {
        "x-forwarded-host": "roastery-co.customers.auth.scace.io",
      },
      payload: {
        name: "Storefront Shopper",
        email: shopEmail,
        password: "ShopperPass123!",
      },
    });
    assert.equal(subReg.statusCode, 201);
    assert.equal(subReg.json().organizationSlug, "roastery-co");

    const regOtp = getLatestOtp("EMAIL", shopEmail);
    const subVerify = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/verify",
      headers: {
        "x-forwarded-host": "roastery-co.customers.auth.scace.io",
      },
      payload: {
        channel: CustomerOtpChannel.EMAIL,
        identifier: shopEmail,
        code: regOtp,
      },
    });
    assert.equal(subVerify.statusCode, 200);
    const shopperToken = subVerify.json().accessToken;
    const shopperCookie = extractCookieValue(
      subVerify.headers["set-cookie"],
      "scace_cust_rt",
    ).value;

    // 5. Cookie refresh succeeds when Origin matches *.customers.auth.scace.io and blocks untrusted Origin
    const untrustedRefresh = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/refresh",
      headers: {
        cookie: `scace_cust_rt=${encodeURIComponent(shopperCookie)}`,
        origin: "https://evil.example",
      },
      payload: {},
    });
    assert.equal(untrustedRefresh.statusCode, 403);

    const trustedSubdomainRefresh = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/refresh",
      headers: {
        cookie: `scace_cust_rt=${encodeURIComponent(shopperCookie)}`,
        origin: "https://roastery-co.customers.auth.scace.io",
      },
      payload: {},
    });
    assert.equal(trustedSubdomainRefresh.statusCode, 200);
    const refreshedToken = trustedSubdomainRefresh.json().accessToken;

    // 6. Ecommerce exchange issue rejects untrusted redirect URLs
    const badRedirect = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/exchange/issue",
      headers: {
        authorization: `Bearer ${refreshedToken}`,
      },
      payload: {
        redirectTo: "https://evil.example/steal",
      },
    });
    assert.equal(badRedirect.statusCode, 400);

    // 7. Issue single-use exchange code for a valid storefront callback and redeem it once
    const goodIssue = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/exchange/issue",
      headers: {
        authorization: `Bearer ${refreshedToken}`,
      },
      payload: {
        redirectTo: "https://shop.scace.io/auth/callback?cart=42",
        state: "csrf_state_99",
      },
    });
    assert.equal(goodIssue.statusCode, 200);
    const issuedBody = goodIssue.json();
    assert.ok(issuedBody.code.startsWith("scace_ce_"));
    const redirectParsed = new URL(issuedBody.redirectUrl);
    assert.equal(redirectParsed.origin, "https://shop.scace.io");
    assert.equal(redirectParsed.searchParams.get("cart"), "42");
    assert.equal(redirectParsed.searchParams.get("code"), issuedBody.code);
    assert.equal(redirectParsed.searchParams.get("org"), "roastery-co");
    assert.equal(redirectParsed.searchParams.get("state"), "csrf_state_99");

    // Wrong organization fails redemption, or wait: wrong org consumes code so let's test wrong org before replay?
    // First redeem on matching org succeeds
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/exchange/redeem",
      payload: {
        code: issuedBody.code,
        organizationSlug: "roastery-co",
      },
    });
    assert.equal(redeemRes.statusCode, 200);
    assert.ok(redeemRes.json().accessToken);
    assert.equal(redeemRes.json().account.email, shopEmail);
    assert.equal(redeemRes.json().organization.slug, "roastery-co");

    // Replay with the same single-use code is rejected with 401
    const replayRes = await app.inject({
      method: "POST",
      url: "/api/v1/customer-auth/exchange/redeem",
      payload: {
        code: issuedBody.code,
        organizationSlug: "roastery-co",
      },
    });
    assert.equal(replayRes.statusCode, 401);
    assert.ok(shopperToken.length > 0);
  });
});
