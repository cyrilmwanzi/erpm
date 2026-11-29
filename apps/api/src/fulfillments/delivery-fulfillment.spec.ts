import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  CarrierProviderType,
  CodStatus,
  DeliveryAttemptOutcome,
  DeliveryFailureReason,
  DeliveryMode,
  DeliveryPodMethod,
  DeliveryRunStatus,
  DeliveryStage,
  DeliveryStopStatus,
  FulfillmentStatus,
  FulfillmentType,
  LocationStatus,
  OrderChannel,
  OrderStatus,
  OrganizationContext,
  StaffStatus,
  StoredObjectStatus,
  ThirdPartyShipmentMode,
  ThirdPartyShipmentStatus,
  VehicleStatus,
  VehicleType,
} from "@scace/db";
import { hasOrganizationPermission } from "../auth/permissions.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { DeliveryCarriersService } from "./delivery-carriers.service.js";
import { DeliveryFleetService } from "./delivery-fleet.service.js";
import { DeliveryRunsService } from "./delivery-runs.service.js";
import {
  computeCarrierWebhookSignature,
  decryptCarrierSecret,
  encryptCarrierSecret,
  generateNumericOtp,
  generateTrackingToken,
  hashDeliveryOtp,
  hashTrackingToken,
  maskSecretTail,
  validateCarrierEndpointUrl,
  verifyCarrierWebhookSignature,
  verifyDeliveryOtpHash,
  verifyTrackingToken,
} from "./delivery-security.utils.js";
import { FulfillmentsService } from "./fulfillments.service.js";

function createTestTenant(
  overrides: Partial<AuthenticatedOrganization> = {},
): AuthenticatedOrganization {
  return {
    organizationId: "org_1",
    memberId: "mem_1",
    role: "admin",
    userId: "user_1",
    ...overrides,
  };
}

