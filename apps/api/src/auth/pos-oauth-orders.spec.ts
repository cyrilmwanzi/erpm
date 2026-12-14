import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, describe, it } from "node:test";
import { CustomerPaymentStatus, OrderChannel, OrderStatus, StockMovementType } from "@scace/db";
import { hashPinSecret } from "./crypto.utils.js";
import { OAuthProviderService } from "./oauth-provider.service.js";
import { InvoicesPaymentsService } from "../orders/invoices-payments.service.js";
import { OrdersService } from "../orders/orders.service.js";

function makePkcePair() {
  const verifier = "scace_pos_test_pkce_verifier_string_1234567890_abcdef";
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

function createInMemoryOAuthPrisma() {
  let seq = 1;
  const nextId = (p: string) => `${p}_${seq++}`;
  const clients = new Map<string, any>();
  const authCodes = new Map<string, any>();
  const deviceCodes = new Map<string, any>();
  const refreshTokens = new Map<string, any>();
  const devices = new Map<string, any>();
  const signingKeys = new Map<string, any>();
  const audits: any[] = [];

  const orgs = [
    { id: "org_roastery", name: "Roastery Co", slug: "roastery-co" },
    { id: "org_bakery", name: "Bakery Co", slug: "bakery-co" },
  ];
  const members = [
    { id: "mem_1", organizationId: "org_roastery", userId: "user_1", role: "owner", createdAt: new Date(1000) },
    { id: "mem_2", organizationId: "org_bakery", userId: "user_1", role: "manager", createdAt: new Date(2000) },
  ];
  const users = new Map<string, any>([
    ["user_1", { id: "user_1", email: "cashier@roastery.test", name: "Alex Cashier", emailVerified: true }],
  ]);
  const locations = new Map<string, any>([
    ["loc_main", { id: "loc_main", organizationId: "org_roastery", code: "MAIN", name: "Main Branch" }],
    ["loc_west", { id: "loc_west", organizationId: "org_roastery", code: "WEST", name: "West Branch" }],
  ]);

  const prisma = {
    oAuthClient: {
      findUnique: async ({ where }: any) => {
        if (where.clientId) {
          return Array.from(clients.values()).find((c) => c.clientId === where.clientId) ?? null;
        }
        return clients.get(where.id) ?? null;
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("oc"),
          ipAllowlist: [],
          serviceRole: "member",
          accessTokenTtlSeconds: 900,
          refreshTokenTtlSeconds: 2592000,
          locationId: null,
          description: null,
          clientSecretHash: null,
          jwksUri: null,
          ...data,
        };
        clients.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = clients.get(where.id);
        const updated = { ...cur, ...data };
        clients.set(where.id, updated);
        return updated;
      },
    },
    oAuthAuthorizationCode: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("ac"), consumedAt: null, ...data };
        authCodes.set(rec.id, rec);
        return rec;
      },
      findUnique: async ({ where, include }: any) => {
        const found = Array.from(authCodes.values()).find((c) => c.codeHash === where.codeHash);
        if (!found) return null;
        return {
          ...found,
          ...(include?.oauthClient ? { oauthClient: clients.get(found.oauthClientId) ?? null } : {}),
          ...(include?.user ? { user: users.get(found.userId) ?? null } : {}),
        };
      },
      update: async ({ where, data }: any) => {
        const cur = authCodes.get(where.id);
        const updated = { ...cur, ...data };
        authCodes.set(where.id, updated);
        return updated;
      },
    },
    oAuthDeviceCode: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("dc"), lastPolledAt: null, consumedAt: null, ...data };
        deviceCodes.set(rec.id, rec);
        return rec;
      },
      findUnique: async ({ where, include }: any) => {
        const found = Array.from(deviceCodes.values()).find((d) =>
          where.userCode ? d.userCode === where.userCode : d.deviceCodeHash === where.deviceCodeHash,
        );
        if (!found) return null;
        return {
          ...found,
          ...(include?.oauthClient ? { oauthClient: clients.get(found.oauthClientId) ?? null } : {}),
        };
      },
      update: async ({ where, data }: any) => {
        const cur = deviceCodes.get(where.id);
        const updated = { ...cur, ...data };
        deviceCodes.set(where.id, updated);
        return updated;
      },
    },
    oAuthRefreshToken: {
      create: async ({ data }: any) => {
        const rec = { id: nextId("rt"), revokedAt: null, ...data };
        refreshTokens.set(rec.id, rec);
        return rec;
      },
      findUnique: async ({ where, include }: any) => {
        const found = Array.from(refreshTokens.values()).find((r) => r.tokenHash === where.tokenHash);
        if (!found) return null;
        return {
          ...found,
          ...(include?.oauthClient ? { oauthClient: clients.get(found.oauthClientId) ?? null } : {}),
          ...(include?.user ? { user: found.userId ? users.get(found.userId) ?? null : null } : {}),
          ...(include?.registeredDevice
            ? { registeredDevice: found.registeredDeviceId ? devices.get(found.registeredDeviceId) ?? null : null }
            : {}),
        };
      },
      update: async ({ where, data }: any) => {
        const cur = refreshTokens.get(where.id);
        const updated = { ...cur, ...data };
        refreshTokens.set(where.id, updated);
        return updated;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, rt] of refreshTokens.entries()) {
          if (rt.familyId === where.familyId && rt.revokedAt === null) {
            refreshTokens.set(id, { ...rt, ...data });
            count += 1;
          }
        }
        return { count };
      },
    },
    registeredDevice: {
      findUnique: async ({ where }: any) => {
        if (where.id) return devices.get(where.id) ?? null;
        const key = where.organizationId_deviceIdentifier_deviceType;
        if (key) {
          return (
            Array.from(devices.values()).find(
              (d) =>
                d.organizationId === key.organizationId &&
                d.deviceIdentifier === key.deviceIdentifier &&
                d.deviceType === key.deviceType,
            ) ?? null
          );
        }
        return null;
      },
      create: async ({ data }: any) => {
        const rec = { id: nextId("dev"), ipAllowlist: [], requireUserCheckIn: true, workCenterId: null, ...data };
        devices.set(rec.id, rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const cur = devices.get(where.id);
        const updated = { ...cur, ...data };
        devices.set(where.id, updated);
        return updated;
      },
    },
    organization: {
      findUnique: async ({ where }: any) => orgs.find((o) => o.id === where.id) ?? null,
      findFirst: async ({ where }: any) =>
        orgs.find((o) => where.OR.some((c: any) => (c.id && o.id === c.id) || (c.slug && o.slug === c.slug))) ??
        null,
    },
    member: {
      findMany: async ({ where }: any) =>
        members
          .filter((m) => m.userId === where.userId)
          .map((m) => ({ ...m, organization: orgs.find((o) => o.id === m.organizationId)! })),
      findFirst: async ({ where }: any) =>
        members.find((m) => m.organizationId === where.organizationId && m.userId === where.userId) ?? null,
    },
    location: {
      findUnique: async ({ where }: any) => locations.get(where.id) ?? null,
    },
    authSigningKey: {
      findFirst: async () => Array.from(signingKeys.values()).find((k) => k.isActive && k.isPrimary) ?? null,
      findMany: async () => Array.from(signingKeys.values()),
      create: async ({ data }: any) => {
        const rec = { id: nextId("ask"), ...data };
        signingKeys.set(rec.id, rec);
        return rec;
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        audits.push(data);
        return data;
      },
    },
  };

  const redisCache = new Map<string, unknown>();
  return {
    prismaService: { raw: prisma, scoped: prisma },
    redisService: {
      getJson: async (k: string) => redisCache.get(k) ?? null,
      setJson: async (k: string, v: unknown) => {
        redisCache.set(k, v);
      },
    },
    audits,
  };
}

