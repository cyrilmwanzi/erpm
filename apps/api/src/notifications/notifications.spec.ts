import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { NotFoundException } from "@nestjs/common";
import {
  NotificationSeverity,
  PushDevicePlatform,
  StaffNotificationCategory,
} from "@scace/db";
import { resetEnvCacheForTesting } from "../config/env.js";
import type { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { FcmPushService } from "./fcm-push.service.js";
import {
  resolveAndroidChannelId,
  StaffNotificationsService,
} from "./staff-notifications.service.js";

function generateTestServiceAccount(projectId = "scace-test-project") {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  return {
    project_id: projectId,
    client_email: "fcm-sender@scace-test-project.iam.gserviceaccount.com",
    private_key: privateKey,
    token_uri: "https://oauth2.test.local/token",
  };
}

function makeTenant(
  overrides: Partial<AuthenticatedOrganization> = {},
): AuthenticatedOrganization {
  return {
    organizationId: "org_1",
    memberId: "mem_1",
    userId: "user_1",
    role: "owner",
    ...overrides,
  };
}

interface StoredNotification {
  id: string;
  organizationId: string;
  userId: string;
  staffId: string | null;
  category: StaffNotificationCategory;
  severity: NotificationSeverity;
  title: string;
  body: string;
  targetType: string | null;
  referenceId: string | null;
  metadata?: unknown;
  dedupeKey: string | null;
  readAt: Date | null;
  createdAt: Date;
}

interface StoredPreference {
  organizationId: string;
  userId: string;
  shiftsEnabled: boolean;
  tasksEnabled: boolean;
  approvalsEnabled: boolean;
  leaveEnabled: boolean;
  handoversEnabled: boolean;
  systemEnabled: boolean;
  pushEnabled: boolean;
}

interface StoredToken {
  id: string;
  organizationId: string;
  userId: string;
  staffId: string | null;
  token: string;
  platform: PushDevicePlatform;
  deviceLabel: string | null;
  appVersion: string | null;
  enabled: boolean;
  lastSeenAt: Date;
}

function createFakePrisma() {
  const notifications: StoredNotification[] = [];
  const preferences: StoredPreference[] = [];
  const tokens: StoredToken[] = [];
  const staffProfiles: Array<{
    id: string;
    organizationId: string;
    memberId: string;
    member: { userId: string };
  }> = [];
  const members: Array<{
    organizationId: string;
    userId: string;
    role: string;
    staffProfile: { id: string } | null;
  }> = [];

  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const matchNotification = (
    row: StoredNotification,
    where: Record<string, unknown>,
  ): boolean => {
    if (where.id && row.id !== where.id) return false;
    if (where.organizationId && row.organizationId !== where.organizationId)
      return false;
    if (where.userId && row.userId !== where.userId) return false;
    if (where.category && row.category !== where.category) return false;
    if (where.dedupeKey && row.dedupeKey !== where.dedupeKey) return false;
    if (where.readAt === null && row.readAt !== null) return false;
    return true;
  };

  const makeOrgDb = (orgId: string) => ({
    staffNotification: {
      findMany: async ({
        where,
        take,
        cursor,
        skip,
      }: {
        where: Record<string, unknown>;
        take?: number;
        cursor?: { id: string };
        skip?: number;
      }) => {
        const filtered = notifications
          .filter((r) => r.organizationId === orgId && matchNotification(r, where))
          .sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() ||
              b.id.localeCompare(a.id),
          );
        let start = 0;
        if (cursor?.id) {
          const idx = filtered.findIndex((r) => r.id === cursor.id);
          start = idx >= 0 ? idx + (skip ?? 0) : filtered.length;
        }
        return filtered.slice(start, take ? start + take : undefined);
      },
      count: async ({ where }: { where: Record<string, unknown> }) =>
        notifications.filter(
          (r) => r.organizationId === orgId && matchNotification(r, where),
        ).length,
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        notifications.find(
          (r) => r.organizationId === orgId && matchNotification(r, where),
        ) ?? null,
      create: async ({
        data,
      }: {
        data: Partial<StoredNotification> & {
          organizationId: string;
          userId: string;
          category: StaffNotificationCategory;
          title: string;
          body: string;
        };
      }) => {
        const row: StoredNotification = {
          id: nextId("ntf"),
          organizationId: data.organizationId,
          userId: data.userId,
          staffId: data.staffId ?? null,
          category: data.category,
          severity: data.severity ?? NotificationSeverity.INFO,
          title: data.title,
          body: data.body,
          targetType: data.targetType ?? null,
          referenceId: data.referenceId ?? null,
          metadata: data.metadata,
          dedupeKey: data.dedupeKey ?? null,
          readAt: null,
          createdAt: new Date(Date.now() + seq),
        };
        notifications.push(row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<StoredNotification>;
      }) => {
        const row = notifications.find(
          (r) => r.id === where.id && r.organizationId === orgId,
        );
        if (!row) throw new Error("not found");
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Partial<StoredNotification>;
      }) => {
        let count = 0;
        for (const row of notifications) {
          if (row.organizationId === orgId && matchNotification(row, where)) {
            Object.assign(row, data);
            count += 1;
          }
        }
        return { count };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = notifications.findIndex(
          (r) => r.id === where.id && r.organizationId === orgId,
        );
        if (idx >= 0) notifications.splice(idx, 1);
        return { id: where.id };
      },
    },
    notificationPreference: {
      findUnique: async ({
        where,
      }: {
        where: {
          organizationId_userId: { organizationId: string; userId: string };
        };
      }) =>
        preferences.find(
          (p) =>
            p.organizationId === where.organizationId_userId.organizationId &&
            p.userId === where.organizationId_userId.userId,
        ) ?? null,
      findMany: async ({
        where,
      }: {
        where: { organizationId: string; userId: { in: string[] } };
      }) =>
        preferences.filter(
          (p) =>
            p.organizationId === where.organizationId &&
            where.userId.in.includes(p.userId),
        ),
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: {
          organizationId_userId: { organizationId: string; userId: string };
        };
        create: StoredPreference;
        update: Partial<StoredPreference>;
      }) => {
        const existing = preferences.find(
          (p) =>
            p.organizationId === where.organizationId_userId.organizationId &&
            p.userId === where.organizationId_userId.userId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const created = { ...create };
        preferences.push(created);
        return created;
      },
    },
    staffProfile: {
      findFirst: async ({
        where,
      }: {
        where: { organizationId: string; memberId: string };
      }) =>
        staffProfiles.find(
          (s) =>
            s.organizationId === where.organizationId &&
            s.memberId === where.memberId,
        ) ?? null,
    },
  });

  const raw = {
    staffProfile: {
      findMany: async ({
        where,
      }: {
        where: { organizationId: string; id: { in: string[] } };
      }) =>
        staffProfiles.filter(
          (s) =>
            s.organizationId === where.organizationId &&
            where.id.in.includes(s.id),
        ),
    },
    member: {
      findMany: async ({
        where,
      }: {
        where: { organizationId: string; role: { in: string[] } };
      }) =>
        members.filter(
          (m) =>
            m.organizationId === where.organizationId &&
            where.role.in.includes(m.role),
        ),
    },
    pushDeviceToken: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { token: string };
        create: Omit<StoredToken, "id">;
        update: Partial<Omit<StoredToken, "id">>;
      }) => {
        const existing = tokens.find((t) => t.token === where.token);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const created: StoredToken = { id: nextId("tok"), ...create };
        tokens.push(created);
        return created;
      },
      deleteMany: async ({
        where,
      }: {
        where: { token: string; userId: string; organizationId: string };
      }) => {
        const before = tokens.length;
        for (let i = tokens.length - 1; i >= 0; i -= 1) {
          const row = tokens[i]!;
          if (
            row.token === where.token &&
            row.userId === where.userId &&
            row.organizationId === where.organizationId
          ) {
            tokens.splice(i, 1);
          }
        }
        return { count: before - tokens.length };
      },
      findMany: async ({
        where,
      }: {
        where: {
          organizationId: string;
          userId: { in: string[] };
          enabled: boolean;
        };
      }) =>
        tokens.filter(
          (t) =>
            t.organizationId === where.organizationId &&
            where.userId.in.includes(t.userId) &&
            t.enabled === where.enabled,
        ),
      updateMany: async ({
        where,
        data,
      }: {
        where: { token: { in: string[] } };
        data: Partial<StoredToken>;
      }) => {
        let count = 0;
        for (const row of tokens) {
          if (where.token.in.includes(row.token)) {
            Object.assign(row, data);
            count += 1;
          }
        }
        return { count };
      },
    },
  };

  return {
    prisma: {
      forOrganization: (orgId: string) => makeOrgDb(orgId),
      raw,
    } as unknown as PrismaService,
    state: { notifications, preferences, tokens, staffProfiles, members },
  };
}