function createInMemoryDeliveryHarness() {
  const organizations = new Map<string, any>([
    [
      "org_1",
      {
        id: "org_1",
        name: "Acme Coffee Roasters",
        companyLegalName: "Acme Roasters Ltd",
      },
    ],
  ]);
  const locations = new Map<string, any>([
    [
      "loc_1",
      {
        id: "loc_1",
        organizationId: "org_1",
        code: "HQ",
        name: "Nairobi Hub",
        type: "WAREHOUSE",
        city: "Nairobi",
        addressLine1: "Mombasa Rd",
        country: "KE",
        status: LocationStatus.ACTIVE,
      },
    ],
  ]);
  const staffProfiles = new Map<string, any>([
    [
      "staff_rider_1",
      {
        id: "staff_rider_1",
        organizationId: "org_1",
        displayName: "John Kamau",
        phone: "254712345678",
        workEmail: "john@acme.co.ke",
        jobTitle: "Delivery Rider",
        status: StaffStatus.ACTIVE,
        primaryLocationId: "loc_1",
      },
    ],
  ]);
  const customers = new Map<string, any>([
    [
      "cust_1",
      {
        id: "cust_1",
        organizationId: "org_1",
        code: "CUST-01",
        name: "Jane Wanjiku",
        companyName: null,
        phone: "254722119876",
        email: "jane@example.com",
        taxId: null,
        shippingAddressLine1: "Westlands Ring Rd",
        shippingAddressLine2: null,
        shippingCity: "Nairobi",
        shippingState: null,
        shippingPostalCode: "00100",
        shippingCountry: "KE",
        billingAddressLine1: null,
        billingAddressLine2: null,
        billingCity: null,
        billingState: null,
        billingPostalCode: null,
        billingCountry: null,
      },
    ],
  ]);
  const storedObjects = new Map<string, any>([
    [
      "obj_sig_1",
      {
        id: "obj_sig_1",
        organizationId: "org_1",
        originalName: "sig.png",
        mimeType: "image/png",
        sizeBytes: 2048,
        status: StoredObjectStatus.READY,
      },
    ],
    [
      "obj_photo_1",
      {
        id: "obj_photo_1",
        organizationId: "org_1",
        originalName: "pod.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 4096,
        status: StoredObjectStatus.READY,
      },
    ],
  ]);
  const fulfillmentSettings = new Map<string, any>();
  const orders = new Map<string, any>([
    [
      "ord_1",
      {
        id: "ord_1",
        organizationId: "org_1",
        orderNumber: "ORD-1001",
        channel: OrderChannel.B2B,
        status: OrderStatus.CONFIRMED,
        currency: "KES",
        subtotalCents: 200000,
        discountTotalCents: 0,
        taxCents: 0,
        totalCents: 200000,
        paidAmountCents: 200000,
        lines: [],
        payments: [],
      },
    ],
    [
      "ord_2",
      {
        id: "ord_2",
        organizationId: "org_1",
        orderNumber: "ORD-1002",
        channel: OrderChannel.POS,
        status: OrderStatus.CONFIRMED,
        currency: "KES",
        subtotalCents: 150000,
        discountTotalCents: 0,
        taxCents: 0,
        totalCents: 150000,
        paidAmountCents: 0,
        lines: [],
        payments: [],
      },
    ],
  ]);
  const fulfillments = new Map<string, any>([
    [
      "ful_1",
      {
        id: "ful_1",
        organizationId: "org_1",
        fulfillmentNumber: "FUL-1001",
        orderId: "ord_1",
        locationId: "loc_1",
        customerId: "cust_1",
        type: FulfillmentType.DELIVERY,
        status: FulfillmentStatus.IN_PROGRESS,
        deliveryMode: DeliveryMode.IN_HOUSE,
        deliveryStage: DeliveryStage.PENDING_DISPATCH,
        codExpectedCents: 0,
        codCollectedCents: 0,
        codStatus: CodStatus.NOT_APPLICABLE,
        requiredPodMethod: DeliveryPodMethod.OTP,
        maxAttempts: 3,
        attemptCount: 0,
        parcelCount: 2,
        totalWeightGrams: 1500,
        trackingCode: "TRK-TEST01",
        trackingTokenHash: null,
        podOtpHash: null,
        podOtpExpiresAt: null,
        podOtpAttemptCount: 0,
        podOtpVerifiedAt: null,
        stockReserved: true,
        stockDeducted: false,
        deliveryFeeCents: 50000,
        deliveryAddressLine1: "Westlands Ring Rd",
        deliveryAddressLine2: null,
        deliveryCity: "Nairobi",
        deliveryState: null,
        deliveryPostalCode: "00100",
        deliveryCountry: "KE",
        deliveryInstructions: null,
        deliveryWindowStart: null,
        deliveryWindowEnd: null,
        courierStaffId: null,
        courierName: null,
        courierPhone: null,
        outForDeliveryAt: null,
        deliveredAt: null,
        readyAt: null,
        confirmedAt: new Date("2026-11-28T08:00:00.000Z"),
        confirmedByUserId: "user_1",
        completedAt: null,
        returnedAt: null,
        returnReason: null,
        lastAttemptAt: null,
        nextRetryAt: null,
        createdByUserId: "user_1",
        createdAt: new Date("2026-11-28T08:00:00.000Z"),
        updatedAt: new Date("2026-11-28T08:00:00.000Z"),
      },
    ],
    [
      "ful_2",
      {
        id: "ful_2",
        organizationId: "org_1",
        fulfillmentNumber: "FUL-1002",
        orderId: "ord_2",
        locationId: "loc_1",
        customerId: "cust_1",
        type: FulfillmentType.DELIVERY,
        status: FulfillmentStatus.IN_PROGRESS,
        deliveryMode: DeliveryMode.IN_HOUSE,
        deliveryStage: DeliveryStage.PENDING_DISPATCH,
        codExpectedCents: 150000,
        codCollectedCents: 0,
        codStatus: CodStatus.PENDING,
        requiredPodMethod: DeliveryPodMethod.SIGNATURE,
        maxAttempts: 3,
        attemptCount: 0,
        parcelCount: 2,
        totalWeightGrams: 2000,
        trackingCode: "TRK-TEST02",
        trackingTokenHash: null,
        podOtpHash: null,
        podOtpExpiresAt: null,
        podOtpAttemptCount: 0,
        podOtpVerifiedAt: null,
        stockReserved: false,
        stockDeducted: false,
        deliveryFeeCents: 0,
        deliveryAddressLine1: "Kilimani Rd",
        deliveryAddressLine2: null,
        deliveryCity: "Nairobi",
        deliveryState: null,
        deliveryPostalCode: "00100",
        deliveryCountry: "KE",
        deliveryInstructions: null,
        deliveryWindowStart: null,
        deliveryWindowEnd: null,
        courierStaffId: null,
        courierName: null,
        courierPhone: null,
        outForDeliveryAt: null,
        deliveredAt: null,
        readyAt: null,
        confirmedAt: new Date("2026-11-28T08:00:00.000Z"),
        confirmedByUserId: "user_1",
        completedAt: null,
        returnedAt: null,
        returnReason: null,
        lastAttemptAt: null,
        nextRetryAt: null,
        createdByUserId: "user_1",
        createdAt: new Date("2026-11-28T08:00:00.000Z"),
        updatedAt: new Date("2026-11-28T08:00:00.000Z"),
      },
    ],
  ]);

  const vehicles = new Map<string, any>();
  const runs = new Map<string, any>();
  const runStops = new Map<string, any>();
  const carriers = new Map<string, any>();
  const shipments = new Map<string, any>();
  const webhookEvents = new Map<string, any>();
  const deliveryAttempts = new Map<string, any>();
  const deliveryProofs = new Map<string, any>();
  const documentAttachments = new Map<string, any>();
  const customerPayments = new Map<string, any>();
  const paymentReceipts = new Map<string, any>();
  const auditLogs: any[] = [];
  const stockActions: Array<{ action: string; orderId: string }> = [];
  const sentNotifications: any[] = [];

  let seq = 1;
  const nextId = (p: string) => `${p}_${seq++}`;

  function matchesWhere(rec: any, where: any): boolean {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === "OR" && Array.isArray(v)) {
        if (!v.some((sub) => matchesWhere(rec, sub))) return false;
        continue;
      }
      if (k === "carrierId_externalEventId" && typeof v === "object" && v) {
        if (
          rec.carrierId !== (v as any).carrierId ||
          rec.externalEventId !== (v as any).externalEventId
        ) {
          return false;
        }
        continue;
      }
      if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
        const cond = v as Record<string, any>;
        if ("in" in cond && !cond.in.includes(rec[k])) return false;
        if ("notIn" in cond && cond.notIn.includes(rec[k])) return false;
        if ("not" in cond && rec[k] === cond.not) return false;
        if (
          "contains" in cond &&
          !String(rec[k] ?? "")
            .toLowerCase()
            .includes(String(cond.contains).toLowerCase())
        ) {
          return false;
        }
        continue;
      }
      if (rec[k] !== v) return false;
    }
    return true;
  }

  function applyUpdate(existing: any, data: any) {
    const next = { ...existing, updatedAt: new Date() };
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue;
      if (v && typeof v === "object" && "increment" in v) {
        next[k] = (next[k] ?? 0) + (v as any).increment;
      } else {
        next[k] = v;
      }
    }
    return next;
  }

  function hydrateFulfillment(f: any) {
    const org = organizations.get(f.organizationId);
    const settings = fulfillmentSettings.get(f.organizationId) ?? null;
    const fStops = [...runStops.values()]
      .filter((s) => s.fulfillmentId === f.id)
      .map((s) => {
        const r = runs.get(s.runId);
        return {
          ...s,
          run: r
            ? {
                ...r,
                vehicle: r.vehicleId ? vehicles.get(r.vehicleId) ?? null : null,
              }
            : null,
        };
      });
    const fShipments = [...shipments.values()]
      .filter((sh) => sh.fulfillmentId === f.id)
      .map((sh) => ({
        ...sh,
        carrier: sh.carrierId ? carriers.get(sh.carrierId) ?? null : null,
      }));
    const fAttempts = [...deliveryAttempts.values()]
      .filter((a) => a.fulfillmentId === f.id)
      .sort((a, b) => a.attemptNumber - b.attemptNumber);
    const fProofs = [...deliveryProofs.values()].filter(
      (p) => p.fulfillmentId === f.id,
    );
    return {
      ...f,
      organization: org
        ? { ...org, fulfillmentSettings: settings }
        : undefined,
      order: orders.get(f.orderId) ?? null,
      location: locations.get(f.locationId) ?? null,
      customer: f.customerId ? customers.get(f.customerId) ?? null : null,
      courierStaff: f.courierStaffId
        ? staffProfiles.get(f.courierStaffId) ?? null
        : null,
      staffJobs: [],
      runStops: fStops,
      thirdPartyShipments: fShipments,
      deliveryAttempts: fAttempts,
      deliveryProofs: fProofs,
      notifications: [],
    };
  }

  function hydrateRun(r: any) {
    const stops = [...runStops.values()]
      .filter((s) => s.runId === r.id)
      .sort((a, b) => a.sequence - b.sequence)
      .map((s) => {
        const f = fulfillments.get(s.fulfillmentId);
        return {
          ...s,
          fulfillment: f ? hydrateFulfillment(f) : null,
        };
      });
    return {
      ...r,
      location: locations.get(r.locationId) ?? null,
      driverStaff: r.driverStaffId
        ? staffProfiles.get(r.driverStaffId) ?? null
        : null,
      vehicle: r.vehicleId ? vehicles.get(r.vehicleId) ?? null : null,
      stops,
      _count: { stops: stops.length },
    };
  }

  function hydrateShipment(sh: any) {
    const f = fulfillments.get(sh.fulfillmentId);
    const c = sh.carrierId ? carriers.get(sh.carrierId) ?? null : null;
    return {
      ...sh,
      carrier: c,
      fulfillment: f ?? null,
      labelStoredObject: sh.labelStoredObjectId
        ? storedObjects.get(sh.labelStoredObjectId) ?? null
        : null,
      webhookEvents: [...webhookEvents.values()].filter(
        (ev) => ev.shipmentId === sh.id,
      ),
    };
  }

  const dbClient: any = {
    organization: {
      findUnique: async ({ where }: any) => organizations.get(where.id) ?? null,
    },
    organizationSettings: {
      findUnique: async ({ where }: any) =>
        where.organizationId === "org_1"
          ? { organizationId: "org_1", companyLegalName: "Acme Roasters Ltd" }
          : null,
    },
    location: {
      findFirst: async ({ where }: any) =>
        [...locations.values()].find((l) => matchesWhere(l, where)) ?? null,
    },
    staffProfile: {
      findFirst: async ({ where }: any) =>
        [...staffProfiles.values()].find((s) => matchesWhere(s, where)) ?? null,
      findMany: async ({ where }: any) =>
        [...staffProfiles.values()].filter((s) => matchesWhere(s, where)),
    },
    storedObject: {
      findFirst: async ({ where }: any) =>
        [...storedObjects.values()].find((o) => matchesWhere(o, where)) ?? null,
    },
    documentAttachment: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("att"), createdAt: new Date(), ...data };
        documentAttachments.set(rec.id, rec);
        return rec;
      },
    },
    fulfillmentSettings: {
      findUnique: async ({ where }: any) =>
        fulfillmentSettings.get(where.organizationId) ?? null,
      findFirst: async ({ where }: any) =>
        [...fulfillmentSettings.values()].find((s) =>
          matchesWhere(s, where),
        ) ?? null,
      upsert: async ({ where, create, update }: any) => {
        const existing = fulfillmentSettings.get(where.organizationId);
        if (existing) {
          const next = applyUpdate(existing, update);
          fulfillmentSettings.set(next.organizationId, next);
          return next;
        }
        const rec = {
          id: nextId("fset"),
          autoConvertPreordersToJobs: false,
          defaultJobLeadMinutes: 60,
          defaultJobAssigneeStaffId: null,
          defaultJobAssigneeRole: null,
          syncJobsToCrm: false,
          defaultChannel: "SMS",
          autoNotifyOnPreorderReady: true,
          autoNotifyOnJobCompleted: false,
          autoNotifyOnDeliveryUpdates: true,
          defaultDeliveryMode: DeliveryMode.IN_HOUSE,
          requirePodForInHouse: false,
          requirePodForThirdParty: false,
          defaultPodMethod: DeliveryPodMethod.SIGNATURE,
          otpExpiryMinutes: 120,
          maxDeliveryAttempts: 3,
          autoRescheduleFailedDeliveries: true,
          defaultRetryDelayMinutes: 1440,
          publicTrackingRequirePhoneLast4: false,
          ...create,
        };
        fulfillmentSettings.set(rec.organizationId, rec);
        return rec;
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("fset"),
          autoConvertPreordersToJobs: false,
          defaultJobLeadMinutes: 60,
          defaultJobAssigneeStaffId: null,
          defaultJobAssigneeRole: null,
          syncJobsToCrm: false,
          defaultChannel: "SMS",
          autoNotifyOnPreorderReady: true,
          autoNotifyOnJobCompleted: false,
          autoNotifyOnDeliveryUpdates: true,
          defaultDeliveryMode: DeliveryMode.IN_HOUSE,
          requirePodForInHouse: false,
          requirePodForThirdParty: false,
          defaultPodMethod: DeliveryPodMethod.SIGNATURE,
          otpExpiryMinutes: 120,
          maxDeliveryAttempts: 3,
          autoRescheduleFailedDeliveries: true,
          defaultRetryDelayMinutes: 1440,
          publicTrackingRequirePhoneLast4: false,
          ...data,
        };
        fulfillmentSettings.set(rec.organizationId, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = fulfillmentSettings.get(where.organizationId);
        const next = applyUpdate(cur, data);
        fulfillmentSettings.set(next.organizationId, next);
        return next;
      },
    },
    order: {
      findFirst: async ({ where }: any) =>
        [...orders.values()].find((o) => matchesWhere(o, where)) ?? null,
      update: async ({ where, data }: any) => {
        const cur = orders.get(where.id);
        const next = applyUpdate(cur, data);
        orders.set(next.id, next);
        return next;
      },
    },
    orderFulfillment: {
      findFirst: async ({ where }: any) => {
        const f = [...fulfillments.values()].find((x) => matchesWhere(x, where));
        return f ? hydrateFulfillment(f) : null;
      },
      findUnique: async ({ where }: any) => {
        const f = where.id
          ? fulfillments.get(where.id)
          : [...fulfillments.values()].find((x) => matchesWhere(x, where));
        return f ? hydrateFulfillment(f) : null;
      },
      findMany: async ({ where }: any) =>
        [...fulfillments.values()]
          .filter((x) => matchesWhere(x, where))
          .map(hydrateFulfillment),
      update: async ({ where, data }: any) => {
        const cur = fulfillments.get(where.id);
        const next = applyUpdate(cur, data);
        fulfillments.set(next.id, next);
        return hydrateFulfillment(next);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, f] of fulfillments.entries()) {
          if (matchesWhere(f, where)) {
            fulfillments.set(id, applyUpdate(f, data));
            count++;
          }
        }
        return { count };
      },
    },
    deliveryVehicle: {
      findFirst: async ({ where }: any) =>
        [...vehicles.values()].find((v) => matchesWhere(v, where)) ?? null,
      findUnique: async ({ where }: any) => {
        const v = vehicles.get(where.id);
        return v
          ? {
              ...v,
              homeLocation: v.homeLocationId
                ? locations.get(v.homeLocationId) ?? null
                : null,
              deliveryRuns: [...runs.values()].filter((r) => r.vehicleId === v.id),
            }
          : null;
      },
      findMany: async ({ where }: any) =>
        [...vehicles.values()].filter((v) => matchesWhere(v, where)),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("veh"),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        vehicles.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = vehicles.get(where.id);
        const next = applyUpdate(cur, data);
        vehicles.set(next.id, next);
        return next;
      },
    },
    deliveryRun: {
      findFirst: async ({ where }: any) => {
        const r = [...runs.values()].find((x) => matchesWhere(x, where));
        return r ? hydrateRun(r) : null;
      },
      findUnique: async ({ where }: any) => {
        const r = runs.get(where.id);
        return r ? hydrateRun(r) : null;
      },
      findMany: async ({ where }: any) =>
        [...runs.values()]
          .filter((x) => matchesWhere(x, where))
          .map(hydrateRun),
      count: async ({ where }: any) =>
        [...runs.values()].filter((x) => matchesWhere(x, where)).length,
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("run"),
          codExpectedTotalCents: 0,
          codCollectedTotalCents: 0,
          codReconciledCents: null,
          codVarianceCents: null,
          codReconciledAt: null,
          codReconciledByUserId: null,
          dispatchedAt: null,
          completedAt: null,
          cancelledAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        runs.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = runs.get(where.id);
        const next = applyUpdate(cur, data);
        runs.set(next.id, next);
        return hydrateRun(next);
      },
    },
    deliveryRunStop: {
      findFirst: async ({ where }: any) => {
        const s = [...runStops.values()].find((x) => matchesWhere(x, where));
        if (!s) return null;
        return {
          ...s,
          run: runs.get(s.runId) ?? null,
          fulfillment: fulfillments.get(s.fulfillmentId) ?? null,
        };
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("stop"),
          codCollectedCents: 0,
          codPaymentMethod: null,
          arrivedAt: null,
          completedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        runStops.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = runStops.get(where.id);
        const next = applyUpdate(cur, data);
        runStops.set(next.id, next);
        return next;
      },
      delete: async ({ where }: any) => {
        const cur = runStops.get(where.id);
        runStops.delete(where.id);
        return cur;
      },
    },
    deliveryCarrier: {
      findFirst: async ({ where }: any) =>
        [...carriers.values()].find((c) => matchesWhere(c, where)) ?? null,
      findUnique: async ({ where }: any) => {
        if (where.id) return carriers.get(where.id) ?? null;
        if (where.webhookToken) {
          return (
            [...carriers.values()].find(
              (c) => c.webhookToken === where.webhookToken,
            ) ?? null
          );
        }
        return null;
      },
      findMany: async ({ where }: any) =>
        [...carriers.values()].filter((c) => matchesWhere(c, where)),
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("car"),
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { shipments: 0, webhookEvents: 0 },
          ...data,
        };
        carriers.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = carriers.get(where.id);
        const next = applyUpdate(cur, data);
        carriers.set(next.id, next);
        return next;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, c] of carriers.entries()) {
          if (matchesWhere(c, where)) {
            carriers.set(id, applyUpdate(c, data));
            count++;
          }
        }
        return { count };
      },
    },
    thirdPartyShipment: {
      findFirst: async ({ where }: any) => {
        const sh = [...shipments.values()].find((x) => matchesWhere(x, where));
        return sh ? hydrateShipment(sh) : null;
      },
      findUnique: async ({ where }: any) => {
        const sh = shipments.get(where.id);
        return sh ? hydrateShipment(sh) : null;
      },
      findMany: async ({ where }: any) =>
        [...shipments.values()]
          .filter((x) => matchesWhere(x, where))
          .map(hydrateShipment),
      count: async ({ where }: any) =>
        [...shipments.values()].filter((x) => matchesWhere(x, where)).length,
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("shp"),
          rawEvents: null,
          lastWebhookAt: null,
          dispatchedAt: null,
          deliveredAt: null,
          cancelledAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        shipments.set(rec.id, rec);
        return hydrateShipment(rec);
      },
      update: async ({ where, data }: any) => {
        const cur = shipments.get(where.id);
        const next = applyUpdate(cur, data);
        shipments.set(next.id, next);
        return hydrateShipment(next);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, sh] of shipments.entries()) {
          if (matchesWhere(sh, where)) {
            shipments.set(id, applyUpdate(sh, data));
            count++;
          }
        }
        return { count };
      },
    },
    deliveryWebhookEvent: {
      findUnique: async ({ where }: any) =>
        [...webhookEvents.values()].find((e) => matchesWhere(e, where)) ?? null,
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("whk"),
          processedAt: new Date(),
          ...data,
        };
        webhookEvents.set(rec.id, rec);
        return rec;
      },
    },
    deliveryAttempt: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("attp"), createdAt: new Date(), ...data };
        deliveryAttempts.set(rec.id, rec);
        return rec;
      },
    },
    deliveryProof: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("pod"), createdAt: new Date(), ...data };
        deliveryProofs.set(rec.id, rec);
        return rec;
      },
    },
    customerPayment: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("pay"), ...data };
        customerPayments.set(rec.id, rec);
        return rec;
      },
    },
    paymentReceipt: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("rcp"), ...data };
        paymentReceipts.set(rec.id, rec);
        return rec;
      },
    },
    staffJob: {
      updateMany: async () => ({ count: 0 }),
    },
    auditLog: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("aud"), createdAt: new Date(), ...data };
        auditLogs.push(rec);
        return rec;
      },
    },
  };

  dbClient.$transaction = async (fn: (tx: any) => Promise<any>) => fn(dbClient);

  const prismaService: any = {
    raw: dbClient,
    scoped: dbClient,
  };

  const ordersService: any = {
    reserveOrderStockInTx: async (_tx: any, params: any) => {
      stockActions.push({ action: "RESERVE", orderId: params.orderId });
    },
    deductOrderStockInTx: async (_tx: any, params: any) => {
      stockActions.push({ action: "DEDUCT", orderId: params.orderId });
    },
    releaseOrderStockInTx: async (_tx: any, params: any) => {
      stockActions.push({ action: "RELEASE", orderId: params.orderId });
    },
  };

  const staffJobsService: any = {};
  const notificationsService: any = {
    dispatchFulfillmentNotification: async (_tenant: any, input: any) => {
      sentNotifications.push(input);
      return { id: nextId("notif"), ...input };
    },
  };
  const analyticsService: any = { captureDomainEvent: () => {} };
  const mpesaPaymentService: any = {};

  const fulfillmentsService = new FulfillmentsService(
    prismaService,
    {} as any,
    ordersService,
    staffJobsService,
    notificationsService,
    analyticsService,
  );
  const fleetService = new DeliveryFleetService(prismaService);
  const runsService = new DeliveryRunsService(
    prismaService,
    ordersService,
    fulfillmentsService,
    notificationsService,
    mpesaPaymentService,
  );
  const carriersService = new DeliveryCarriersService(
    prismaService,
    ordersService,
    fulfillmentsService,
    notificationsService,
  );

  return {
    fulfillments,
    fulfillmentSettings,
    orders,
    shipments,
    deliveryAttempts,
    deliveryProofs,
    stockActions,
    sentNotifications,
    auditLogs,
    fulfillmentsService,
    fleetService,
    runsService,
    carriersService,
  };
}

