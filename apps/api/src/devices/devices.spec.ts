import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Body, Controller, ForbiddenException, Get, Inject, Module, Post } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import { withOrganizationIsolation, type PrismaClient } from "@scace/db";
import { auth } from "../auth/auth.config.js";
import { OAuthClientsService } from "../auth/oauth-clients.service.js";
import { OAuthProviderService } from "../auth/oauth-provider.service.js";
import { PatService } from "../auth/pat.service.js";
import { getResolvedPermissionsForRole } from "../auth/permissions.js";
import { UnifiedAuthGuard } from "../auth/unified-auth.guard.js";
import { PrismaService } from "../database/prisma.service.js";
import { EnterpriseExceptionFilter } from "../observability/enterprise-exception.filter.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { SentryService } from "../observability/sentry.service.js";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { RedisService } from "../redis/redis.service.js";
import { DevicesController } from "./devices.controller.js";
import { DevicesService } from "./devices.service.js";

@Controller("api/v1/device-probe")
@RequireActiveOrganization()
class DeviceOpsProbeController {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  @Post("pos-checkout")
  @RequiredOrgPermissions({ order: ["create"] })
  async simulatePosCheckout(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: { locationId: string; totalCents?: number },
  ) {
    if (tenant.deviceLocationId && body.locationId !== tenant.deviceLocationId) {
      throw new ForbiddenException(
        "This device is initialized to a different branch location.",
      );
    }

    const audit = await this.prismaService.scoped.auditLog.create({
      data: {
        organizationId: tenant.organizationId,
        actorUserId: tenant.userId,
        action: "pos.checkout.completed",
        resourceType: "Order",
        resourceId: "ord_probe_1",
        metadata: {
          locationId: body.locationId,
          totalCents: body.totalCents ?? 2500,
        },
      },
    });

    return {
      ok: true,
      operator: {
        userId: tenant.userId,
        memberId: tenant.memberId,
        role: tenant.role,
        checkedInStaffId: tenant.checkedInStaffId,
        checkInSessionId: tenant.checkInSessionId,
      },
      device: {
        deviceId: tenant.deviceId,
        deviceLocationId: tenant.deviceLocationId,
      },
      audit,
    };
  }

  @Post("billing-settings")
  @RequiredOrgPermissions({ billing: ["manage"] })
  simulateAdminBillingAction(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return { ok: true, userId: tenant.userId };
  }

  @Get("context")
  @RequiredOrgPermissions({ item: ["read"] })
  getEffectiveContext(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return tenant;
  }
}

function createInMemoryDeviceStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const organizations = new Map<string, any>([
    ["org_1", { id: "org_1", name: "Roastery Co", slug: "roastery-co", logo: null }],
  ]);

  const locations = new Map<string, any>([
    [
      "loc_nairobi",
      {
        id: "loc_nairobi",
        organizationId: "org_1",
        code: "NBO-01",
        name: "Nairobi Flagship Branch",
        type: "RETAIL",
        status: "ACTIVE",
      },
    ],
    [
      "loc_mombasa",
      {
        id: "loc_mombasa",
        organizationId: "org_1",
        code: "MBA-01",
        name: "Mombasa Branch",
        type: "RETAIL",
        status: "ACTIVE",
      },
    ],
    [
      "loc_archived",
      {
        id: "loc_archived",
        organizationId: "org_1",
        code: "OLD-01",
        name: "Closed Kiosk",
        type: "RETAIL",
        status: "ARCHIVED",
      },
    ],
  ]);

  const workCenters = new Map<string, any>([
    [
      "wc_roaster",
      {
        id: "wc_roaster",
        organizationId: "org_1",
        locationId: "loc_nairobi",
        code: "ROAST-1",
        name: "Roaster Line 1",
        status: "ACTIVE",
      },
    ],
    [
      "wc_mombasa",
      {
        id: "wc_mombasa",
        organizationId: "org_1",
        locationId: "loc_mombasa",
        code: "PACK-MBA",
        name: "Mombasa Packing",
        status: "ACTIVE",
      },
    ],
  ]);

  const users = new Map<string, any>([
    [
      "user_admin",
      {
        id: "user_admin",
        email: "admin@roastery.test",
        name: "Branch Admin",
        emailVerified: true,
        platformRole: "USER",
      },
    ],
    [
      "user_cashier",
      {
        id: "user_cashier",
        email: "cashier@roastery.test",
        name: "Jane Cashier",
        emailVerified: true,
        platformRole: "USER",
      },
    ],
    [
      "user_viewer",
      {
        id: "user_viewer",
        email: "viewer@roastery.test",
        name: "Bob Viewer",
        emailVerified: true,
        platformRole: "USER",
      },
    ],
    [
      "user_mombasa",
      {
        id: "user_mombasa",
        email: "mombasa@roastery.test",
        name: "Ali Mombasa",
        emailVerified: true,
        platformRole: "USER",
      },
    ],
  ]);

  const members = new Map<string, any>([
    [
      "mem_admin",
      {
        id: "mem_admin",
        organizationId: "org_1",
        userId: "user_admin",
        role: "admin",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ],
    [
      "mem_cashier",
      {
        id: "mem_cashier",
        organizationId: "org_1",
        userId: "user_cashier",
        role: "member",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ],
    [
      "mem_viewer",
      {
        id: "mem_viewer",
        organizationId: "org_1",
        userId: "user_viewer",
        role: "viewer",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ],
    [
      "mem_mombasa",
      {
        id: "mem_mombasa",
        organizationId: "org_1",
        userId: "user_mombasa",
        role: "member",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ],
  ]);

  const sessions = new Map<string, any>([
    [
      "sess_admin_token",
      {
        id: "sess_admin",
        token: "sess_admin_token",
        userId: "user_admin",
        activeOrganizationId: "org_1",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    ],
    [
      "sess_cashier_token",
      {
        id: "sess_cashier",
        token: "sess_cashier_token",
        userId: "user_cashier",
        activeOrganizationId: "org_1",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    ],
    [
      "sess_viewer_token",
      {
        id: "sess_viewer",
        token: "sess_viewer_token",
        userId: "user_viewer",
        activeOrganizationId: "org_1",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    ],
  ]);

  const staffProfiles = new Map<string, any>([
    [
      "staff_admin",
      {
        id: "staff_admin",
        organizationId: "org_1",
        memberId: "mem_admin",
        locationId: "loc_nairobi",
        employeeCode: "EMP-001",
        displayName: "Branch Admin",
        jobTitle: "Operations Admin",
        status: "ACTIVE",
      },
    ],
    [
      "staff_cashier",
      {
        id: "staff_cashier",
        organizationId: "org_1",
        memberId: "mem_cashier",
        locationId: "loc_nairobi",
        employeeCode: "EMP-002",
        displayName: "Jane Cashier",
        jobTitle: "POS Cashier",
        status: "ACTIVE",
      },
    ],
    [
      "staff_viewer",
      {
        id: "staff_viewer",
        organizationId: "org_1",
        memberId: "mem_viewer",
        locationId: "loc_nairobi",
        employeeCode: "EMP-003",
        displayName: "Bob Viewer",
        jobTitle: "Trainee",
        status: "ACTIVE",
      },
    ],
    [
      "staff_mombasa",
      {
        id: "staff_mombasa",
        organizationId: "org_1",
        memberId: "mem_mombasa",
        locationId: "loc_mombasa",
        employeeCode: "EMP-004",
        displayName: "Ali Mombasa",
        jobTitle: "Mombasa Clerk",
        status: "ACTIVE",
      },
    ],
  ]);

  const registeredDevices = new Map<string, any>();
  const deviceSetupTokens = new Map<string, any>();
  const staffDeviceCredentials = new Map<string, any>();
  const deviceCheckInSessions = new Map<string, any>();
  const oAuthRefreshTokens = new Map<string, any>();
  const auditLogs: any[] = [];

  const matchWhere = (row: any, where: any): boolean => {
    if (!where) return true;
    if (Array.isArray(where.AND)) {
      if (!where.AND.every((sub: any) => matchWhere(row, sub))) return false;
    }
    if (Array.isArray(where.OR)) {
      if (!where.OR.some((sub: any) => matchWhere(row, sub))) return false;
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
      if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
        const cond = v as Record<string, any>;
        if ("not" in cond) {
          if (row[k] === cond.not) return false;
        }
        if ("in" in cond && Array.isArray(cond.in)) {
          if (!cond.in.includes(row[k])) return false;
        }
        if ("gt" in cond) {
          if (!(row[k] > cond.gt)) return false;
        }
        if ("contains" in cond) {
          const hay = String(row[k] ?? "");
          const needle = String(cond.contains ?? "");
          if (cond.mode === "insensitive") {
            if (!hay.toLowerCase().includes(needle.toLowerCase())) return false;
          } else if (!hay.includes(needle)) {
            return false;
          }
        }
        continue;
      }
      if (row[k] !== v) return false;
    }
    return true;
  };

  const attachRelations = (table: string, row: any) => {
    if (!row) return null;
    const copy = { ...row };
    if (table === "registeredDevice") {
      copy.location = copy.locationId ? (locations.get(copy.locationId) ?? null) : null;
      copy.workCenter = copy.workCenterId
        ? (workCenters.get(copy.workCenterId) ?? null)
        : null;
      copy.checkInSessions = Array.from(deviceCheckInSessions.values())
        .filter((s) => s.deviceId === copy.id && s.status === "ACTIVE")
        .sort((a, b) => b.checkedInAt.getTime() - a.checkedInAt.getTime())
        .map((s) => attachRelations("deviceCheckInSession", s));
    }
    if (table === "deviceSetupToken") {
      const dev = registeredDevices.get(copy.deviceId);
      copy.device = dev ? attachRelations("registeredDevice", dev) : null;
    }
    if (table === "staffProfile") {
      const m = copy.memberId ? (members.get(copy.memberId) ?? null) : null;
      copy.member = m ? attachRelations("member", m) : null;
    }
    if (table === "member") {
      copy.user = users.get(copy.userId) ?? null;
      copy.organization = organizations.get(copy.organizationId) ?? null;
    }
    if (table === "deviceCheckInSession") {
      const dev = registeredDevices.get(copy.deviceId);
      const st = staffProfiles.get(copy.staffId);
      copy.device = dev ? { ...dev } : null;
      copy.staff = st ? attachRelations("staffProfile", st) : null;
      copy.location = copy.locationId ? (locations.get(copy.locationId) ?? null) : null;
    }
    if (table === "session") {
      copy.user = users.get(copy.userId) ?? null;
    }
    return copy;
  };

  const makeMapDelegate = (table: string, map: Map<string, any>) => ({
    findUnique: async ({ where }: any) => {
      for (const row of map.values()) {
        if (matchWhere(row, where)) return attachRelations(table, row);
      }
      return null;
    },
    findFirst: async ({ where }: any) => {
      for (const row of map.values()) {
        if (matchWhere(row, where)) return attachRelations(table, row);
      }
      return null;
    },
    findMany: async ({ where, take, cursor, skip }: any = {}) => {
      let rows = Array.from(map.values()).filter((row) => matchWhere(row, where));
      if (cursor?.id) {
        const idx = rows.findIndex((r) => r.id === cursor.id);
        if (idx >= 0) {
          rows = rows.slice(idx + (skip ?? 0));
        }
      }
      if (typeof take === "number") {
        rows = rows.slice(0, take);
      }
      return rows.map((row) => attachRelations(table, row));
    },
    create: async ({ data }: any) => {
      const id = data.id ?? nextId(table);
      const now = new Date();
      const record = {
        createdAt: now,
        updatedAt: now,
        ...(table === "deviceSetupToken"
          ? { consumedAt: null, revokedAt: null, consumedByIdentifier: null }
          : {}),
        ...(table === "registeredDevice"
          ? {
              lastSeenAt: null,
              revokedAt: null,
              initializedAt: null,
              credentialPrefix: null,
              credentialHash: null,
            }
          : {}),
        ...(table === "deviceCheckInSession"
          ? { checkedOutAt: null, checkedOutByUserId: null, checkOutReason: null }
          : {}),
        ...data,
        id,
      };
      map.set(id, record);
      return attachRelations(table, record);
    },
    update: async ({ where, data }: any) => {
      for (const [id, row] of map.entries()) {
        if (matchWhere(row, where)) {
          const updated = { ...row, ...data, updatedAt: new Date() };
          map.set(id, updated);
          return attachRelations(table, updated);
        }
      }
      throw new Error(`Not found in ${table}`);
    },
    upsert: async ({ where, create, update }: any) => {
      for (const [id, row] of map.entries()) {
        if (matchWhere(row, where)) {
          const updated = { ...row, ...update, updatedAt: new Date() };
          map.set(id, updated);
          return attachRelations(table, updated);
        }
      }
      const id = create.id ?? nextId(table);
      const now = new Date();
      const record = { createdAt: now, updatedAt: now, ...create, id };
      map.set(id, record);
      return attachRelations(table, record);
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const [id, row] of map.entries()) {
        if (matchWhere(row, where)) {
          map.set(id, { ...row, ...data, updatedAt: new Date() });
          count++;
        }
      }
      return { count };
    },
  });

  const rawClient: any = {
    organization: makeMapDelegate("organization", organizations),
    location: makeMapDelegate("location", locations),
    workCenter: makeMapDelegate("workCenter", workCenters),
    user: makeMapDelegate("user", users),
    member: makeMapDelegate("member", members),
    session: makeMapDelegate("session", sessions),
    staffProfile: makeMapDelegate("staffProfile", staffProfiles),
    registeredDevice: makeMapDelegate("registeredDevice", registeredDevices),
    deviceSetupToken: makeMapDelegate("deviceSetupToken", deviceSetupTokens),
    staffDeviceCredential: makeMapDelegate("staffDeviceCredential", staffDeviceCredentials),
    deviceCheckInSession: makeMapDelegate("deviceCheckInSession", deviceCheckInSessions),
    oAuthRefreshToken: makeMapDelegate("oAuthRefreshToken", oAuthRefreshTokens),
    auditLog: {
      findMany: async ({ where, take }: any = {}) => {
        let rows = auditLogs.filter((r) => matchWhere(r, where)).slice().reverse();
        if (typeof take === "number") rows = rows.slice(0, take);
        return rows;
      },
      create: async ({ data }: any) => {
        if (data.actorUserId !== null && data.actorUserId !== undefined) {
          if (!users.has(data.actorUserId)) {
            const fkErr = new Error("Foreign key constraint failed on audit_log_actorUserId_fkey") as Error & {
              code?: string;
            };
            fkErr.code = "P2003";
            throw fkErr;
          }
        }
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

  return { rawClient, scopedClient, auditLogs };
}

const activeStore = createInMemoryDeviceStore();
const activeRedisMap = new Map<string, string>();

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
  controllers: [DevicesController, DeviceOpsProbeController],
  providers: [
    DevicesService,
    {
      provide: PatService,
      useValue: {
        verifyToken: async (token: string) => {
          if (token === "scace_pat_limited_admin") {
            return {
              tokenId: "pat_limited_1",
              userId: "user_admin",
              organizationId: "org_1",
              scopes: ["device:read", "device:checkIn"],
            };
          }
          if (token === "scace_pat_read_only_cashier") {
            return {
              tokenId: "pat_limited_2",
              userId: "user_cashier",
              organizationId: "org_1",
              scopes: ["device:read"],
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
class DevicesTestModule {}

describe("Branch Devices, Initialization & User Check-In Pipeline", () => {
  let app: NestFastifyApplication;

  before(async () => {
    app = await NestFactory.create<NestFastifyApplication>(
      DevicesTestModule,
      new FastifyAdapter({ ignoreTrailingSlash: true, logger: false }),
      { bodyParser: false, logger: false },
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  it("configures RBAC permissions for device actions across organization roles", () => {
    const adminPerms = getResolvedPermissionsForRole("admin");
    assert.ok(adminPerms.device.includes("create"));
    assert.ok(adminPerms.device.includes("manageCheckIns"));
    assert.ok(adminPerms.device.includes("revoke"));

    const memberPerms = getResolvedPermissionsForRole("member");
    assert.deepEqual(memberPerms.device.sort(), ["checkIn", "read", "revoke"].sort());

    const viewerPerms = getResolvedPermissionsForRole("viewer");
    assert.deepEqual(viewerPerms.device, ["read"]);
  });

  it("validates branch/work-center constraints on creation, initializes via one-time setup code, and rejects replay", async () => {
    // Reject archived branch
    const archivedRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Archived POS",
        deviceType: "POS_TERMINAL",
        locationId: "loc_archived",
      },
    });
    assert.equal(archivedRes.statusCode, 400);

    // Reject work center belonging to a different branch
    const mismatchWcRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Mismatched Production App",
        deviceType: "PRODUCTION_KIOSK",
        locationId: "loc_nairobi",
        workCenterId: "wc_mombasa",
      },
    });
    assert.equal(mismatchWcRes.statusCode, 400);

    // Create POS terminal bound to Nairobi branch
    const createPosRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Nairobi Counter 1",
        deviceCode: "POS-NBO-01",
        deviceType: "POS_TERMINAL",
        locationId: "loc_nairobi",
        allowedScopes: ["order:create", "order:read", "item:read"],
        requireUserCheckIn: true,
        restrictToBranchStaff: true,
      },
    });
    assert.equal(createPosRes.statusCode, 201);
    const createdPos = createPosRes.json();
    assert.equal(createdPos.device.status, "PENDING_INITIALIZATION");
    assert.equal(createdPos.device.locationId, "loc_nairobi");
    assert.equal("credentialHash" in createdPos.device, false);
    assert.ok(createdPos.setupCode);
    assert.ok(createdPos.setupToken.startsWith("scace_dsetup_"));

    // Create Production App bound to Nairobi + Roaster Line 1
    const createProdRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Roaster Tablet 1",
        deviceType: "PRODUCTION_KIOSK",
        locationId: "loc_nairobi",
        workCenterId: "wc_roaster",
        requireUserCheckIn: true,
      },
    });
    assert.equal(createProdRes.statusCode, 201);
    assert.equal(createProdRes.json().device.workCenterId, "wc_roaster");

    // Initialize POS terminal publicly using setupCode
    const initRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices/initialize",
      payload: {
        setupCode: createdPos.setupCode,
        deviceIdentifier: "hw-pos-nbo-001",
        appVersion: "2.4.0",
      },
    });
    assert.equal(initRes.statusCode, 201);
    const initialized = initRes.json();
    assert.equal(initialized.device.status, "ACTIVE");
    assert.equal(initialized.branch.id, "loc_nairobi");
    assert.ok(initialized.credential.startsWith("scace_dev_"));
    assert.equal("credentialHash" in initialized.device, false);

    // Replay of the consumed setup code or token must fail (409)
    const replayRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices/initialize",
      payload: {
        setupToken: createdPos.setupToken,
        deviceIdentifier: "hw-attacker-999",
      },
    });
    assert.equal(replayRes.statusCode, 409);

    // Operational route before check-in must return 403 DEVICE_CHECKIN_REQUIRED
    const noCheckInRes = await app.inject({
      method: "POST",
      url: "/api/v1/device-probe/pos-checkout",
      headers: { authorization: `Bearer ${initialized.credential}` },
      payload: { locationId: "loc_nairobi", totalCents: 1800 },
    });
    assert.equal(noCheckInRes.statusCode, 403);
    assert.equal(noCheckInRes.json().code, "DEVICE_CHECKIN_REQUIRED");

    // Unchecked-in device CAN read /api/v1/devices/current
    const currentBeforeRes = await app.inject({
      method: "GET",
      url: "/api/v1/devices/current",
      headers: { authorization: `Bearer ${initialized.credential}` },
    });
    assert.equal(currentBeforeRes.statusCode, 200);
    assert.equal(currentBeforeRes.json().isUserCheckedIn, false);
    assert.equal(currentBeforeRes.json().branch.id, "loc_nairobi");
  });

  it("enforces staff PIN/badge setup, check-in attribution, operator RBAC & scope ceiling, branch isolation, lockout, and force-checkout", async () => {
    // 1. Register & initialize a second POS device for this test
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Nairobi Counter 2",
        deviceCode: "POS-NBO-02",
        deviceType: "POS_TERMINAL",
        locationId: "loc_nairobi",
        allowedScopes: ["order:create", "order:read", "item:read"],
        requireUserCheckIn: true,
        restrictToBranchStaff: true,
      },
    });
    assert.equal(createRes.statusCode, 201);
    const { setupToken, device } = createRes.json();

    const initRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices/initialize",
      payload: {
        setupToken,
        deviceIdentifier: "hw-pos-nbo-002",
      },
    });
    assert.equal(initRes.statusCode, 201);
    const deviceCredential = initRes.json().credential as string;

    // 2. Cashier sets own PIN & admin assigns badge + PIN to other staff
    const cashierPinRes = await app.inject({
      method: "PUT",
      url: "/api/v1/devices/staff/staff_cashier/credential",
      headers: { authorization: "Bearer sess_cashier_token" },
      payload: { pin: "4821", badgeCode: "NFC-CASHIER-01" },
    });
    assert.equal(cashierPinRes.statusCode, 200);
    assert.equal(cashierPinRes.json().hasPin, true);
    assert.equal(cashierPinRes.json().hasBadge, true);
    assert.equal(cashierPinRes.json().badgeCodeLast4, "R-01");

    // Viewer cannot modify another user's PIN
    const viewerTamperRes = await app.inject({
      method: "PUT",
      url: "/api/v1/devices/staff/staff_cashier/credential",
      headers: { authorization: "Bearer sess_viewer_token" },
      payload: { pin: "9999" },
    });
    assert.equal(viewerTamperRes.statusCode, 403);

    // Duplicate org PIN must be rejected
    const dupPinRes = await app.inject({
      method: "PUT",
      url: "/api/v1/devices/staff/staff_admin/credential",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: { pin: "4821" },
    });
    assert.equal(dupPinRes.statusCode, 409);

    // Set unique PINs for viewer, admin, and mombasa staff
    for (const [staffId, pin, badgeCode] of [
      ["staff_admin", "1122", "NFC-ADMIN-01"],
      ["staff_viewer", "3344", "NFC-VIEWER-01"],
      ["staff_mombasa", "5566", "NFC-MBA-01"],
    ]) {
      const r = await app.inject({
        method: "PUT",
        url: `/api/v1/devices/staff/${staffId}/credential`,
        headers: { authorization: "Bearer sess_admin_token" },
        payload: { pin, badgeCode },
      });
      assert.equal(r.statusCode, 200);
    }

    // 3. Branch staff restriction rejects Mombasa staff checking into Nairobi POS
    const wrongBranchCheckIn = await app.inject({
      method: "POST",
      url: "/api/v1/devices/check-in",
      headers: { authorization: `Bearer ${deviceCredential}` },
      payload: { badgeCode: "NFC-MBA-01" },
    });
    assert.equal(wrongBranchCheckIn.statusCode, 403);

    // 4. PIN lockout after 5 bad attempts (with employeeCode)
    for (let i = 0; i < 4; i++) {
      const bad = await app.inject({
        method: "POST",
        url: "/api/v1/devices/check-in",
        headers: { authorization: `Bearer ${deviceCredential}` },
        payload: { employeeCode: "EMP-003", pin: "0000" },
      });
      assert.equal(bad.statusCode, 401);
    }
    const fifthBad = await app.inject({
      method: "POST",
      url: "/api/v1/devices/check-in",
      headers: { authorization: `Bearer ${deviceCredential}` },
      payload: { employeeCode: "EMP-003", pin: "0000" },
    });
    assert.equal(fifthBad.statusCode, 401);
    const lockedAttempt = await app.inject({
      method: "POST",
      url: "/api/v1/devices/check-in",
      headers: { authorization: `Bearer ${deviceCredential}` },
      payload: { employeeCode: "EMP-003", pin: "3344" },
    });
    assert.equal(lockedAttempt.statusCode, 403);

    // 5. Cashier checks in via PIN
    const checkInRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices/check-in",
      headers: { authorization: `Bearer ${deviceCredential}` },
      payload: { pin: "4821" },
    });
    assert.equal(checkInRes.statusCode, 201);
    const cashierSession = checkInRes.json();
    assert.equal(cashierSession.operator.userId, "user_cashier");
    assert.equal(cashierSession.operator.staffId, "staff_cashier");
    assert.ok(cashierSession.checkInToken.startsWith("scace_dchk_"));

    // 6. Execute POS checkout with device credential + checkInToken -> attributed to cashier + enriched AuditLog
    const checkoutRes = await app.inject({
      method: "POST",
      url: "/api/v1/device-probe/pos-checkout",
      headers: {
        authorization: `Bearer ${deviceCredential}`,
        "x-device-checkin-token": cashierSession.checkInToken,
      },
      payload: { locationId: "loc_nairobi", totalCents: 4200 },
    });
    assert.equal(checkoutRes.statusCode, 201);
    const checkout = checkoutRes.json();
    assert.equal(checkout.operator.userId, "user_cashier");
    assert.equal(checkout.operator.checkedInStaffId, "staff_cashier");
    assert.equal(checkout.device.deviceId, device.id);
    assert.equal(checkout.device.deviceLocationId, "loc_nairobi");
    assert.equal(checkout.audit.actorUserId, "user_cashier");
    assert.equal(checkout.audit.metadata.deviceId, device.id);
    assert.equal(checkout.audit.metadata.deviceLocationId, "loc_nairobi");
    assert.equal(checkout.audit.metadata.checkedInStaffId, "staff_cashier");
    assert.equal(checkout.audit.metadata.checkInSessionId, cashierSession.checkInSession.id);

    // Branch mismatch rejected (Mombasa locationId on Nairobi POS)
    const wrongLocCheckout = await app.inject({
      method: "POST",
      url: "/api/v1/device-probe/pos-checkout",
      headers: {
        authorization: `Bearer ${deviceCredential}`,
        "x-device-checkin-token": cashierSession.checkInToken,
      },
      payload: { locationId: "loc_mombasa", totalCents: 100 },
    });
    assert.equal(wrongLocCheckout.statusCode, 403);

    // 7. Operator switch via badge to admin -> old checkInToken is invalidated, new admin token hits device scope ceiling
    const switchRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices/check-in",
      headers: { authorization: `Bearer ${deviceCredential}` },
      payload: { badgeCode: "NFC-ADMIN-01" },
    });
    assert.equal(switchRes.statusCode, 201);
    const adminSession = switchRes.json();
    assert.equal(adminSession.operator.userId, "user_admin");

    // Previous cashier checkInToken must now fail with 401
    const staleTokenRes = await app.inject({
      method: "GET",
      url: "/api/v1/device-probe/context",
      headers: {
        authorization: `Bearer ${deviceCredential}`,
        "x-device-checkin-token": cashierSession.checkInToken,
      },
    });
    assert.equal(staleTokenRes.statusCode, 401);

    // Even as admin, billing:update is blocked because POS allowedScopes omits billing:update
    const scopeBlockedRes = await app.inject({
      method: "POST",
      url: "/api/v1/device-probe/billing-settings",
      headers: {
        authorization: `Bearer ${deviceCredential}`,
        "x-device-checkin-token": adminSession.checkInToken,
      },
    });
    assert.equal(scopeBlockedRes.statusCode, 403);

    // item:read IS in allowedScopes and allowed for admin
    const allowedContextRes = await app.inject({
      method: "GET",
      url: "/api/v1/device-probe/context",
      headers: {
        authorization: `Bearer ${deviceCredential}`,
        "x-device-checkin-token": adminSession.checkInToken,
      },
    });
    assert.equal(allowedContextRes.statusCode, 200);
    assert.equal(allowedContextRes.json().userId, "user_admin");

    // 8. Admin force check-out revokes active check-in session
    const forceRes = await app.inject({
      method: "POST",
      url: `/api/v1/devices/${device.id}/force-checkout`,
      headers: { authorization: "Bearer sess_admin_token" },
      payload: { reason: "Shift ended" },
    });
    assert.equal(forceRes.statusCode, 201);
    assert.equal(forceRes.json().revokedSessions, 1);

    const afterForceRes = await app.inject({
      method: "GET",
      url: "/api/v1/device-probe/context",
      headers: {
        authorization: `Bearer ${deviceCredential}`,
        "x-device-checkin-token": adminSession.checkInToken,
      },
    });
    assert.equal(afterForceRes.statusCode, 401);

    // 9. Activity timeline contains check-ins and enriched audits
    const activityRes = await app.inject({
      method: "GET",
      url: `/api/v1/devices/${device.id}/activity`,
      headers: { authorization: "Bearer sess_admin_token" },
    });
    assert.equal(activityRes.statusCode, 200);
    const activity = activityRes.json();
    assert.ok(activity.checkInSessions.length >= 2);
    assert.ok(
      activity.auditEvents.some((e: any) => e.action === "pos.checkout.completed"),
    );

    // 10. Revoking the device immediately rejects future device credential auth
    const revokeRes = await app.inject({
      method: "POST",
      url: `/api/v1/devices/${device.id}/revoke`,
      headers: { authorization: "Bearer sess_admin_token" },
      payload: { reason: "Hardware retired" },
    });
    assert.equal(revokeRes.statusCode, 201);
    assert.equal(revokeRes.json().status, "REVOKED");

    const afterRevokeRes = await app.inject({
      method: "GET",
      url: "/api/v1/devices/current",
      headers: { authorization: `Bearer ${deviceCredential}` },
    });
    assert.equal(afterRevokeRes.statusCode, 401);
  });

  it("enforces device:checkIn and device:manageCheckIns permissions and token scopes on staff credentials and remote check-in", async () => {
    // Setup active device for remote check-in scope test
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Scope Audit Terminal",
        deviceCode: "POS-SCOPE-01",
        deviceType: "POS_TERMINAL",
        locationId: "loc_nairobi",
        requireUserCheckIn: true,
        restrictToBranchStaff: false,
      },
    });
    assert.equal(createRes.statusCode, 201);
    const { device } = createRes.json();

    // Viewer cannot even set or modify their OWN PIN because viewer lacks device:checkIn
    const viewerSelfPinRes = await app.inject({
      method: "PUT",
      url: "/api/v1/devices/staff/staff_viewer/credential",
      headers: { authorization: "Bearer sess_viewer_token" },
      payload: { pin: "7788" },
    });
    assert.equal(viewerSelfPinRes.statusCode, 403);

    // Cashier with a read-only PAT lacking device:checkIn cannot update own PIN
    const readOnlyCashierPinRes = await app.inject({
      method: "PUT",
      url: "/api/v1/devices/staff/staff_cashier/credential",
      headers: { authorization: "Bearer scace_pat_read_only_cashier" },
      payload: { pin: "7799" },
    });
    assert.equal(readOnlyCashierPinRes.statusCode, 403);

    // Admin with a PAT that has device:checkIn but lacks device:manageCheckIns cannot update another staff's PIN
    const limitedAdminOtherPinRes = await app.inject({
      method: "PUT",
      url: "/api/v1/devices/staff/staff_cashier/credential",
      headers: { authorization: "Bearer scace_pat_limited_admin" },
      payload: { pin: "6655" },
    });
    assert.equal(limitedAdminOtherPinRes.statusCode, 403);

    // Admin with a PAT lacking device:manageCheckIns cannot perform remote check-in onto a specific deviceId
    const limitedAdminRemoteCheckIn = await app.inject({
      method: "POST",
      url: "/api/v1/devices/check-in",
      headers: { authorization: "Bearer scace_pat_limited_admin" },
      payload: { deviceId: device.id, badgeCode: "NFC-ADMIN-01" },
    });
    assert.equal(limitedAdminRemoteCheckIn.statusCode, 403);
  });

  it("authorizes POS and kiosk devices with flexible payloads (nulls, setupCredential, hardwareId, pasted setup tokens)", async () => {
    // 1. Register a test POS device
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Flexible POS Counter",
        deviceType: "POS_TERMINAL",
        locationId: "loc_nairobi",
      },
    });
    assert.equal(createRes.statusCode, 201);
    const { setupCode, setupToken, device } = createRes.json();

    // 2. Tauri POS style initialization payload containing nulls for omitted Option values
    const tauriStyleInit = await app.inject({
      method: "POST",
      url: "/api/v1/devices/initialize",
      payload: {
        setupToken: null,
        setupCode: setupCode,
        deviceIdentifier: "tauri:machine-uuid-abc",
        name: null,
        osVersion: "linux (x86_64)",
        appVersion: null,
      },
    });
    assert.equal(tauriStyleInit.statusCode, 201);
    assert.ok(tauriStyleInit.json().credential.startsWith("scace_dev_"));

    // 3. Register second device to test setupCredential single field
    const create2Res = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Kiosk Terminal",
        deviceType: "PRODUCTION_KIOSK",
        locationId: "loc_nairobi",
      },
    });
    assert.equal(create2Res.statusCode, 201);
    const kioskSetupToken = create2Res.json().setupToken;

    // Initialize with setupCredential containing token and hardwareId alias
    const kioskInit = await app.inject({
      method: "POST",
      url: "/api/v1/devices/initialize",
      payload: {
        setupCredential: kioskSetupToken,
        hardwareId: "kiosk-hw-9988",
      },
    });
    assert.equal(kioskInit.statusCode, 201);
    assert.ok(kioskInit.json().credential.startsWith("scace_dev_"));

    // 4. Register third device to test setup token pasted into setupCode field
    const create3Res = await app.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers: { authorization: "Bearer sess_admin_token" },
      payload: {
        name: "Pasted Token Terminal",
        deviceType: "POS_TERMINAL",
        locationId: "loc_nairobi",
      },
    });
    assert.equal(create3Res.statusCode, 201);
    const pastedToken = create3Res.json().setupToken;

    const crossOverInit = await app.inject({
      method: "POST",
      url: "/api/v1/devices/initialize",
      payload: {
        setupCode: pastedToken,
        deviceIdentifier: "tauri:machine-pasted",
      },
    });
    assert.equal(crossOverInit.statusCode, 201);
    assert.ok(crossOverInit.json().credential.startsWith("scace_dev_"));
  });
});