describe("FcmPushService", () => {
  const originalEnv = {
    FCM_ENABLED: process.env.FCM_ENABLED,
    FCM_PROJECT_ID: process.env.FCM_PROJECT_ID,
    FCM_SERVICE_ACCOUNT_JSON: process.env.FCM_SERVICE_ACCOUNT_JSON,
    FCM_SERVICE_ACCOUNT_PATH: process.env.FCM_SERVICE_ACCOUNT_PATH,
  };

  afterEach(() => {
    process.env.FCM_ENABLED = originalEnv.FCM_ENABLED;
    process.env.FCM_PROJECT_ID = originalEnv.FCM_PROJECT_ID;
    process.env.FCM_SERVICE_ACCOUNT_JSON = originalEnv.FCM_SERVICE_ACCOUNT_JSON;
    process.env.FCM_SERVICE_ACCOUNT_PATH = originalEnv.FCM_SERVICE_ACCOUNT_PATH;
    resetEnvCacheForTesting();
  });

  it("gracefully skips when FCM is disabled or unconfigured", async () => {
    process.env.FCM_ENABLED = "false";
    delete process.env.FCM_SERVICE_ACCOUNT_JSON;
    resetEnvCacheForTesting();

    const service = new FcmPushService();
    assert.equal(service.isConfigured(), false);
    const result = await service.sendToTokens({
      tokens: ["tok_1"],
      title: "Shift Published",
      body: "Tomorrow 08:00",
      channelId: "scace_shifts_v2",
      data: { targetType: "SHIFT" },
    });
    assert.equal(result.configured, false);
    assert.equal(result.sentCount, 0);
    assert.equal(result.skippedReason, "fcm_not_configured");
  });

  it("exchanges RS256 JWT for OAuth token, sends HTTP v1 payload, caches token, and flags invalid tokens", async () => {
    const account = generateTestServiceAccount("scace-prod-test");
    process.env.FCM_ENABLED = "true";
    process.env.FCM_PROJECT_ID = "scace-prod-test";
    process.env.FCM_SERVICE_ACCOUNT_JSON = JSON.stringify(account);
    resetEnvCacheForTesting();

    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const service = new FcmPushService();
    service.setFetchImplementation(async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url === account.token_uri) {
        return new Response(
          JSON.stringify({ access_token: "ya29.mock-token", expires_in: 3600 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      const parsed = JSON.parse(String(init?.body ?? "{}")) as {
        message?: { token?: string };
      };
      if (parsed.message?.token === "tok_unregistered") {
        return new Response(
          JSON.stringify({ error: { status: "UNREGISTERED" } }),
          { status: 404 },
        );
      }
      if (parsed.message?.token === "tok_bad_format") {
        return new Response(
          "The registration token is not a valid FCM registration token",
          { status: 400 },
        );
      }
      return new Response(JSON.stringify({ name: "projects/scace-prod-test/messages/1" }), {
        status: 200,
      });
    });

    const first = await service.sendToTokens({
      tokens: ["tok_valid", "tok_unregistered", "tok_bad_format"],
      title: "New Task",
      body: "Verify seal meter",
      channelId: "scace_tasks_v2",
      data: { notificationId: "ntf_1", targetType: "TASK" },
    });

    assert.equal(first.configured, true);
    assert.equal(first.sentCount, 1);
    assert.equal(first.failedCount, 2);
    assert.deepEqual(first.invalidTokens, ["tok_unregistered", "tok_bad_format"]);

    // Verify OAuth2 token endpoint was called once and reused on second dispatch
    const second = await service.sendToTokens({
      tokens: ["tok_valid"],
      title: "Follow up",
      body: "Reminder",
      channelId: "scace_tasks_v2",
      data: { notificationId: "ntf_2", targetType: "TASK" },
    });
    assert.equal(second.sentCount, 1);

    const oauthCalls = calls.filter((c) => c.url === account.token_uri);
    assert.equal(oauthCalls.length, 1);
    const bodyParams = new URLSearchParams(String(oauthCalls[0]?.init?.body ?? ""));
    assert.equal(
      bodyParams.get("grant_type"),
      "urn:ietf:params:oauth:grant-type:jwt-bearer",
    );
    const assertion = bodyParams.get("assertion") ?? "";
    assert.equal(assertion.split(".").length, 3);
  });
});

describe("StaffNotificationsService", () => {
  it("maps categories to Android notification channels", () => {
    assert.equal(
      resolveAndroidChannelId(StaffNotificationCategory.SHIFT),
      "scace_shifts_v2",
    );
    assert.equal(
      resolveAndroidChannelId(StaffNotificationCategory.HANDOVER),
      "scace_shifts_v2",
    );
    assert.equal(
      resolveAndroidChannelId(StaffNotificationCategory.TASK),
      "scace_tasks_v2",
    );
    assert.equal(
      resolveAndroidChannelId(StaffNotificationCategory.APPROVAL),
      "scace_approvals_v2",
    );
    assert.equal(
      resolveAndroidChannelId(StaffNotificationCategory.LEAVE),
      "scace_approvals_v2",
    );
  });

  it("enforces org+user isolation, cursor pagination, markRead, markAllRead, and delete", async () => {
    const { prisma } = createFakePrisma();
    const fcmStub = {
      isConfigured: () => false,
      sendToTokens: async () => ({
        configured: false,
        sentCount: 0,
        failedCount: 0,
        invalidTokens: [],
      }),
    } as unknown as FcmPushService;

    const service = new StaffNotificationsService(prisma, fcmStub);
    const org1Alice = makeTenant({ organizationId: "org_1", userId: "alice" });
    const org1Bob = makeTenant({ organizationId: "org_1", userId: "bob" });
    const org2Alice = makeTenant({ organizationId: "org_2", userId: "alice" });

    await service.notifyUsers({
      organizationId: "org_1",
      userIds: ["alice"],
      category: StaffNotificationCategory.SHIFT,
      title: "Shift 1",
      body: "Morning",
    });
    await service.notifyUsers({
      organizationId: "org_1",
      userIds: ["alice"],
      category: StaffNotificationCategory.TASK,
      title: "Task 1",
      body: "Inspect valve",
    });
    await service.notifyUsers({
      organizationId: "org_1",
      userIds: ["bob"],
      category: StaffNotificationCategory.TASK,
      title: "Bob Private",
      body: "Only for Bob",
    });
    await service.notifyUsers({
      organizationId: "org_2",
      userIds: ["alice"],
      category: StaffNotificationCategory.TASK,
      title: "Org 2 Private",
      body: "Only org 2",
    });

    const page1 = await service.list(org1Alice, { limit: 1 });
    assert.equal(page1.items.length, 1);
    assert.equal(page1.unreadCount, 2);
    assert.ok(page1.nextCursor);

    const page2 = await service.list(org1Alice, {
      limit: 1,
      cursor: page1.nextCursor!,
    });
    assert.equal(page2.items.length, 1);
    assert.equal(page2.nextCursor, null);

    // Cross-user and cross-org access must throw NotFoundException
    const aliceNotifId = page1.items[0]!.id;
    await assert.rejects(
      () => service.markRead(org1Bob, aliceNotifId),
      NotFoundException,
    );
    await assert.rejects(
      () => service.deleteNotification(org2Alice, aliceNotifId),
      NotFoundException,
    );

    const marked = await service.markRead(org1Alice, aliceNotifId);
    assert.ok(marked.readAt);
    assert.equal((await service.getUnreadCount(org1Alice)).unreadCount, 1);

    const allRead = await service.markAllRead(org1Alice);
    assert.equal(allRead.updatedCount, 1);
    assert.equal((await service.getUnreadCount(org1Alice)).unreadCount, 0);

    const deleted = await service.deleteNotification(org1Alice, aliceNotifId);
    assert.equal(deleted.deleted, true);
    assert.equal((await service.list(org1Alice)).items.length, 1);
  });

  it("gates by preferences, dedupes by dedupeKey, fans out FCM per user, and prunes invalid tokens", async () => {
    const { prisma, state } = createFakePrisma();
    state.staffProfiles.push(
      {
        id: "staff_alice",
        organizationId: "org_1",
        memberId: "mem_alice",
        member: { userId: "alice" },
      },
      {
        id: "staff_bob",
        organizationId: "org_1",
        memberId: "mem_bob",
        member: { userId: "bob" },
      },
    );
    state.members.push({
      organizationId: "org_1",
      userId: "manager_1",
      role: "manager",
      staffProfile: null,
    });

    const sentPayloads: Array<{
      tokens: string[];
      channelId: string;
      data: Record<string, string>;
    }> = [];
    const fcmStub = {
      isConfigured: () => true,
      sendToTokens: async (msg: {
        tokens: string[];
        channelId: string;
        data: Record<string, string>;
      }) => {
        sentPayloads.push(msg);
        return {
          configured: true,
          sentCount: msg.tokens.filter((t) => t !== "stale_tok").length,
          failedCount: msg.tokens.filter((t) => t === "stale_tok").length,
          invalidTokens: msg.tokens.filter((t) => t === "stale_tok"),
        };
      },
    } as unknown as FcmPushService;

    const service = new StaffNotificationsService(prisma, fcmStub);
    const aliceTenant = makeTenant({ userId: "alice", memberId: "mem_alice" });
    const bobTenant = makeTenant({ userId: "bob", memberId: "mem_bob" });

    // Bob disables SHIFT alerts entirely
    await service.updatePreferences(bobTenant, { shiftsEnabled: false });
    // Alice enables SHIFT and push, registers valid + stale token
    await service.registerPushToken(aliceTenant, {
      token: "valid_tok",
      platform: PushDevicePlatform.ANDROID,
      deviceLabel: "Pixel 8",
    });
    await service.registerPushToken(aliceTenant, {
      token: "stale_tok",
      platform: PushDevicePlatform.ANDROID,
      deviceLabel: "Old Phone",
    });

    const result = await service.notifyUsers({
      organizationId: "org_1",
      staffIds: ["staff_alice", "staff_bob"],
      roles: ["manager"],
      category: StaffNotificationCategory.SHIFT,
      severity: NotificationSeverity.INFO,
      title: "Roster Published",
      body: "Week of Dec 21 is live.",
      targetType: "SHIFT",
      referenceId: "shift_42",
      dedupeKey: "shift_publish_42",
    });

    assert.equal(result.createdCount, 2); // alice + manager_1 (bob skipped by pref)
    assert.equal(result.skippedCount, 1);
    assert.equal(result.pushSentCount, 1);
    assert.equal(result.pushFailedCount, 1);
    assert.equal(result.prunedTokenCount, 1);
    assert.equal(sentPayloads.length, 1);
    assert.equal(sentPayloads[0]!.channelId, "scace_shifts_v2");
    assert.ok(sentPayloads[0]!.data.notificationId);
    assert.equal(
      state.tokens.find((t) => t.token === "stale_tok")?.enabled,
      false,
    );

    // Repeating with same dedupeKey creates 0 new rows
    const dup = await service.notifyUsers({
      organizationId: "org_1",
      staffIds: ["staff_alice"],
      category: StaffNotificationCategory.SHIFT,
      title: "Roster Published",
      body: "Week of Dec 21 is live.",
      dedupeKey: "shift_publish_42",
    });
    assert.equal(dup.createdCount, 0);
    assert.equal(dup.skippedCount, 1);

    // Unregister valid token only removes caller's token in same org
    const unreg = await service.unregisterPushToken(bobTenant, "valid_tok");
    assert.equal(unreg.removed, false);
    const unregAlice = await service.unregisterPushToken(aliceTenant, "valid_tok");
    assert.equal(unregAlice.removed, true);
  });
});