describe("Delivery Security Utilities & RBAC Matrix", () => {
  it("encrypts/decrypts carrier secrets and verifies HMAC signatures securely", () => {
    const secret = "carrier_api_key_super_secret_9012";
    const encrypted = encryptCarrierSecret(secret);
    assert.ok(encrypted.startsWith("v1:"));
    assert.notEqual(encrypted, secret);
    assert.equal(decryptCarrierSecret(encrypted), secret);
    assert.equal(maskSecretTail(secret), "****9012");

    const webhookSecret = "whsec_abcdef123456";
    const body = JSON.stringify({ eventId: "evt_1", status: "DELIVERED" });
    const sig = computeCarrierWebhookSignature(webhookSecret, body);
    assert.equal(
      verifyCarrierWebhookSignature(webhookSecret, body, `sha256=${sig}`),
      true,
    );
    assert.equal(
      verifyCarrierWebhookSignature(webhookSecret, body, "sha256=" + "0".repeat(64)),
      false,
    );
    assert.equal(verifyCarrierWebhookSignature(webhookSecret, body, undefined), false);
  });

  it("blocks private/non-HTTPS SSRF carrier URLs and verifies OTP/tracking hashes", () => {
    assert.equal(
      validateCarrierEndpointUrl("https://api.dhl.com/v1/shipments"),
      "https://api.dhl.com/v1/shipments",
    );
    assert.throws(() => validateCarrierEndpointUrl("http://api.dhl.com/v1"));
    assert.throws(() => validateCarrierEndpointUrl("https://localhost:3000/hook"));
    assert.throws(() => validateCarrierEndpointUrl("https://127.0.0.1/hook"));
    assert.throws(() => validateCarrierEndpointUrl("https://169.254.169.254/latest"));
    assert.throws(() => validateCarrierEndpointUrl("https://10.0.2.15/internal"));

    const otp = generateNumericOtp(6);
    assert.match(otp, /^\d{6}$/);
    const otpHash = hashDeliveryOtp("ful_1", otp);
    assert.equal(verifyDeliveryOtpHash("ful_1", otp, otpHash), true);
    assert.equal(verifyDeliveryOtpHash("ful_1", "000000", otpHash), false);
    assert.equal(verifyDeliveryOtpHash("ful_2", otp, otpHash), false);

    const token = generateTrackingToken();
    const tokenHash = hashTrackingToken(token);
    assert.equal(verifyTrackingToken(token, tokenHash), true);
    assert.equal(verifyTrackingToken("wrong-token", tokenHash), false);
  });

  it("enforces delivery RBAC permissions across roles", () => {
    assert.equal(
      hasOrganizationPermission("admin", { deliveryCarrier: ["create"] }),
      true,
    );
    assert.equal(
      hasOrganizationPermission("member", { deliveryCarrier: ["create"] }),
      false,
    );
    assert.equal(
      hasOrganizationPermission("member", { deliveryRun: ["reconcile"] }),
      false,
    );
    assert.equal(
      hasOrganizationPermission("manager", {
        deliveryRun: ["dispatch", "reconcile"],
      }),
      true,
    );
    assert.equal(
      hasOrganizationPermission("member", {
        fulfillment: ["recordAttempt", "recordPod"],
      }),
      true,
    );
    assert.equal(
      hasOrganizationPermission("viewer", { deliveryRun: ["dispatch"] }),
      false,
    );
  });
});