describe("First-Party POS OAuth & POS Hold/Refund Flows", () => {
  const prevPortalUrl = process.env.AUTH_PORTAL_URL;

  after(() => {
    process.env.AUTH_PORTAL_URL = prevPortalUrl;
  });

  it("supports scace_pos_web PKCE preview, workspace selection, code exchange, refresh, and revoke", async () => {
    const { prismaService, redisService } = createInMemoryOAuthPrisma();
    const oauth = new OAuthProviderService(prismaService as never, redisService as never);
    const { verifier, challenge } = makePkcePair();

    const preview = await oauth.previewAuthorizationRequest(
      { userId: "user_1", organizationId: "org_roastery" },
      {
        clientId: "scace_pos_web",
        redirectUri: "http://localhost:5173/auth/callback",
        organizationId: "org_bakery",
        scope: "openid profile email offline_access order:posCheckout",
        state: "state_xyz",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
      },
    );

    assert.equal(preview.client.clientId, "scace_pos_web");
    assert.equal(preview.organization.id, "org_bakery");
    assert.equal((preview as any).organizations.length, 2);
    assert.equal(preview.requiresOrganizationSwitch, true);

    const authz = await oauth.authorizePkce(
      {
        organizationId: "org_bakery",
        memberId: "mem_2",
        role: "manager",
        userId: "user_1",
      },
      {
        clientId: "scace_pos_web",
        redirectUri: "http://localhost:5173/auth/callback",
        scope: "openid profile email offline_access order:posCheckout",
        state: "state_xyz",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
      },
    );

    const tokenRes = await oauth.exchangeToken({
      grant_type: "authorization_code",
      client_id: "scace_pos_web",
      code: authz.code,
      redirect_uri: "http://localhost:5173/auth/callback",
      code_verifier: verifier,
    });

    assert.equal(tokenRes.token_type, "Bearer");
    assert.ok(tokenRes.access_token);
    assert.ok(tokenRes.refresh_token);

    const verified = await oauth.verifyAccessToken(tokenRes.access_token);
    assert.ok(verified);
    assert.equal(verified.organizationId, "org_bakery");
    assert.equal(verified.userId, "user_1");
    assert.equal(verified.principalType, "USER");

    const refreshed = await oauth.exchangeToken({
      grant_type: "refresh_token",
      client_id: "scace_pos_web",
      refresh_token: tokenRes.refresh_token!,
    });
    assert.ok(refreshed.access_token);
    assert.notEqual(refreshed.refresh_token, tokenRes.refresh_token);

    await oauth.revokeToken({
      client_id: "scace_pos_web",
      token: refreshed.access_token,
    });
    const afterRevoke = await oauth.verifyAccessToken(refreshed.access_token);
    assert.equal(afterRevoke, null);
  });

  it("supports scace_erp first-party PKCE preview, workspace selection, code exchange, refresh, revoke, and rejects untrusted redirect URIs", async () => {
    const { prismaService, redisService } = createInMemoryOAuthPrisma();
    const oauth = new OAuthProviderService(prismaService as never, redisService as never);
    const { verifier, challenge } = makePkcePair();

    await assert.rejects(() =>
      oauth.previewAuthorizationRequest(
        { userId: "user_1", organizationId: "org_roastery" },
        {
          clientId: "scace_erp",
          redirectUri: "https://evil.example.com/callback",
          scope: "openid profile email offline_access",
          state: "state_bad_erp",
          codeChallenge: challenge,
          codeChallengeMethod: "S256",
        },
      ),
    );

    const preview = await oauth.previewAuthorizationRequest(
      { userId: "user_1", organizationId: "org_roastery" },
      {
        clientId: "scace_erp",
        redirectUri: "http://localhost:3000/callback",
        organizationId: "org_bakery",
        scope: "openid profile email offline_access",
        state: "state_erp_1",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
      },
    );

    assert.equal(preview.client.clientId, "scace_erp");
    assert.equal(preview.client.isFirstParty, true);
    assert.equal(preview.client.appCategory, "WEB_APP");
    assert.equal(preview.organization.id, "org_bakery");
    assert.equal(preview.requiresOrganizationSwitch, true);

    const authz = await oauth.authorizePkce(
      {
        organizationId: "org_bakery",
        memberId: "mem_2",
        role: "manager",
        userId: "user_1",
      },
      {
        clientId: "scace_erp",
        redirectUri: "http://localhost:3000/callback",
        scope: "openid profile email offline_access",
        state: "state_erp_1",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
      },
    );

    const tokenRes = await oauth.exchangeToken({
      grant_type: "authorization_code",
      client_id: "scace_erp",
      code: authz.code,
      redirect_uri: "http://localhost:3000/callback",
      code_verifier: verifier,
    });

    assert.equal(tokenRes.token_type, "Bearer");
    assert.ok(tokenRes.access_token);
    assert.ok(tokenRes.refresh_token);

    const verified = await oauth.verifyAccessToken(tokenRes.access_token);
    assert.ok(verified);
    assert.equal(verified.organizationId, "org_bakery");
    assert.equal(verified.userId, "user_1");
    assert.equal(verified.principalType, "USER");

    const refreshed = await oauth.exchangeToken({
      grant_type: "refresh_token",
      client_id: "scace_erp",
      refresh_token: tokenRes.refresh_token!,
    });
    assert.ok(refreshed.access_token);
    assert.notEqual(refreshed.refresh_token, tokenRes.refresh_token);

    await oauth.revokeToken({
      client_id: "scace_erp",
      token: refreshed.access_token,
    });
    const afterRevoke = await oauth.verifyAccessToken(refreshed.access_token);
    assert.equal(afterRevoke, null);
  });

  it("supports scace_android first-party PKCE preview, Android RegisteredDevice provisioning, refresh, revoke, and rejects untrusted redirect URIs", async () => {
    const { prismaService, redisService } = createInMemoryOAuthPrisma();
    const oauth = new OAuthProviderService(prismaService as never, redisService as never);
    const { verifier, challenge } = makePkcePair();

    await assert.rejects(() =>
      oauth.previewAuthorizationRequest(
        { userId: "user_1", organizationId: "org_roastery" },
        {
          clientId: "scace_android",
          redirectUri: "https://evil.example.com/android/callback",
          scope: "openid profile email offline_access workShift:read",
          state: "state_bad",
          codeChallenge: challenge,
          codeChallengeMethod: "S256",
        },
      ),
    );

    const androidDefaultScope =
      "openid profile email offline_access erpWorkspace:read organizationSettings:read staff:read staff:selfUpdate location:read device:read device:checkIn workShift:read workShift:clockIn workItem:read workItem:create workItem:update workItem:logTime workItem:submitReview workItem:approve workItem:complete timeOff:read timeOff:request timeOff:approve storage:read storage:upload order:read invoice:read receipt:read communication:read";

    const preview = await oauth.previewAuthorizationRequest(
      { userId: "user_1", organizationId: "org_roastery" },
      {
        clientId: "scace_android",
        redirectUri: "scace://oauth/callback",
        organizationId: "org_bakery",
        scope: androidDefaultScope,
        state: "state_android_1",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
      },
    );

    assert.equal(preview.client.clientId, "scace_android");
    assert.equal(preview.client.isFirstParty, true);
    assert.equal(preview.organization.id, "org_bakery");

    const authz = await oauth.authorizePkce(
      {
        organizationId: "org_bakery",
        memberId: "mem_2",
        role: "manager",
        userId: "user_1",
      },
      {
        clientId: "scace_android",
        redirectUri: "scace://oauth/callback",
        scope: androidDefaultScope,
        state: "state_android_1",
        codeChallenge: challenge,
        codeChallengeMethod: "S256",
        deviceIdentifier: "pixel-9-hw-001",
        deviceName: "Pixel 9 Pro",
        deviceOsVersion: "Android 15",
        deviceAppVersion: "1.0.0",
      },
    );

    const tokenRes = await oauth.exchangeToken({
      grant_type: "authorization_code",
      client_id: "scace_android",
      code: authz.code,
      redirect_uri: "scace://oauth/callback",
      code_verifier: verifier,
    });

    assert.equal(tokenRes.token_type, "Bearer");
    assert.ok(tokenRes.access_token);
    assert.ok(tokenRes.refresh_token);

    const verified = await oauth.verifyAccessToken(tokenRes.access_token);
    assert.ok(verified);
    assert.equal(verified.organizationId, "org_bakery");
    assert.equal(verified.userId, "user_1");
    assert.equal(verified.principalType, "USER");
    assert.ok(verified.deviceId);

    const registeredDevice = await prismaService.raw.registeredDevice.findUnique({
      where: { id: verified.deviceId },
    });
    assert.ok(registeredDevice);
    assert.equal(registeredDevice.deviceType, "ANDROID");
    assert.equal(registeredDevice.deviceIdentifier, "pixel-9-hw-001");
    assert.equal(registeredDevice.name, "Pixel 9 Pro");

    const refreshed = await oauth.exchangeToken({
      grant_type: "refresh_token",
      client_id: "scace_android",
      refresh_token: tokenRes.refresh_token!,
    });
    assert.ok(refreshed.access_token);
    assert.notEqual(refreshed.refresh_token, tokenRes.refresh_token);

    await oauth.revokeToken({
      client_id: "scace_android",
      token: refreshed.access_token,
    });
    const afterRevoke = await oauth.verifyAccessToken(refreshed.access_token);
    assert.equal(afterRevoke, null);
  });

  it("supports scace_pos_desktop RFC 8628 flow with Auth Portal verification URI and RegisteredDevice locationId", async () => {
    const { prismaService, redisService } = createInMemoryOAuthPrisma();
    const oauth = new OAuthProviderService(prismaService as never, redisService as never);

    const dc = await oauth.requestDeviceCode({
      client_id: "scace_pos_desktop",
      organization_slug: "roastery-co",
      device_name: "Front Counter Desktop",
      device_identifier: "desktop_hw_001",
      scope: "order:posCheckout inventory:read payment:void",
    });

    assert.ok(dc.verification_uri.endsWith("/oauth/device"));
    assert.ok(dc.verification_uri_complete.includes(`user_code=${encodeURIComponent(dc.user_code)}`));

    await oauth.verifyDeviceCode(
      {
        organizationId: "org_roastery",
        memberId: "mem_1",
        role: "owner",
        userId: "user_1",
      },
      {
        userCode: dc.user_code,
        decision: "APPROVE",
        locationId: "loc_west",
        deviceName: "West Counter #1",
      },
    );

    const tokens = await oauth.exchangeToken({
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      client_id: "scace_pos_desktop",
      device_code: dc.device_code,
    });

    assert.ok(tokens.access_token);
    assert.ok((tokens as any).device_id);

    const verified = await oauth.verifyAccessToken(tokens.access_token);
    assert.ok(verified);
    assert.equal(verified.principalType, "DEVICE_TERMINAL");
    assert.equal(verified.deviceId, (tokens as any).device_id);
    assert.equal(verified.locationId, "loc_west");
    assert.equal(verified.requireUserCheckIn, true);
  });

  it("holds POS orders without deducting stock and refunds receipts with stock restoration and manager PIN check", async () => {
    let seq = 1;
    const nextId = (p: string) => `${p}_${seq++}`;
    const orders = new Map<string, any>();
    const orderLines = new Map<string, any>();
    const payments = new Map<string, any>();
    const receipts = new Map<string, any>();
    const stockBalances = new Map<string, any>([
      ["sb_1", { id: "sb_1", organizationId: "org_1", itemId: "item_1", locationId: "loc_1", onHandQty: 8, reservedQty: 0 }],
    ]);
    const stockMovements: any[] = [];
    const managerPin = "8421";

    const mockTx: any = {
      item: {
        findFirst: async ({ where }: any) =>
          where.id === "item_1"
            ? { id: "item_1", organizationId: "org_1", sku: "ESP-01", trackInventory: true, isBundle: false }
            : null,
      },
      location: {
        findFirst: async () => ({ id: "loc_1", organizationId: "org_1", code: "MAIN", name: "Main", status: "ACTIVE" }),
      },
      customer: { findFirst: async () => null },
      organization: { findUnique: async () => ({ id: "org_1", name: "Roastery" }) },
      organizationSettings: { findUnique: async () => ({ companyLegalName: "Roastery", defaultCurrency: "KES" }) },
      order: {
        create: async ({ data }: any) => {
          const id = nextId("ord");
          const createdLines = (data.lines?.create ?? []).map((l: any) => {
            const lid = nextId("line");
            const lineRec = { id: lid, orderId: id, item: { id: l.itemId, sku: l.sku, trackInventory: true, isBundle: false }, addons: [], ...l };
            orderLines.set(lid, lineRec);
            return lineRec;
          });
          const rec = {
            id,
            ...data,
            lines: createdLines,
            location: { id: "loc_1", code: "MAIN", name: "Main", type: "RETAIL_STORE" },
            customer: null,
          };
          orders.set(id, rec);
          return rec;
        },
        update: async ({ where, data }: any) => {
          const cur = orders.get(where.id);
          const updated = { ...cur, ...data };
          orders.set(where.id, updated);
          return updated;
        },
        findFirst: async ({ where }: any) => orders.get(where.id) ?? null,
        findMany: async ({ where }: any) =>
          Array.from(orders.values()).filter((o) => {
            if (where.channel && o.channel !== where.channel) return false;
            if (where.status && o.status !== where.status) return false;
            return true;
          }),
      },
      orderLine: {
        deleteMany: async () => ({ count: 0 }),
      },
      customerPayment: {
        updateMany: async ({ where, data }: any) => {
          const cur = payments.get(where.id);
          if (!cur || cur.status !== where.status) return { count: 0 };
          payments.set(where.id, { ...cur, ...data });
          return { count: 1 };
        },
      },
      paymentReceipt: {
        findFirst: async ({ where }: any) => {
          const r = receipts.get(where.id);
          if (!r) return null;
          return {
            ...r,
            payment: payments.get(r.paymentId),
            order: orders.get(r.orderId),
            salesInvoice: null,
          };
        },
      },
      staffDeviceCredential: {
        findMany: async () => [
          {
            id: "sdc_mgr",
            pinHash: hashPinSecret(managerPin),
            isActive: true,
            staff: {
              status: "ACTIVE",
              member: { userId: "mgr_user_1", role: "manager" },
            },
          },
        ],
      },
      stockBalance: {
        findUnique: async ({ where }: any) => {
          const key = where.organizationId_itemId_locationId;
          return (
            Array.from(stockBalances.values()).find(
              (b) => b.organizationId === key.organizationId && b.itemId === key.itemId && b.locationId === key.locationId,
            ) ?? null
          );
        },
        update: async ({ where, data }: any) => {
          const cur = stockBalances.get(where.id);
          const next = { ...cur, ...data };
          stockBalances.set(where.id, next);
          return next;
        },
        create: async ({ data }: any) => {
          const id = nextId("sb");
          const next = { id, ...data };
          stockBalances.set(id, next);
          return next;
        },
      },
      stockMovement: {
        create: async ({ data }: any) => {
          stockMovements.push(data);
          return data;
        },
      },
      auditLog: { create: async ({ data }: any) => data },
    };

    const prismaService = {
      raw: {
        ...mockTx,
        $transaction: async (fn: any) => fn(mockTx),
      },
      scoped: mockTx,
    };

    const pricingEngine = {
      calculateQuote: async () => ({
        currency: "KES",
        promoCodes: [],
        subtotalAfterTiersCents: 1000,
        totalDiscountCents: 0,
        totalCents: 1000,
        lines: [
          {
            itemId: "item_1",
            packId: null,
            servicePlanId: null,
            sku: "ESP-01",
            name: "Espresso",
            unitOfMeasure: "cup",
            unitsPerPack: 1,
            quantity: 2,
            totalBaseUnits: 2,
            bonusUnits: 0,
            effectiveUnitPriceCents: 500,
            addonsTotalCents: 0,
            lineDiscountCents: 0,
            finalLineTotalCents: 1000,
            variantKind: "VARIANT",
            pricingModel: "STANDARD",
            listUnitPriceCents: 500,
            tierSubtotalCents: 1000,
            selectedAddons: [],
            appliedTiers: [],
            appliedDiscounts: [],
            bundleBreakdown: null,
            parentItemId: null,
            pricingInheritedFromParent: false,
            variantAttributes: null,
          },
        ],
      }),
    };

    const analyticsService = { captureDomainEvent: () => undefined };
    const ordersService = new OrdersService(
      prismaService as never,
      pricingEngine as never,
      analyticsService as never,
      {} as never,
    );
    const invoicesService = new InvoicesPaymentsService(
      prismaService as never,
      {} as never,
      {} as never,
      analyticsService as never,
    );

    const tenant = {
      organizationId: "org_1",
      memberId: "mem_cashier",
      role: "member",
      userId: "cashier_1",
    };

    // 1. Hold POS order: does NOT deduct stock
    const held = await ordersService.holdPosOrder(tenant, {
      locationId: "loc_1",
      lines: [{ itemId: "item_1", quantity: 2 }],
    });
    assert.equal(held.status, OrderStatus.DRAFT);
    assert.equal(held.channel, OrderChannel.POS);
    assert.equal(stockBalances.get("sb_1").onHandQty, 8);

    // 2. Seed a completed POS order + receipt and refund it with manager PIN
    const completedOrder = {
      id: "ord_paid_1",
      organizationId: "org_1",
      orderNumber: "POS-PAID-1",
      channel: OrderChannel.POS,
      status: OrderStatus.COMPLETED,
      locationId: "loc_1",
      location: { id: "loc_1", code: "MAIN" },
      paidAmountCents: 1000,
      lines: [
        {
          id: "line_paid_1",
          itemId: "item_1",
          quantity: 2,
          fulfilledQty: 2,
          fulfilledBaseQty: 2,
          item: { id: "item_1", sku: "ESP-01", trackInventory: true, isBundle: false },
          addons: [],
        },
      ],
    };
    orders.set("ord_paid_1", completedOrder);
    payments.set("pay_1", {
      id: "pay_1",
      organizationId: "org_1",
      paymentNumber: "PAY-1",
      status: CustomerPaymentStatus.COMPLETED,
      amountAppliedCents: 1000,
    });
    receipts.set("rcp_1", {
      id: "rcp_1",
      organizationId: "org_1",
      receiptNumber: "RCP-1",
      paymentId: "pay_1",
      orderId: "ord_paid_1",
      salesInvoiceId: null,
    });

    await assert.rejects(() =>
      invoicesService.refundReceipt(tenant, "rcp_1", { reason: "Mistake", managerPin: "0000" }),
    );

    const refunded = await invoicesService.refundReceipt(tenant, "rcp_1", {
      reason: "Customer changed mind",
      managerPin,
    });
    assert.equal(refunded.refunded, true);
    assert.equal(payments.get("pay_1").status, CustomerPaymentStatus.VOIDED);
    assert.equal(orders.get("ord_paid_1").status, OrderStatus.CANCELLED);
    assert.equal(stockBalances.get("sb_1").onHandQty, 10);
    assert.equal(stockMovements[0].type, StockMovementType.SALE_RETURN);
    assert.equal(stockMovements[0].quantityDelta, 2);
  });
});