describe("Fleet, Dispatch Runs, COD Settlement, POD, Retries & Public Tracking", () => {
  it("enforces vehicle capacity, dispatches runs, settles COD, and completes on POD", async () => {
    const h = createInMemoryDeliveryHarness();
    const tenant = createTestTenant();

    const vehicle = await OrganizationContext.run("org_1", () =>
      h.fleetService.createVehicle(tenant, {
        code: "BIKE-01",
        name: "Boda Rider 1",
        vehicleType: VehicleType.MOTORCYCLE,
        maxParcels: 2,
        maxWeightGrams: 5000,
        homeLocationId: "loc_1",
      }),
    );
    assert.equal(vehicle.code, "BIKE-01");

    const run = await OrganizationContext.run("org_1", () =>
      h.runsService.createRun(tenant, {
        locationId: "loc_1",
        driverStaffId: "staff_rider_1",
        vehicleId: vehicle.id,
        fulfillmentIds: ["ful_1"],
      }),
    );
    assert.equal(run.stops.length, 1);

    // Adding ful_2 (2 parcels) would push total to 4 > maxParcels(2)
    await assert.rejects(
      () =>
        OrganizationContext.run("org_1", () =>
          h.runsService.addStops(tenant, run.id, {
            stops: [{ fulfillmentId: "ful_2" }],
          }),
        ),
      BadRequestException,
    );

    // Expand vehicle capacity, add COD stop ful_2, then dispatch run
    await OrganizationContext.run("org_1", () =>
      h.fleetService.updateVehicle(tenant, vehicle.id, { maxParcels: 10 }),
    );
    const updatedRun = await OrganizationContext.run("org_1", () =>
      h.runsService.addStops(tenant, run.id, {
        stops: [{ fulfillmentId: "ful_2" }],
      }),
    );
    assert.equal(updatedRun.stops.length, 2);
    assert.equal(updatedRun.codExpectedTotalCents, 150000);

    const dispatched = await OrganizationContext.run("org_1", () =>
      h.runsService.dispatchRun(tenant, run.id, { issueOtp: true }),
    );
    assert.equal(dispatched.run.status, DeliveryRunStatus.DISPATCHED);
    assert.equal(dispatched.notificationsSent, 2);
    assert.ok(
      h.sentNotifications.some(
        (n) => n.fulfillmentId === "ful_1" && n.eventType === "DELIVERY_OTP_ISSUED",
      ),
    );
    assert.ok(
      h.stockActions.some((a) => a.action === "RESERVE" && a.orderId === "ord_2"),
    );

    // Cannot archive vehicle with active dispatched run
    await assert.rejects(
      () =>
        OrganizationContext.run("org_1", () =>
          h.fleetService.archiveVehicle(tenant, vehicle.id),
        ),
      ConflictException,
    );

    // Collect Cash COD for stop #2 (ful_2)
    const stop2 = dispatched.run.stops.find((s: any) => s.fulfillmentId === "ful_2");
    assert.ok(stop2, "Expected stop for ful_2");
    const codRes = await OrganizationContext.run("org_1", () =>
      h.runsService.recordStopCodCollection(tenant, run.id, stop2.id, {
        method: "CASH",
        amountCents: 150000,
        cashTenderedCents: 150000,
      }),
    );
    assert.equal(codRes.mode, "CASH_RECORDED");
    assert.equal(h.fulfillments.get("ful_2").codStatus, CodStatus.COLLECTED);

    // Complete POD for ful_1 via issued OTP and verify wrong OTP fails first
    const otpNotif = h.sentNotifications.find(
      (n) => n.fulfillmentId === "ful_1" && n.otpCode,
    );
    await assert.rejects(
      () =>
        OrganizationContext.run("org_1", () =>
          h.fulfillmentsService.recordProofOfDelivery(tenant, "ful_1", {
            method: DeliveryPodMethod.OTP,
            otpCode: "000000",
          }),
        ),
      BadRequestException,
    );
    assert.equal(h.fulfillments.get("ful_1").podOtpAttemptCount, 1);

    const pod1 = await OrganizationContext.run("org_1", () =>
      h.fulfillmentsService.recordProofOfDelivery(tenant, "ful_1", {
        method: DeliveryPodMethod.OTP,
        otpCode: otpNotif.otpCode,
        recipientName: "Jane Wanjiku",
      }),
    );
    assert.equal(pod1.fulfillment.deliveryStage, DeliveryStage.DELIVERED);
    assert.equal(pod1.fulfillment.status, FulfillmentStatus.COMPLETED);

    // Signature required for ful_2
    await assert.rejects(
      () =>
        OrganizationContext.run("org_1", () =>
          h.fulfillmentsService.recordProofOfDelivery(tenant, "ful_2", {
            recipientName: "Jane",
          }),
        ),
      BadRequestException,
    );

    const pod2 = await OrganizationContext.run("org_1", () =>
      h.fulfillmentsService.recordProofOfDelivery(tenant, "ful_2", {
        method: DeliveryPodMethod.SIGNATURE,
        signatureStoredObjectId: "obj_sig_1",
        recipientName: "Jane Wanjiku",
      }),
    );
    assert.equal(pod2.fulfillment.status, FulfillmentStatus.COMPLETED);

    // Because COD was collected, run transitions to AWAITING_SETTLEMENT until reconciled
    const preSettleRun = await OrganizationContext.run("org_1", () =>
      h.runsService.getRun(tenant, run.id),
    );
    assert.equal(preSettleRun.status, DeliveryRunStatus.AWAITING_SETTLEMENT);

    const settled = await OrganizationContext.run("org_1", () =>
      h.runsService.reconcileRunCod(tenant, run.id, {
        reconciledCents: 149000,
        notes: "Short 10 KES coin change",
      }),
    );
    assert.equal(settled.status, DeliveryRunStatus.COMPLETED);
    assert.equal(settled.codReconciledCents, 149000);
    const reconcileAudit = h.auditLogs.find(
      (a) => a.action === "delivery.run.cod_reconciled",
    );
    assert.equal(reconcileAudit.metadata.varianceCents, -1000);
  });

  it("handles failed attempts, auto-reschedule, return stock release, and masked public tracking", async () => {
    const h = createInMemoryDeliveryHarness();
    const tenant = createTestTenant();

    // Require phoneLast4 in org settings
    await OrganizationContext.run("org_1", () =>
      h.fulfillmentsService.updateSettings(tenant, {
        publicTrackingRequirePhoneLast4: true,
        autoRescheduleFailedDeliveries: true,
      }),
    );

    const fail1 = await OrganizationContext.run("org_1", () =>
      h.fulfillmentsService.recordFailedAttempt(tenant, "ful_1", {
        failureReason: DeliveryFailureReason.NO_ANSWER,
        notes: "Phone unanswered",
        photoStoredObjectId: "obj_photo_1",
      }),
    );
    assert.equal(fail1.attempt.attemptNumber, 1);
    assert.equal(fail1.attempt.outcome, DeliveryAttemptOutcome.FAILED);
    assert.equal(fail1.fulfillment.deliveryStage, DeliveryStage.RESCHEDULED);

    // Public tracking rejects without phoneLast4, succeeds with matching 9876, and hides PII
    await assert.rejects(
      () => h.fulfillmentsService.getPublicTracking("TRK-TEST01", {}),
      UnauthorizedException,
    );
    const tracking = await h.fulfillmentsService.getPublicTracking("TRK-TEST01", {
      phoneLast4: "9876",
    });
    assert.equal(tracking.destinationCity, "Nairobi");
    assert.equal(tracking.attemptCount, 1);
    assert.equal((tracking as any).deliveryAddressLine1, undefined);

    // Returning releases reserved stock
    const returned = await OrganizationContext.run("org_1", () =>
      h.fulfillmentsService.markReturned(tenant, "ful_1", "Customer cancelled"),
    );
    assert.equal(returned.deliveryStage, DeliveryStage.RETURNED);
    assert.equal(returned.status, FulfillmentStatus.CANCELLED);
    assert.equal(returned.stockReserved, false);
    assert.ok(
      h.stockActions.some((a) => a.action === "RELEASE" && a.orderId === "ord_1"),
    );
  });
});

describe("Third-Party Carriers, Manual Fallback & Signed Webhooks", () => {
  it("encrypts carrier credentials, falls back to manual on API failure, and verifies signed webhooks idempotently", async () => {
    const h = createInMemoryDeliveryHarness();
    const tenant = createTestTenant();

    const created = await OrganizationContext.run("org_1", () =>
      h.carriersService.createCarrier(tenant, {
        code: "GLOVO-KE",
        name: "Glovo Express",
        providerType: CarrierProviderType.GLOVO,
        isDefault: true,
        outboundDispatchUrl: "https://api.glovoapp.example.com/v1/dispatch",
        trackingUrlTemplate: "https://track.glovoapp.example.com/{trackingNumber}",
        apiCredentials: "glovo_secret_token_7788",
      }),
    );
    assert.ok(created.webhookSigningSecret);
    assert.equal((created.carrier as any).apiCredentialsEncrypted, undefined);
    assert.equal(created.carrier.apiCredentialHint, "****7788");

    // Simulate failed external carrier API call -> automatic MANUAL fallback
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: "Upstream timeout" }), { status: 503 });

    try {
      const shipmentRes = await OrganizationContext.run("org_1", () =>
        h.carriersService.createShipment(tenant, {
          fulfillmentId: "ful_1",
          carrierId: created.carrier.id,
          mode: ThirdPartyShipmentMode.API_DISPATCH,
          trackingNumber: "GLV-99001",
          fallbackToManualOnFailure: true,
        }),
      );
      assert.equal(shipmentRes.fallbackUsed, true);
      assert.equal(shipmentRes.shipment.mode, ThirdPartyShipmentMode.MANUAL);
      assert.equal(
        shipmentRes.shipment.trackingUrl,
        "https://track.glovoapp.example.com/GLV-99001",
      );
    } finally {
      globalThis.fetch = origFetch;
    }

    // Inbound webhook rejects bad signature with 401
    const webhookPayload = {
      eventId: "evt_glv_delivered_1",
      eventType: "shipment.delivered",
      status: "DELIVERED",
      trackingNumber: "GLV-99001",
      recipientName: "Jane Wanjiku",
    };
    const rawBody = JSON.stringify(webhookPayload);

    await assert.rejects(
      () =>
        h.carriersService.handleCarrierWebhook(
          created.carrier.webhookToken,
          rawBody,
          "sha256=" + "f".repeat(64),
          webhookPayload,
        ),
      UnauthorizedException,
    );

    // Valid HMAC signature updates shipment, marks fulfillment DELIVERED, deducts stock
    const validSig = computeCarrierWebhookSignature(
      created.webhookSigningSecret,
      rawBody,
    );
    const whResult = await h.carriersService.handleCarrierWebhook(
      created.carrier.webhookToken,
      rawBody,
      `sha256=${validSig}`,
      webhookPayload,
    );
    assert.equal(whResult.duplicate, false);
    assert.equal((whResult as any).mappedStatus, ThirdPartyShipmentStatus.DELIVERED);
    assert.equal(h.fulfillments.get("ful_1").status, FulfillmentStatus.COMPLETED);
    assert.equal(
      h.fulfillments.get("ful_1").deliveryStage,
      DeliveryStage.DELIVERED,
    );
    assert.ok(
      h.stockActions.some((a) => a.action === "DEDUCT" && a.orderId === "ord_1"),
    );

    // Replay of the same externalEventId is ignored safely (idempotent)
    const replay = await h.carriersService.handleCarrierWebhook(
      created.carrier.webhookToken,
      rawBody,
      `sha256=${validSig}`,
      webhookPayload,
    );
    assert.equal(replay.duplicate, true);
  });
});
