import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, describe, it } from "node:test";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { redisStorage } from "@better-auth/redis-storage";
import { betterAuth } from "better-auth";
import { bearer, emailOTP } from "better-auth/plugins";
import { createPrismaClient } from "@scace/db";
import {
  auth,
  buildPortalEmailVerificationUrl,
  buildPortalPasswordResetUrl,
  closeAuthConnections,
  issueEmailVerificationOtpSafe,
  normalizeForwardedProxyHeaders,
  wrapAuthWithEmailDeliveryErrors,
} from "./auth.config.js";
import { OAuthProviderController } from "./oauth-provider.controller.js";
import { OAuthProviderService } from "./oauth-provider.service.js";
import {
  emailDelivery,
  EmailDeliveryError,
  type ResendLikeClient,
} from "../email/email.service.js";
import { getEnv, resetEnvCacheForTesting } from "../config/env.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { MockRedis } from "../redis/redis-mock.js";
import {
  deriveSiblingScacePortalOrigins,
  isOriginAllowedByConfiguredCors,
  isOriginAllowedByTrustedEnv,
  resolveBetterAuthTrustedOrigins,
  sanitizeAuthRedirectTarget,
} from "./trusted-origins.utils.js";

function createInMemoryBetterAuthPrisma() {
  const tables: {
    user: Array<Record<string, unknown>>;
    session: Array<Record<string, unknown>>;
    account: Array<Record<string, unknown>>;
    verification: Array<Record<string, unknown>>;
  } = {
    user: [],
    session: [],
    account: [],
    verification: [],
  };

  let idSeq = 1;

  function matchesCondition(value: unknown, cond: unknown): boolean {
    if (cond === undefined) return true;
    if (cond === null || typeof cond !== "object" || cond instanceof Date) {
      return value === cond;
    }
    const op = cond as Record<string, unknown>;
    if ("equals" in op) {
      if (op.mode === "insensitive" && typeof value === "string" && typeof op.equals === "string") {
        return value.toLowerCase() === op.equals.toLowerCase();
      }
      return value === op.equals;
    }
    if ("in" in op && Array.isArray(op.in)) {
      return op.in.includes(value);
    }
    if ("notIn" in op && Array.isArray(op.notIn)) {
      return !op.notIn.includes(value);
    }
    if ("not" in op) {
      return !matchesCondition(value, op.not);
    }
    const toNum = (v: unknown) => (v instanceof Date ? v.getTime() : typeof v === "number" ? v : NaN);
    if ("lt" in op) return toNum(value) < toNum(op.lt);
    if ("lte" in op) return toNum(value) <= toNum(op.lte);
    if ("gt" in op) return toNum(value) > toNum(op.gt);
    if ("gte" in op) return toNum(value) >= toNum(op.gte);
    if ("contains" in op && typeof value === "string" && typeof op.contains === "string") {
      return op.mode === "insensitive"
        ? value.toLowerCase().includes(op.contains.toLowerCase())
        : value.includes(op.contains);
    }
    if ("startsWith" in op && typeof value === "string" && typeof op.startsWith === "string") {
      return value.startsWith(op.startsWith);
    }
    if ("endsWith" in op && typeof value === "string" && typeof op.endsWith === "string") {
      return value.endsWith(op.endsWith);
    }
    return value === cond;
  }

  function matchesWhere(row: Record<string, unknown>, where?: Record<string, unknown>): boolean {
    if (!where) return true;
    for (const [key, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (key === "AND" && Array.isArray(cond)) {
        if (!cond.every((sub) => matchesWhere(row, sub as Record<string, unknown>))) return false;
        continue;
      }
      if (key === "OR" && Array.isArray(cond)) {
        if (!cond.some((sub) => matchesWhere(row, sub as Record<string, unknown>))) return false;
        continue;
      }
      if (!matchesCondition(row[key], cond)) return false;
    }
    return true;
  }

  function projectRow(
    row: Record<string, unknown>,
    select?: Record<string, boolean>,
    include?: Record<string, boolean>,
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    if (select) {
      for (const [k, v] of Object.entries(select)) {
        if (v) out[k] = row[k] ?? null;
      }
    } else {
      Object.assign(out, row);
    }
    if (include) {
      if (include.accounts && typeof row.id === "string") {
        out.accounts = tables.account.filter((a) => a.userId === row.id);
      }
      if (include.user && typeof row.userId === "string") {
        out.user = tables.user.find((u) => u.id === row.userId) ?? null;
      }
    }
    return out;
  }

  function delegate(tableName: keyof typeof tables) {
    const rows = tables[tableName];
    return {
      async findUnique({ where, select, include }: { where: Record<string, unknown>; select?: Record<string, boolean>; include?: Record<string, boolean> }) {
        const found = rows.find((r) => matchesWhere(r, where));
        return found ? projectRow(found, select, include) : null;
      },
      async findFirst({ where, select, include }: { where?: Record<string, unknown>; select?: Record<string, boolean>; include?: Record<string, boolean> } = {}) {
        const found = rows.find((r) => matchesWhere(r, where));
        return found ? projectRow(found, select, include) : null;
      },
      async findMany({ where, orderBy, take, skip, select, include }: { where?: Record<string, unknown>; orderBy?: Record<string, "asc" | "desc">; take?: number; skip?: number; select?: Record<string, boolean>; include?: Record<string, boolean> } = {}) {
        let matched = rows.filter((r) => matchesWhere(r, where));
        if (orderBy) {
          const [field, dir] = Object.entries(orderBy)[0] ?? [];
          if (field) {
            matched = [...matched].sort((a, b) => {
              const av = a[field];
              const bv = b[field];
              const cmp = av instanceof Date && bv instanceof Date ? av.getTime() - bv.getTime() : String(av ?? "").localeCompare(String(bv ?? ""));
              return dir === "desc" ? -cmp : cmp;
            });
          }
        }
        if (typeof skip === "number") matched = matched.slice(skip);
        if (typeof take === "number") matched = matched.slice(0, take);
        return matched.map((r) => projectRow(r, select, include));
      },
      async create({ data, select, include }: { data: Record<string, unknown>; select?: Record<string, boolean>; include?: Record<string, boolean> }) {
        const now = new Date();
        const record: Record<string, unknown> = {
          id: typeof data.id === "string" && data.id.length > 0 ? data.id : `${tableName}_${idSeq++}`,
          createdAt: now,
          updatedAt: now,
          ...(tableName === "user" ? { emailVerified: false, platformRole: "USER" } : {}),
          ...data,
        };
        rows.push(record);
        return projectRow(record, select, include);
      },
      async update({ where, data, select, include }: { where: Record<string, unknown>; data: Record<string, unknown>; select?: Record<string, boolean>; include?: Record<string, boolean> }) {
        const idx = rows.findIndex((r) => matchesWhere(r, where));
        if (idx < 0) return null;
        rows[idx] = { ...rows[idx], ...data, updatedAt: new Date() };
        return projectRow(rows[idx]!, select, include);
      },
      async updateMany({ where, data }: { where?: Record<string, unknown>; data: Record<string, unknown> }) {
        let count = 0;
        for (let i = 0; i < rows.length; i += 1) {
          if (matchesWhere(rows[i]!, where)) {
            rows[i] = { ...rows[i]!, ...data, updatedAt: new Date() };
            count += 1;
          }
        }
        return { count };
      },
      async delete({ where }: { where: Record<string, unknown> }) {
        const idx = rows.findIndex((r) => matchesWhere(r, where));
        if (idx < 0) return null;
        const [removed] = rows.splice(idx, 1);
        return removed ?? null;
      },
      async deleteMany({ where }: { where?: Record<string, unknown> } = {}) {
        let count = 0;
        for (let i = rows.length - 1; i >= 0; i -= 1) {
          if (matchesWhere(rows[i]!, where)) {
            rows.splice(i, 1);
            count += 1;
          }
        }
        return { count };
      },
      async count({ where }: { where?: Record<string, unknown> } = {}) {
        return rows.filter((r) => matchesWhere(r, where)).length;
      },
    };
  }

  const client: Record<string, unknown> = {
    user: delegate("user"),
    session: delegate("session"),
    account: delegate("account"),
    verification: delegate("verification"),
    $transaction: async (fnOrOps: ((tx: unknown) => Promise<unknown>) | Promise<unknown>[]) => {
      if (typeof fnOrOps === "function") return fnOrOps(client);
      return Promise.all(fnOrOps);
    },
  };

  return { prisma: client, tables };
}

function createOrganizationsServiceWithMocks(records: {
  invitations?: Array<Record<string, unknown>>;
  organizationSettings?: Array<Record<string, unknown>>;
  organizations?: Array<Record<string, unknown>>;
}) {
  const invitationList = records.invitations ?? [];
  const invitations = new Map(
    invitationList.map((inv) => [String(inv.id), inv]),
  );
  const orgSettingsList = records.organizationSettings ?? [];
  const orgSettings = new Map(
    orgSettingsList.map((s) => [String(s.organizationId), s]),
  );
  const organizations = new Map(
    (records.organizations ?? []).map((o) => [String(o.id), o]),
  );

  const mockPrismaService = {
    raw: {
      invitation: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          invitations.get(where.id) ?? null,
        findMany: async ({
          where,
        }: {
          where: {
            email?: { equals?: string };
            status?: string;
            expiresAt?: { gt?: Date };
          };
        }) =>
          invitationList.filter((inv) => {
            if (
              where.email?.equals &&
              String(inv.email ?? "").toLowerCase() !==
                where.email.equals.toLowerCase()
            ) {
              return false;
            }
            if (where.status && inv.status !== where.status) {
              return false;
            }
            if (where.expiresAt?.gt) {
              const exp = new Date(String(inv.expiresAt)).getTime();
              if (exp <= where.expiresAt.gt.getTime()) return false;
            }
            return true;
          }),
      },
      organizationSettings: {
        findUnique: async ({
          where,
        }: {
          where: { organizationId: string };
        }) => orgSettings.get(where.organizationId) ?? null,
        findMany: async ({
          where,
        }: {
          where: { organizationId?: { in?: string[] } };
        }) => {
          const ids = where.organizationId?.in;
          if (!ids) return orgSettingsList;
          return orgSettingsList.filter((s) =>
            ids.includes(String(s.organizationId)),
          );
        },
      },
      organization: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          organizations.get(where.id) ?? null,
      },
    },
    scoped: {},
  };

  const mockRedisService = {
    getJson: async () => null,
    setJson: async () => undefined,
  };

  const mockAnalyticsService = {
    captureDomainEvent: () => undefined,
  };

  return new OrganizationsService(
    mockPrismaService as never,
    mockRedisService as never,
    mockAnalyticsService as never,
  );
}

function createOAuthServiceWithMocks(records: {
  clients: Array<Record<string, unknown>>;
  organizations: Array<Record<string, unknown>>;
  members?: Array<{ id: string; organizationId: string; userId: string; role: string }>;
}) {
  const clients = new Map(
    records.clients.map((c) => [String(c.clientId), c]),
  );
  const organizations = new Map(
    records.organizations.map((o) => [String(o.id), o]),
  );
  const members = records.members ?? [];

  const mockPrismaService = {
    raw: {
      oAuthClient: {
        findUnique: async ({ where }: { where: { clientId: string } }) =>
          clients.get(where.clientId) ?? null,
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const entry = [...clients.values()].find((c) => c.id === where.id);
          if (!entry) return null;
          Object.assign(entry, data);
          return entry;
        },
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const created: Record<string, unknown> = {
            id: `client_${clients.size + 1}`,
            ...data,
          };
          clients.set(String(created.clientId), created);
          return created;
        },
      },
      organization: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          organizations.get(where.id) ?? null,
      },
      member: {
        findFirst: async ({
          where,
        }: {
          where: { organizationId: string; userId: string };
        }) =>
          members.find(
            (m) =>
              m.organizationId === where.organizationId &&
              m.userId === where.userId,
          ) ?? null,
        findMany: async ({
          where,
        }: {
          where: { userId: string };
        }) =>
          members
            .filter((m) => m.userId === where.userId)
            .map((m) => ({
              ...m,
              organization: organizations.get(m.organizationId) ?? {
                id: m.organizationId,
                name: m.organizationId,
                slug: m.organizationId,
              },
            })),
      },
      authSigningKey: {
        findMany: async () => [],
        create: async () => null,
      },
    },
  };

  const mockRedisService = {
    client: {
      status: "ready",
      set: async () => "OK",
      get: async () => null,
      del: async () => 1,
    },
  };

  return new OAuthProviderService(
    mockPrismaService as never,
    mockRedisService as never,
  );
}

function getAvailablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close();
        reject(new Error("Failed to resolve ephemeral port"));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

async function waitForHttpReady(url: string, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until deadline
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function stopChildProcess(proc: ChildProcess | undefined) {
  if (!proc || proc.killed || proc.exitCode !== null) return;
  proc.kill("SIGTERM");
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      if (proc.exitCode === null) proc.kill("SIGKILL");
      resolve();
    }, 3000);
    proc.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

describe("Auth Portal API & SSR End-to-End", () => {
  after(async () => {
    await closeAuthConnections();
  });

  it("exposes Better Auth Email OTP methods and formats offline OTP delivery safely", async () => {
    const apiRecord = auth.api as unknown as Record<string, unknown>;
    assert.equal(typeof apiRecord.sendVerificationOTP, "function");
    assert.equal(typeof apiRecord.checkVerificationOTP, "function");
    assert.equal(typeof apiRecord.verifyEmailOTP, "function");
    assert.equal(typeof apiRecord.signInEmailOTP, "function");
    assert.equal(typeof apiRecord.requestPasswordResetEmailOTP, "function");
    assert.equal(typeof apiRecord.resetPasswordEmailOTP, "function");

    await emailDelivery.sendEmailOtp({
      to: "cfo@apexretail.com",
      otp: "482913",
      type: "sign-in",
      expiresInMinutes: 10,
    });
  });

  it("returns sanitized public invitation previews and enforces verified email on acceptance", async () => {
    const service = createOrganizationsServiceWithMocks({
      invitations: [
        {
          id: "inv_pending_1",
          email: "maya.lin@apexretail.com",
          role: "admin",
          status: "pending",
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
          organization: {
            id: "org_1",
            name: "Apex Retail Group",
            slug: "apex-retail",
            logo: null,
          },
          user: {
            name: "Liam Vance",
            email: "liam@apexretail.com",
          },
        },
        {
          id: "inv_expired_1",
          email: "old.user@apexretail.com",
          role: "member",
          status: "pending",
          expiresAt: new Date(Date.now() - 60_000).toISOString(),
          organization: {
            id: "org_1",
            name: "Apex Retail Group",
            slug: "apex-retail",
            logo: null,
          },
          user: {
            name: "Liam Vance",
            email: "liam@apexretail.com",
          },
        },
      ],
      organizationSettings: [
        {
          organizationId: "org_1",
          features: { erp: true, pos: true, production: false },
        },
      ],
    });

    const pending = await service.getInvitationPreview("inv_pending_1");
    assert.equal(pending.id, "inv_pending_1");
    assert.equal(pending.status, "pending");
    assert.equal(pending.expired, false);
    assert.equal(pending.email, "maya.lin@apexretail.com");
    assert.equal(pending.emailMasked, "ma******@apexretail.com");
    assert.equal(pending.organization.name, "Apex Retail Group");
    assert.deepEqual(pending.grantedApps, ["Scace ERP", "Scace POS"]);

    const expired = await service.getInvitationPreview("inv_expired_1");
    assert.equal(expired.expired, true);
    assert.equal(expired.email, null);

    await assert.rejects(
      () => service.getInvitationPreview("inv_missing"),
      (err: unknown) => err instanceof NotFoundException,
    );

    await assert.rejects(
      () => service.acceptInvitation("inv_pending_1", false, {}),
      (err: unknown) => err instanceof ForbiddenException,
    );

    const myInvites = await service.listUserPendingInvitations(
      "MAYA.LIN@apexretail.com",
    );
    assert.equal(myInvites.items.length, 1);
    assert.equal(myInvites.items[0]?.id, "inv_pending_1");
    assert.equal(myInvites.items[0]?.organization.name, "Apex Retail Group");
  });

  it("previews OAuth2 PKCE consent metadata and validates redirect URI, scopes, and challenge", async () => {
    const oauthService = createOAuthServiceWithMocks({
      organizations: [
        {
          id: "org_1",
          name: "Apex Retail Group",
          slug: "apex-retail",
        },
      ],
      clients: [
        {
          id: "client_row_1",
          organizationId: "org_1",
          clientId: "Scace-web-pos",
          name: "Scace POS Terminal",
          description: "Front-counter checkout client",
          clientType: "PUBLIC",
          appCategory: "POS",
          isFirstParty: true,
          requireConsent: true,
          status: "ACTIVE",
          allowedGrantTypes: ["authorization_code"],
          redirectUris: ["https://pos.scace.io/callback"],
          allowedScopes: ["openid", "profile", "item:read", "order:posCheckout"],
        },
      ],
    });

    const tenant = {
      organizationId: "org_1",
      memberId: "mem_1",
      userId: "user_1",
      role: "owner",
    };

    const preview = await oauthService.previewAuthorizationRequest(tenant, {
      clientId: "Scace-web-pos",
      redirectUri: "https://pos.scace.io/callback",
      scope: "openid item:read",
      state: "xyz_state_123",
      codeChallenge: "a".repeat(43),
      codeChallengeMethod: "S256",
    });

    assert.equal(preview.client.clientId, "Scace-web-pos");
    assert.equal(preview.client.name, "Scace POS Terminal");
    assert.equal(preview.organization.name, "Apex Retail Group");
    assert.deepEqual(preview.scopes, ["openid", "item:read"]);
    assert.equal(preview.state, "xyz_state_123");

    await assert.rejects(
      () =>
        oauthService.previewAuthorizationRequest(tenant, {
          clientId: "Scace-web-pos",
          redirectUri: "https://evil.example.com/callback",
          codeChallenge: "a".repeat(43),
          codeChallengeMethod: "S256",
        }),
      (err: unknown) => err instanceof BadRequestException,
    );

    await assert.rejects(
      () =>
        oauthService.previewAuthorizationRequest(tenant, {
          clientId: "Scace-web-pos",
          redirectUri: "https://pos.scace.io/callback",
          scope: "erp:admin",
          codeChallenge: "a".repeat(43),
          codeChallengeMethod: "S256",
        }),
      (err: unknown) => err instanceof BadRequestException,
    );

    const crossOrgService = createOAuthServiceWithMocks({
      organizations: [
        { id: "org_1", name: "Apex Retail Group", slug: "apex-retail" },
      ],
      members: [
        { id: "mem_1", organizationId: "org_1", userId: "user_1", role: "admin" },
      ],
      clients: [
        {
          id: "client_row_mcp",
          organizationId: "org_1",
          clientId: "mcp-agent-client",
          name: "Claude Desktop MCP",
          description: "MCP client",
          clientType: "PUBLIC_PKCE",
          appCategory: "ERP_INTEGRATION",
          isFirstParty: false,
          requireConsent: true,
          status: "ACTIVE",
          allowedGrantTypes: ["authorization_code", "refresh_token"],
          redirectUris: ["http://127.0.0.1:8787/callback"],
          allowedScopes: ["openid", "item:read"],
        },
      ],
    });

    const crossOrgPreview = await crossOrgService.previewAuthorizationRequest(
      { userId: "user_1", organizationId: null },
      {
        clientId: "mcp-agent-client",
        redirectUri: "http://127.0.0.1:8787/callback",
        scope: "openid item:read",
        codeChallenge: "b".repeat(43),
        codeChallengeMethod: "S256",
      },
    );
    assert.equal(crossOrgPreview.requiresOrganizationSwitch, true);
    assert.equal(crossOrgPreview.organization.id, "org_1");

    await assert.rejects(
      () =>
        crossOrgService.previewAuthorizationRequest(
          { userId: "outsider_user", organizationId: null },
          {
            clientId: "mcp-agent-client",
            redirectUri: "http://127.0.0.1:8787/callback",
            scope: "openid item:read",
            codeChallenge: "b".repeat(43),
            codeChallengeMethod: "S256",
          },
        ),
      (err: unknown) => err instanceof BadRequestException,
    );

    const controller = new OAuthProviderController(
      crossOrgService as never,
      {} as never,
    );
    let redirectLocation = "";
    let redirectStatus = 0;
    await controller.authorizeGet(
      {
        headers: { accept: "text/html,application/xhtml+xml" },
        url: "/api/v1/oauth/authorize?client_id=mcp-agent-client&redirect_uri=http%3A%2F%2F127.0.0.1%3A8787%2Fcallback&code_challenge=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      } as never,
      {
        client_id: "mcp-agent-client",
        redirect_uri: "http://127.0.0.1:8787/callback",
      },
      {
        redirect: (url: string, status: number) => {
          redirectLocation = url;
          redirectStatus = status;
        },
      } as never,
    );
    assert.equal(redirectStatus, 302);
    assert.ok(
      redirectLocation.includes("/oauth/consent?client_id=mcp-agent-client"),
      `Expected /oauth/consent redirect, got: ${redirectLocation}`,
    );

    const erpTenantService = createOAuthServiceWithMocks({
      organizations: [
        { id: "org_1", name: "Alpha HQ", slug: "alpha-hq" },
        { id: "org_2", name: "Beta Hub", slug: "beta-hub" },
      ],
      members: [
        { id: "mem_1", organizationId: "org_1", userId: "user_1", role: "owner" },
        { id: "mem_2", organizationId: "org_2", userId: "user_1", role: "admin" },
      ],
      clients: [],
    });

    const erpPreview = await erpTenantService.previewAuthorizationRequest(
      { userId: "user_1", organizationId: "org_1" },
      {
        clientId: "scace_erp",
        redirectUri: "https://beta-hub.app.scace.io/callback",
        scope: "openid profile",
        codeChallenge: "c".repeat(43),
        codeChallengeMethod: "S256",
      },
    );
    assert.equal(erpPreview.organization.id, "org_2");
    assert.equal(erpPreview.organization.slug, "beta-hub");
    assert.equal(erpPreview.requiresOrganizationSwitch, true);

    await assert.rejects(
      () =>
        erpTenantService.previewAuthorizationRequest(
          { userId: "user_1", organizationId: "org_1" },
          {
            clientId: "scace_erp",
            redirectUri: "https://unauthorized-org.app.scace.io/callback",
            scope: "openid profile",
            codeChallenge: "c".repeat(43),
            codeChallengeMethod: "S256",
          },
        ),
      (err: unknown) => err instanceof BadRequestException,
    );
  });

  it("renders all apps/auth SSR routes, defaults API URL to https://auth.scace.io, and proxies API requests", async () => {
    const authAppDir = path.resolve(process.cwd(), "../auth");
    const serverScript = path.join(authAppDir, "server.mjs");
    const builtServerEntry = path.join(authAppDir, "dist/server/server.js");

    if (!fs.existsSync(builtServerEntry)) {
      throw new Error(
        `Missing built SSR bundle at ${builtServerEntry}. Run "bun --filter @scace/auth build" before running E2E tests.`,
      );
    }

    // 1) Verify unset API env defaults strictly to https://auth.scace.io
    const fallbackPort = await getAvailablePort();
    const fallbackEnv = { ...process.env };
    delete fallbackEnv.SCACE_API_URL;
    delete fallbackEnv.API_URL;
    delete fallbackEnv.VITE_API_URL;
    delete fallbackEnv.NGINX_PORT;
    fallbackEnv.PORT = String(fallbackPort);
    fallbackEnv.HOST = "127.0.0.1";

    const fallbackProc = spawn(process.execPath, [serverScript], {
      cwd: authAppDir,
      env: fallbackEnv,
      stdio: "pipe",
    });

    try {
      await waitForHttpReady(`http://127.0.0.1:${fallbackPort}/healthz`);
      const healthRes = await fetch(
        `http://127.0.0.1:${fallbackPort}/healthz`,
      );
      const healthJson = (await healthRes.json()) as {
        status: string;
        apiTarget: string;
      };
      assert.equal(healthJson.status, "ok");
      assert.equal(healthJson.apiTarget, "https://auth.scace.io");

      const cfgRes = await fetch(
        `http://127.0.0.1:${fallbackPort}/runtime-config.json`,
      );
      const cfgJson = (await cfgRes.json()) as { apiUrl: string };
      assert.equal(cfgJson.apiUrl, "https://auth.scace.io");
    } finally {
      await stopChildProcess(fallbackProc);
    }

    // 2) Verify SSR rendering across all routes + reverse proxy against local upstream API
    const receivedRequests: Array<{
      method: string;
      url: string;
      body: string;
    }> = [];
    const upstreamPort = await getAvailablePort();
    const upstreamServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      req.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8");
        receivedRequests.push({
          method: req.method ?? "GET",
          url: req.url ?? "/",
          body,
        });

        if (req.url === "/api/v1/organizations/invitations/inv_e2e_1") {
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              id: "inv_e2e_1",
              status: "pending",
              expired: false,
              expiresAt: new Date(Date.now() + 3600_000).toISOString(),
              role: "admin",
              email: "maya@apexretail.com",
              emailMasked: "ma**@apexretail.com",
              organization: {
                id: "org_1",
                name: "Apex Retail Group",
                slug: "apex-retail",
                logo: null,
              },
              inviter: {
                name: "Liam Vance",
                email: "liam@apexretail.com",
              },
              grantedApps: ["Scace ERP", "Scace POS"],
            }),
          );
          return;
        }

        if (req.url === "/api/auth/email-otp/send-verification-otp") {
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.setHeader(
            "Set-Cookie",
            "scace.session_token=test_tok; Path=/; Domain=auth.scace.io; HttpOnly; Secure; SameSite=None",
          );
          res.end(JSON.stringify({ success: true }));
          return;
        }

        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ ok: true }));
      });
    });

    await new Promise<void>((resolve) =>
      upstreamServer.listen(upstreamPort, "127.0.0.1", resolve),
    );

    const authPort = await getAvailablePort();
    const proxyEnv: NodeJS.ProcessEnv = {
      ...process.env,
      PORT: String(authPort),
      HOST: "127.0.0.1",
      SCACE_API_URL: `http://127.0.0.1:${upstreamPort}`,
    };
    delete proxyEnv.NGINX_PORT;

    const authProc = spawn(process.execPath, [serverScript], {
      cwd: authAppDir,
      env: proxyEnv,
      stdio: "pipe",
    });

    try {
      await waitForHttpReady(`http://127.0.0.1:${authPort}/healthz`);

      const ssrRoutes = [
        "/sign-in",
        "/sign-up",
        "/verify-email",
        "/verify-email?token=sample_tok&callbackURL=%2Fworkspaces",
        "/callback",
        "/callback?error=access_denied&error_description=User+cancelled",
        "/auth/callback",
        "/forgot-password",
        "/reset-password",
        "/verify-otp",
        "/accept-invite",
        "/accept-invite/inv_e2e_1",
        "/workspaces",
        "/create-organization",
        "/mcp",
        "/oauth/consent",
        "/oauth/device",
      ];

      for (const route of ssrRoutes) {
        const pageRes = await fetch(`http://127.0.0.1:${authPort}${route}`);
        assert.equal(pageRes.status, 200, `Expected 200 for ${route}`);
        const html = await pageRes.text();
        assert.ok(
          html.includes("Scace"),
          `Expected rendered HTML for ${route} to contain Scace branding`,
        );
      }

      const inviteRes = await fetch(
        `http://127.0.0.1:${authPort}/api/v1/organizations/invitations/inv_e2e_1`,
      );
      assert.equal(inviteRes.status, 200);
      const inviteJson = (await inviteRes.json()) as {
        organization: { name: string };
      };
      assert.equal(inviteJson.organization.name, "Apex Retail Group");

      const otpRes = await fetch(
        `http://127.0.0.1:${authPort}/api/auth/email-otp/send-verification-otp`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "maya@apexretail.com",
            type: "sign-in",
          }),
        },
      );
      assert.equal(otpRes.status, 200);
      const setCookie = otpRes.headers.get("set-cookie") ?? "";
      assert.ok(setCookie.includes("scace.session_token=test_tok"));
      assert.ok(!/;\s*Domain=/i.test(setCookie));
      assert.ok(!/;\s*Secure/i.test(setCookie));
      assert.ok(setCookie.includes("SameSite=Lax"));

      assert.equal(receivedRequests.length, 2);
      assert.equal(
        receivedRequests[1]?.url,
        "/api/auth/email-otp/send-verification-otp",
      );
      assert.deepEqual(JSON.parse(receivedRequests[1]?.body ?? "{}"), {
        email: "maya@apexretail.com",
        type: "sign-in",
      });
    } finally {
      await stopChildProcess(authProc);
      await new Promise<void>((resolve) => upstreamServer.close(() => resolve()));
    }
  });

  it("loads custom ENV_FILE and runtime overrides into prebuilt auth and docs bundles without rebuilding", async () => {
    const authAppDir = path.resolve(process.cwd(), "../auth");
    const docsAppDir = path.resolve(process.cwd(), "../docs");
    const authServerScript = path.join(authAppDir, "server.mjs");
    const docsServerScript = path.join(docsAppDir, "server.mjs");
    const builtAuthServer = path.join(authAppDir, "dist/server/server.js");
    const builtDocsServer = path.join(docsAppDir, "dist/server/server.js");

    if (!fs.existsSync(builtAuthServer) || !fs.existsSync(builtDocsServer)) {
      throw new Error(
        "Missing built @scace/auth or @scace/docs bundle. Build both before running E2E tests.",
      );
    }

    const tempDir = fs.mkdtempSync(path.join(process.cwd(), ".tmp-runtime-env-"));
    const runtimeEnvFile = path.join(tempDir, "custom.env");
    fs.writeFileSync(
      runtimeEnvFile,
      [
        "SCACE_API_URL=http://internal-api:3999",
        "SCACE_PUBLIC_API_URL=https://api.custom-corp.example",
        "TENANT_APP_DOMAIN=workspaces.custom-corp.example",
        "CUSTOMER_AUTH_DOMAIN=customers.custom-corp.example",
        "AUTH_ALLOWED_REDIRECT_ORIGINS=https://erp.custom-corp.example",
        "AUTH_PORTAL_URL=https://auth.custom-corp.example",
      ].join("\n"),
      "utf8",
    );

    const authPort = await getAvailablePort();
    const docsPort = await getAvailablePort();

    const cleanEnv = { ...process.env };
    delete cleanEnv.SCACE_API_URL;
    delete cleanEnv.API_URL;
    delete cleanEnv.VITE_API_URL;
    delete cleanEnv.SCACE_PUBLIC_API_URL;
    delete cleanEnv.PUBLIC_API_URL;
    delete cleanEnv.TENANT_APP_DOMAIN;
    delete cleanEnv.SCACE_TENANT_APP_DOMAIN;
    delete cleanEnv.CUSTOMER_AUTH_DOMAIN;
    delete cleanEnv.SCACE_CUSTOMER_AUTH_DOMAIN;
    delete cleanEnv.AUTH_ALLOWED_REDIRECT_ORIGINS;
    delete cleanEnv.AUTH_PORTAL_URL;
    delete cleanEnv.NGINX_PORT;

    const authProc = spawn(process.execPath, [authServerScript], {
      cwd: authAppDir,
      env: {
        ...cleanEnv,
        HOST: "127.0.0.1",
        PORT: String(authPort),
        ENV_FILE: runtimeEnvFile,
      },
      stdio: "pipe",
    });

    const docsProc = spawn(process.execPath, [docsServerScript], {
      cwd: docsAppDir,
      env: {
        ...cleanEnv,
        HOST: "127.0.0.1",
        PORT: String(docsPort),
        ENV_FILE: runtimeEnvFile,
      },
      stdio: "pipe",
    });

    try {
      await waitForHttpReady(`http://127.0.0.1:${authPort}/healthz`);
      await waitForHttpReady(`http://127.0.0.1:${docsPort}/healthz`);

      const authCfg = (await (
        await fetch(`http://127.0.0.1:${authPort}/runtime-config.json`)
      ).json()) as {
        apiUrl: string;
        publicApiUrl: string;
        tenantAppDomain: string;
        customerAuthDomain: string;
        allowedRedirectOrigins: string[];
      };
      assert.equal(authCfg.apiUrl, "http://internal-api:3999");
      assert.equal(authCfg.publicApiUrl, "https://api.custom-corp.example");
      assert.equal(authCfg.tenantAppDomain, "workspaces.custom-corp.example");
      assert.equal(authCfg.customerAuthDomain, "customers.custom-corp.example");
      assert.ok(
        authCfg.allowedRedirectOrigins.includes("https://erp.custom-corp.example"),
      );

      const authJs = await (
        await fetch(`http://127.0.0.1:${authPort}/runtime-config.js`)
      ).text();
      assert.ok(authJs.includes("window.__SCACE_RUNTIME_CONFIG__="));
      assert.ok(authJs.includes("https://api.custom-corp.example"));

      const authSsrHtml = await (
        await fetch(`http://127.0.0.1:${authPort}/mcp`)
      ).text();
      assert.ok(authSsrHtml.includes("https://api.custom-corp.example"));
      assert.ok(authSsrHtml.includes("window.__SCACE_RUNTIME_CONFIG__="));

      const docsCfg = (await (
        await fetch(`http://127.0.0.1:${docsPort}/runtime-config.json`)
      ).json()) as {
        apiUrl: string;
        publicApiUrl: string;
        authPortalUrl: string;
      };
      assert.equal(docsCfg.apiUrl, "http://internal-api:3999");
      assert.equal(docsCfg.publicApiUrl, "https://api.custom-corp.example");
      assert.equal(docsCfg.authPortalUrl, "https://auth.custom-corp.example");

      const docsSsrHtml = await (
        await fetch(`http://127.0.0.1:${docsPort}/`)
      ).text();
      assert.ok(docsSsrHtml.includes("window.__SCACE_DOCS_RUNTIME_CONFIG__="));
      assert.ok(docsSsrHtml.includes("https://api.custom-corp.example"));
    } finally {
      await stopChildProcess(authProc);
      await stopChildProcess(docsProc);
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("allows CORS_ALLOWED_ORIGINS domains, subdomains, and redirect domains as Better Auth callbacks without 403", async () => {
    const prevCors = process.env.CORS_ALLOWED_ORIGINS;
    const prevAuthRedirects = process.env.AUTH_ALLOWED_REDIRECT_ORIGINS;
    const prevTenantDomain = process.env.TENANT_APP_DOMAIN;
    const prevCustomerDomain = process.env.CUSTOMER_AUTH_DOMAIN;

    try {
      process.env.CORS_ALLOWED_ORIGINS =
        "https://erp.acme-corp.example/, portal.acme-corp.example, https://*.retail.acme-corp.example/";
      process.env.AUTH_ALLOWED_REDIRECT_ORIGINS = "https://sso.acme-corp.example/";
      process.env.TENANT_APP_DOMAIN = "workspaces.acme-corp.example";
      process.env.CUSTOMER_AUTH_DOMAIN = "customers.acme-corp.example";
      resetEnvCacheForTesting();

      const patterns = resolveBetterAuthTrustedOrigins({
        APP_URL: "http://localhost:3000",
        AUTH_PORTAL_URL: "https://auth.scace.io",
        BETTER_AUTH_URL: "http://localhost:3000",
        CORS_ALLOWED_ORIGINS: [
          "https://erp.acme-corp.example",
          "portal.acme-corp.example",
          "https://*.retail.acme-corp.example",
        ],
        AUTH_ALLOWED_REDIRECT_ORIGINS: ["https://sso.acme-corp.example"],
        TENANT_APP_DOMAIN: "workspaces.acme-corp.example",
        CUSTOMER_AUTH_DOMAIN: "customers.acme-corp.example",
      });
      assert.ok(patterns.includes("https://erp.acme-corp.example"));
      assert.ok(patterns.includes("https://*.erp.acme-corp.example"));
      assert.ok(patterns.includes("https://portal.acme-corp.example"));
      assert.ok(patterns.includes("http://portal.acme-corp.example"));
      assert.ok(patterns.includes("https://*.retail.acme-corp.example"));
      assert.ok(patterns.includes("https://sso.acme-corp.example"));
      assert.ok(patterns.includes("https://*.workspaces.acme-corp.example"));
      assert.ok(patterns.includes("https://*.customers.acme-corp.example"));

      assert.equal(
        isOriginAllowedByConfiguredCors("https://erp.acme-corp.example", [
          "https://erp.acme-corp.example/",
        ]),
        true,
      );
      assert.equal(
        isOriginAllowedByConfiguredCors("https://sub.erp.acme-corp.example", [
          "https://erp.acme-corp.example",
        ]),
        true,
      );
      assert.equal(
        isOriginAllowedByConfiguredCors("https://evil.attacker.example", [
          "https://erp.acme-corp.example",
        ]),
        false,
      );

      const allowedCallbacks = [
        {
          origin: "https://erp.acme-corp.example",
          callbackURL: "https://erp.acme-corp.example/auth/callback",
        },
        {
          origin: "https://branch-1.erp.acme-corp.example",
          callbackURL: "https://branch-1.erp.acme-corp.example/workspaces",
        },
        {
          origin: "https://portal.acme-corp.example",
          callbackURL: "https://portal.acme-corp.example/done",
        },
        {
          origin: "https://storefront.retail.acme-corp.example",
          callbackURL: "https://storefront.retail.acme-corp.example/callback",
        },
        {
          origin: "https://sso.acme-corp.example",
          callbackURL: "https://tenant-a.workspaces.acme-corp.example/callback",
        },
      ];

      for (const testCase of allowedCallbacks) {
        const res = await auth.handler(
          new Request("http://127.0.0.1:3000/api/auth/sign-in/email", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: testCase.origin,
              cookie: "better-auth.session_token=dummy",
            },
            body: JSON.stringify({
              email: "nonexistent-user@acme-corp.example",
              password: "SomePassword123!",
              callbackURL: testCase.callbackURL,
            }),
          }),
        );
        assert.notEqual(
          res.status,
          403,
          `Expected trusted origin/callback (${testCase.origin} -> ${testCase.callbackURL}) not to return 403, got ${res.status}`,
        );
      }

      const blockedOriginRes = await auth.handler(
        new Request("http://127.0.0.1:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://evil.attacker.example",
            cookie: "better-auth.session_token=dummy",
          },
          body: JSON.stringify({
            email: "nonexistent-user@acme-corp.example",
            password: "SomePassword123!",
            callbackURL: "https://erp.acme-corp.example/auth/callback",
          }),
        }),
      );
      assert.equal(blockedOriginRes.status, 403);

      const blockedCallbackRes = await auth.handler(
        new Request("http://127.0.0.1:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://erp.acme-corp.example",
            cookie: "better-auth.session_token=dummy",
          },
          body: JSON.stringify({
            email: "nonexistent-user@acme-corp.example",
            password: "SomePassword123!",
            callbackURL: "https://evil.attacker.example/steal",
          }),
        }),
      );
      assert.equal(blockedCallbackRes.status, 403);

      // Verify BETTER_AUTH_CORS + BETTER_AUTH_TRUSTED_ORIGINS + errorCallbackURL + SSO callback redirect sanitization
      process.env.BETTER_AUTH_CORS = "https://auth-cors.acme-corp.example/";
      process.env.BETTER_AUTH_TRUSTED_ORIGINS = "https://*.partner.acme-corp.example/";
      resetEnvCacheForTesting();

      const baCorsRes = await auth.handler(
        new Request("http://127.0.0.1:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://auth-cors.acme-corp.example",
            cookie: "better-auth.session_token=dummy",
          },
          body: JSON.stringify({
            email: "nonexistent-user@acme-corp.example",
            password: "SomePassword123!",
            callbackURL: "https://shop.partner.acme-corp.example/auth/callback",
            errorCallbackURL: "https://erp.acme-corp.example/sign-in",
          }),
        }),
      );
      assert.notEqual(
        baCorsRes.status,
        403,
        `Expected BETTER_AUTH_CORS origin and BETTER_AUTH_TRUSTED_ORIGINS callbackURL not to return 403, got ${baCorsRes.status}`,
      );

      const ssoAllowed = sanitizeAuthRedirectTarget(
        "https://erp.acme-corp.example/callback?next=/dashboard",
        {
          APP_URL: "http://localhost:3000",
          AUTH_PORTAL_URL: "https://auth.scace.io",
          BETTER_AUTH_URL: "http://localhost:3000",
          CORS_ALLOWED_ORIGINS: ["https://erp.acme-corp.example"],
          BETTER_AUTH_CORS: ["https://auth-cors.acme-corp.example"],
          TENANT_APP_DOMAIN: "workspaces.acme-corp.example",
          CUSTOMER_AUTH_DOMAIN: "customers.acme-corp.example",
        },
      );
      assert.equal(
        ssoAllowed,
        "https://erp.acme-corp.example/callback?next=/dashboard",
      );

      const ssoBlocked = sanitizeAuthRedirectTarget(
        "https://evil.attacker.example/callback",
        {
          APP_URL: "http://localhost:3000",
          AUTH_PORTAL_URL: "https://auth.scace.io",
          BETTER_AUTH_URL: "http://localhost:3000",
          CORS_ALLOWED_ORIGINS: ["https://erp.acme-corp.example"],
          TENANT_APP_DOMAIN: "workspaces.acme-corp.example",
          CUSTOMER_AUTH_DOMAIN: "customers.acme-corp.example",
        },
      );
      assert.equal(ssoBlocked, null);
    } finally {
      delete process.env.BETTER_AUTH_CORS;
      delete process.env.BETTER_AUTH_TRUSTED_ORIGINS;
      if (prevCors === undefined) delete process.env.CORS_ALLOWED_ORIGINS;
      else process.env.CORS_ALLOWED_ORIGINS = prevCors;
      if (prevAuthRedirects === undefined) delete process.env.AUTH_ALLOWED_REDIRECT_ORIGINS;
      else process.env.AUTH_ALLOWED_REDIRECT_ORIGINS = prevAuthRedirects;
      if (prevTenantDomain === undefined) delete process.env.TENANT_APP_DOMAIN;
      else process.env.TENANT_APP_DOMAIN = prevTenantDomain;
      if (prevCustomerDomain === undefined) delete process.env.CUSTOMER_AUTH_DOMAIN;
      else process.env.CUSTOMER_AUTH_DOMAIN = prevCustomerDomain;
      resetEnvCacheForTesting();
    }
  });

  it("derives sibling first-party portals safely and allows custom-domain /api/auth/sign-up/email callbackURLs without 403", async () => {
    const prevAppUrl = process.env.APP_URL;
    const prevBetterAuthUrl = process.env.BETTER_AUTH_URL;
    const prevAuthPortalUrl = process.env.AUTH_PORTAL_URL;
    const prevCors = process.env.CORS_ALLOWED_ORIGINS;
    const prevBetterAuthCors = process.env.BETTER_AUTH_CORS;
    const prevTenantDomain = process.env.TENANT_APP_DOMAIN;
    const prevCustomerDomain = process.env.CUSTOMER_AUTH_DOMAIN;

    try {
      // Negative checks: shared PaaS / public suffixes must NEVER derive sibling portals
      assert.deepEqual(
        deriveSiblingScacePortalOrigins("https://api.onrender.com"),
        [],
      );
      assert.deepEqual(
        deriveSiblingScacePortalOrigins("https://api.myorg.up.railway.app"),
        [],
      );
      assert.deepEqual(
        deriveSiblingScacePortalOrigins("https://api.co.uk"),
        [],
      );

      // Positive check: setting BETTER_AUTH_URL / APP_URL on api.<domain> derives sibling portals like auth.<domain>
      process.env.APP_URL = "https://api.scace.scryme.tech";
      process.env.BETTER_AUTH_URL = "https://api.scace.scryme.tech";
      delete process.env.AUTH_PORTAL_URL;
      delete process.env.CORS_ALLOWED_ORIGINS;
      delete process.env.BETTER_AUTH_CORS;
      process.env.TENANT_APP_DOMAIN = "app.scace.scryme.tech";
      process.env.CUSTOMER_AUTH_DOMAIN = "customers.auth.scace.scryme.tech";
      resetEnvCacheForTesting();

      const envDerivedPatterns = resolveBetterAuthTrustedOrigins({
        APP_URL: "https://api.scace.scryme.tech",
        AUTH_PORTAL_URL: "https://auth.scace.io",
        BETTER_AUTH_URL: "https://api.scace.scryme.tech",
        CORS_ALLOWED_ORIGINS: [],
        TENANT_APP_DOMAIN: "app.scace.scryme.tech",
        CUSTOMER_AUTH_DOMAIN: "customers.auth.scace.scryme.tech",
      });
      assert.ok(envDerivedPatterns.includes("https://auth.scace.scryme.tech"));
      assert.ok(envDerivedPatterns.includes("https://app.scace.scryme.tech"));
      assert.ok(envDerivedPatterns.includes("https://*.app.scace.scryme.tech"));
      assert.equal(
        isOriginAllowedByTrustedEnv("https://auth.scace.scryme.tech", {
          APP_URL: "https://api.scace.scryme.tech",
          AUTH_PORTAL_URL: "https://auth.scace.io",
          BETTER_AUTH_URL: "https://api.scace.scryme.tech",
          CORS_ALLOWED_ORIGINS: [],
          TENANT_APP_DOMAIN: "app.scace.scryme.tech",
          CUSTOMER_AUTH_DOMAIN: "customers.auth.scace.scryme.tech",
        }),
        true,
      );
      assert.equal(
        isOriginAllowedByTrustedEnv("https://evil.scace.scryme.tech", {
          APP_URL: "https://api.scace.scryme.tech",
          AUTH_PORTAL_URL: "https://auth.scace.io",
          BETTER_AUTH_URL: "https://api.scace.scryme.tech",
          CORS_ALLOWED_ORIGINS: [],
          TENANT_APP_DOMAIN: "app.scace.scryme.tech",
          CUSTOMER_AUTH_DOMAIN: "customers.auth.scace.scryme.tech",
        }),
        false,
      );

      for (const callbackURL of [
        "https://auth.scace.scryme.tech/create-organization?onboarding=signup",
        "https://auth.scace.scryme.tech/callback?next=create-organization",
      ]) {
        const res = await auth.handler(
          new Request("https://api.scace.scryme.tech/api/auth/sign-up/email", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              host: "api.scace.scryme.tech",
              origin: "https://auth.scace.scryme.tech",
              cookie: "better-auth.session_token=dummy",
            },
            body: JSON.stringify({
              name: "Test Operator",
              email: "not-a-valid-email",
              password: "SomePassword123!",
              callbackURL,
            }),
          }),
        );
        assert.notEqual(
          res.status,
          403,
          `Expected custom-domain sign-up callbackURL (${callbackURL}) not to return 403, got ${res.status}`,
        );
      }

      // Same-parent arbitrary subdomain and completely foreign domains must still return 403
      for (const evilCallback of [
        "https://evil.scace.scryme.tech/steal",
        "https://evil.attacker.example/steal",
      ]) {
        const blockedRes = await auth.handler(
          new Request("https://api.scace.scryme.tech/api/auth/sign-up/email", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              host: "api.scace.scryme.tech",
              origin: "https://auth.scace.scryme.tech",
              cookie: "better-auth.session_token=dummy",
            },
            body: JSON.stringify({
              name: "Test Operator",
              email: "not-a-valid-email",
              password: "SomePassword123!",
              callbackURL: evilCallback,
            }),
          }),
        );
        assert.equal(
          blockedRes.status,
          403,
          `Expected untrusted callbackURL (${evilCallback}) to return 403, got ${blockedRes.status}`,
        );
      }

      // Quoted CORS_ALLOWED_ORIGINS fallback when APP_URL is localhost
      process.env.APP_URL = "http://localhost:3000";
      process.env.BETTER_AUTH_URL = "http://localhost:3000";
      process.env.TENANT_APP_DOMAIN = "app.scace.io";
      process.env.CUSTOMER_AUTH_DOMAIN = "customers.auth.scace.io";
      process.env.CORS_ALLOWED_ORIGINS =
        '"https://auth.scace.scryme.tech", "https://app.scace.scryme.tech"';
      resetEnvCacheForTesting();

      const quotedCorsRes = await auth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-up/email", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            host: "api.scace.scryme.tech",
            origin: "https://auth.scace.scryme.tech",
            cookie: "better-auth.session_token=dummy",
          },
          body: JSON.stringify({
            name: "Test Operator",
            email: "not-a-valid-email",
            password: "SomePassword123!",
            callbackURL:
              "https://auth.scace.scryme.tech/create-organization?onboarding=signup",
          }),
        }),
      );
      assert.notEqual(
        quotedCorsRes.status,
        403,
        `Expected quoted CORS_ALLOWED_ORIGINS callbackURL not to return 403, got ${quotedCorsRes.status}`,
      );
    } finally {
      if (prevAppUrl === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prevAppUrl;
      if (prevBetterAuthUrl === undefined) delete process.env.BETTER_AUTH_URL;
      else process.env.BETTER_AUTH_URL = prevBetterAuthUrl;
      if (prevAuthPortalUrl === undefined) delete process.env.AUTH_PORTAL_URL;
      else process.env.AUTH_PORTAL_URL = prevAuthPortalUrl;
      if (prevCors === undefined) delete process.env.CORS_ALLOWED_ORIGINS;
      else process.env.CORS_ALLOWED_ORIGINS = prevCors;
      if (prevBetterAuthCors === undefined) delete process.env.BETTER_AUTH_CORS;
      else process.env.BETTER_AUTH_CORS = prevBetterAuthCors;
      if (prevTenantDomain === undefined) delete process.env.TENANT_APP_DOMAIN;
      else process.env.TENANT_APP_DOMAIN = prevTenantDomain;
      if (prevCustomerDomain === undefined) delete process.env.CUSTOMER_AUTH_DOMAIN;
      else process.env.CUSTOMER_AUTH_DOMAIN = prevCustomerDomain;
      resetEnvCacheForTesting();
    }
  });

  it("registers Better Auth verification model with secondaryStorage and handles /api/auth/email-otp/send-verification-otp without schema or Redis errors", async () => {
    assert.equal(auth.options.verification?.storeInDatabase, true);

    const mockRedis = new MockRedis();
    const storage = redisStorage({
      client: mockRedis as unknown as Parameters<typeof redisStorage>[0]["client"],
      keyPrefix: "test-ba:",
    });

    await storage.set("verification:otp-test", JSON.stringify({ otp: "123456" }), 60);
    assert.equal(
      await storage.get("verification:otp-test"),
      JSON.stringify({ otp: "123456" }),
    );
    assert.equal(
      await storage.getAndDelete("verification:otp-test"),
      JSON.stringify({ otp: "123456" }),
    );
    assert.equal(await storage.get("verification:otp-test"), null);
    assert.equal(await storage.increment("ratelimit:otp", 60), 1);
    assert.equal(await storage.increment("ratelimit:otp", 60), 2);
    await storage.clear();

    const prevAppUrl = process.env.APP_URL;
    const prevBetterAuthUrl = process.env.BETTER_AUTH_URL;
    try {
      process.env.APP_URL = "https://api.scace.scryme.tech";
      process.env.BETTER_AUTH_URL = "https://api.scace.scryme.tech";
      resetEnvCacheForTesting();

      for (const type of ["sign-in", "email-verification", "forget-password"] as const) {
        const res = await auth.handler(
          new Request(
            "https://api.scace.scryme.tech/api/auth/email-otp/send-verification-otp",
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                host: "api.scace.scryme.tech",
                origin: "https://auth.scace.scryme.tech",
              },
              body: JSON.stringify({
                email: "operator@apexretail.com",
                type,
              }),
            },
          ),
        );
        assert.equal(
          res.status,
          200,
          `Expected POST /api/auth/email-otp/send-verification-otp (${type}) to return 200, got ${res.status}`,
        );
        const payload = (await res.json()) as { success?: boolean };
        assert.equal(payload.success, true);
      }
    } finally {
      if (prevAppUrl === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prevAppUrl;
      if (prevBetterAuthUrl === undefined) delete process.env.BETTER_AUTH_URL;
      else process.env.BETTER_AUTH_URL = prevBetterAuthUrl;
      resetEnvCacheForTesting();
    }
  });

  it("rewrites verification and password reset email links cleanly to the Auth Portal origin", () => {
    const splitDomainEnv = {
      APP_URL: "https://api.scace.scryme.tech",
      AUTH_PORTAL_URL: "https://auth.scace.scryme.tech",
      BETTER_AUTH_URL: "https://api.scace.scryme.tech",
      CORS_ALLOWED_ORIGINS: ["https://auth.scace.scryme.tech"],
      TENANT_APP_DOMAIN: "app.scace.scryme.tech",
      CUSTOMER_AUTH_DOMAIN: "customers.auth.scace.scryme.tech",
    };

    const verifyUrl = buildPortalEmailVerificationUrl({
      betterAuthUrl:
        "https://api.scace.scryme.tech/api/auth/verify-email?token=jwt_verify_123&callbackURL=https%3A%2F%2Fauth.scace.scryme.tech%2Fcallback%3Fnext%3Dcreate-organization",
      token: "jwt_verify_123",
      env: splitDomainEnv,
    });
    const parsedVerify = new URL(verifyUrl);
    assert.equal(parsedVerify.origin, "https://auth.scace.scryme.tech");
    assert.equal(parsedVerify.pathname, "/verify-email");
    assert.equal(parsedVerify.searchParams.get("token"), "jwt_verify_123");
    assert.equal(
      parsedVerify.searchParams.get("callbackURL"),
      "https://auth.scace.scryme.tech/callback?next=create-organization",
    );

    const droppedEvilCallback = buildPortalEmailVerificationUrl({
      betterAuthUrl:
        "https://api.scace.scryme.tech/api/auth/verify-email?token=jwt_verify_456&callbackURL=https%3A%2F%2Fevil.attacker.example%2Fphish",
      token: "jwt_verify_456",
      env: splitDomainEnv,
    });
    const parsedDropped = new URL(droppedEvilCallback);
    assert.equal(parsedDropped.origin, "https://auth.scace.scryme.tech");
    assert.equal(parsedDropped.pathname, "/verify-email");
    assert.equal(parsedDropped.searchParams.get("callbackURL"), null);

    const resetUrl = buildPortalPasswordResetUrl({
      betterAuthUrl:
        "https://api.scace.scryme.tech/api/auth/reset-password/reset_tok_99?callbackURL=https%3A%2F%2Fauth.scace.scryme.tech%2Freset-password",
      token: "reset_tok_99",
      env: splitDomainEnv,
    });
    assert.equal(
      resetUrl,
      "https://auth.scace.scryme.tech/reset-password?token=reset_tok_99",
    );
  });

  it("supports end-to-end Better Auth sign-up, login blocking until verified, verification via link and 6-digit OTP, password reset, and Resend production delivery", async () => {
    const savedEnv = { ...process.env };
    const sentEmails: Array<{
      from: string;
      to: string | string[];
      subject: string;
      html: string;
      text?: string;
    }> = [];

    const mockResend: ResendLikeClient = {
      emails: {
        async send(payload) {
          sentEmails.push(payload);
          return { data: { id: `msg_${sentEmails.length}` }, error: null };
        },
      },
    };

    try {
      process.env.NODE_ENV = "production";
      process.env.APP_URL = "https://api.scace.scryme.tech";
      process.env.BETTER_AUTH_URL = "https://api.scace.scryme.tech";
      process.env.AUTH_PORTAL_URL = "https://auth.scace.scryme.tech";
      process.env.CORS_ALLOWED_ORIGINS = "https://auth.scace.scryme.tech";
      process.env.RESEND_API_KEY = "re_test_prod_key";
      process.env.RESEND_FROM_EMAIL = "Scace Auth <no-reply@mail.scace.scryme.tech>";
      resetEnvCacheForTesting();
      emailDelivery.setClientForTesting(mockResend);

      const { prisma: memPrisma } = createInMemoryBetterAuthPrisma();
      const memRedis = new MockRedis();

      const testAuth = wrapAuthWithEmailDeliveryErrors(
        betterAuth({
          appName: "Scace",
          secret: "test_better_auth_secret_minimum_32_characters_long",
          baseURL: "https://api.scace.scryme.tech",
          basePath: "/api/auth",
        trustedOrigins: ["https://auth.scace.scryme.tech", "https://api.scace.scryme.tech"],
        database: prismaAdapter(memPrisma as never, { provider: "postgresql" }),
        secondaryStorage: redisStorage({
          client: memRedis as unknown as Parameters<typeof redisStorage>[0]["client"],
          keyPrefix: "e2e-ba:",
        }),
        session: { storeSessionInDatabase: true },
        verification: { storeInDatabase: true },
        emailAndPassword: {
          enabled: true,
          autoSignIn: true,
          requireEmailVerification: true,
          async onExistingUserSignUp({ user }, request) {
            if (user.emailVerified) {
              return;
            }
            let callbackURL: string | undefined;
            if (request) {
              try {
                const parsedBody = (await request.clone().json()) as {
                  callbackURL?: unknown;
                };
                if (typeof parsedBody?.callbackURL === "string") {
                  callbackURL =
                    sanitizeAuthRedirectTarget(
                      parsedBody.callbackURL.trim(),
                      getEnv(),
                    ) ?? undefined;
                }
              } catch {
                // ignore
              }
            }
            await testAuth.api.sendVerificationEmail({
              body: {
                email: user.email,
                ...(callbackURL ? { callbackURL } : {}),
              },
            });
          },
          async sendResetPassword({ user, url, token }) {
            const resetUrl = buildPortalPasswordResetUrl({ betterAuthUrl: url, token });
            await emailDelivery.sendPasswordResetEmail({
              to: user.email,
              userName: user.name,
              resetUrl,
            });
          },
        },
        emailVerification: {
          sendOnSignUp: true,
          autoSignInAfterVerification: true,
          expiresIn: 60 * 60 * 24,
          async sendVerificationEmail({ user, url, token }) {
            const verificationUrl = buildPortalEmailVerificationUrl({
              betterAuthUrl: url,
              token,
            });
            const otp =
              user.emailVerified === true
                ? undefined
                : await issueEmailVerificationOtpSafe(() => testAuth, user.email);
            await emailDelivery.sendVerificationEmail({
              to: user.email,
              userName: user.name,
              verificationUrl,
              ...(otp ? { otp, otpExpiresInMinutes: 10 } : {}),
            });
          },
        },
        plugins: [
          bearer(),
          emailOTP({
            otpLength: 6,
            expiresIn: 600,
            allowedAttempts: 5,
            sendVerificationOnSignUp: false,
            async sendVerificationOTP({ email, otp, type }) {
              await emailDelivery.sendEmailOtp({
                to: email,
                otp,
                type,
                expiresInMinutes: 10,
              });
            },
          }),
        ],
        }),
      );

      const portalHeaders = {
        "content-type": "application/json",
        origin: "https://auth.scace.scryme.tech",
        host: "api.scace.scryme.tech",
      };

      // 1) Sign up User A -> single email contains BOTH clickable verification link and 6-digit OTP
      const signUpARes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-up/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            name: "Alice Vance",
            email: "alice@scace.scryme.tech",
            password: "StrongPassword!123",
            callbackURL: "https://auth.scace.scryme.tech/callback?next=create-organization",
          }),
        }),
      );
      assert.equal(signUpARes.status, 200);
      const signUpABody = (await signUpARes.json()) as {
        token: string | null;
        user: { id: string; emailVerified: boolean };
      };
      assert.equal(signUpABody.token, null);
      assert.equal(signUpABody.user.emailVerified, false);

      assert.equal(sentEmails.length, 1);
      assert.equal(sentEmails[0]?.from, "Scace Auth <no-reply@mail.scace.scryme.tech>");
      assert.equal(sentEmails[0]?.to, "alice@scace.scryme.tech");
      const aliceSignUpOtpMatch = sentEmails[0]?.subject.match(/^(\d{6}) — Verify your Scace email address$/);
      assert.ok(aliceSignUpOtpMatch, `Expected 6-digit OTP in sign-up verification email subject, got "${sentEmails[0]?.subject}"`);
      assert.ok(sentEmails[0]?.html.includes(aliceSignUpOtpMatch[1]!));
      assert.ok(sentEmails[0]?.text?.includes(aliceSignUpOtpMatch[1]!));
      const verifyLinkMatch = sentEmails[0]?.text?.match(
        /https:\/\/auth\.scace\.scryme\.tech\/verify-email\?[^\s]+/,
      );
      assert.ok(verifyLinkMatch, "Expected verification email to contain Auth Portal /verify-email link");
      const verifyLinkUrl = new URL(verifyLinkMatch[0]);
      const verificationToken = verifyLinkUrl.searchParams.get("token");
      assert.ok(verificationToken, "Expected JWT verification token in portal verification URL");

      // 2) Unverified sign-in must be rejected with 403 EMAIL_NOT_VERIFIED
      const blockedSignInRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-in/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "alice@scace.scryme.tech",
            password: "StrongPassword!123",
          }),
        }),
      );
      assert.equal(blockedSignInRes.status, 403);
      const blockedPayload = (await blockedSignInRes.json()) as { code?: string };
      assert.equal(blockedPayload.code, "EMAIL_NOT_VERIFIED");

      // 3) Clickable link path: Auth Portal /verify-email calls GET /api/auth/verify-email?token=...
      const verifyLinkRes = await testAuth.handler(
        new Request(
          `https://api.scace.scryme.tech/api/auth/verify-email?token=${encodeURIComponent(verificationToken)}`,
          {
            method: "GET",
            headers: {
              origin: "https://auth.scace.scryme.tech",
              host: "api.scace.scryme.tech",
            },
          },
        ),
      );
      assert.equal(verifyLinkRes.status, 200);
      const verifySetCookie = verifyLinkRes.headers.get("set-cookie") ?? "";
      assert.ok(verifySetCookie.includes("session_token="), "Expected autoSignInAfterVerification session cookie");

      const cookiePair = verifySetCookie.split(";")[0]!;
      const sessionRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/get-session", {
          method: "GET",
          headers: { cookie: cookiePair },
        }),
      );
      assert.equal(sessionRes.status, 200);
      const sessionJson = (await sessionRes.json()) as {
        user?: { email?: string; emailVerified?: boolean };
      };
      assert.equal(sessionJson.user?.email, "alice@scace.scryme.tech");
      assert.equal(sessionJson.user?.emailVerified, true);

      // 4) Verified User A can now log in cleanly
      const signInARes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-in/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "alice@scace.scryme.tech",
            password: "StrongPassword!123",
          }),
        }),
      );
      assert.equal(signInARes.status, 200);
      const signInABody = (await signInARes.json()) as {
        token?: string;
        user?: { emailVerified?: boolean };
      };
      assert.ok(signInABody.token);
      assert.equal(signInABody.user?.emailVerified, true);

      // 5) Sign up User B -> test resend link + 6-digit OTP verification flow
      const signUpBRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-up/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            name: "Bob Ochieng",
            email: "bob@scace.scryme.tech",
            password: "StrongPassword!456",
            callbackURL: "https://auth.scace.scryme.tech/callback?next=create-organization",
          }),
        }),
      );
      assert.equal(signUpBRes.status, 200);

      // Resend verification email delivers BOTH fresh clickable link AND fresh 6-digit OTP
      const emailsBeforeResend = sentEmails.length;
      const resendLinkRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/send-verification-email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "bob@scace.scryme.tech",
            callbackURL: "https://auth.scace.scryme.tech/callback?next=create-organization",
          }),
        }),
      );
      assert.equal(resendLinkRes.status, 200);
      assert.equal(sentEmails.length, emailsBeforeResend + 1);
      const resentVerificationEmail = sentEmails[sentEmails.length - 1]!;
      assert.ok(
        /https:\/\/auth\.scace\.scryme\.tech\/verify-email\?[^\s]+/.test(
          resentVerificationEmail.text ?? "",
        ),
        "Expected resent verification email to include clickable portal link",
      );
      const resentOtpMatch = resentVerificationEmail.subject.match(/^(\d{6}) — Verify your Scace email address$/);
      assert.ok(
        resentOtpMatch,
        `Expected 6-digit OTP inside resent verification email, got "${resentVerificationEmail.subject}"`,
      );
      const otpCode = resentOtpMatch[1]!;

      // Duplicate unverified sign-up attempt for User B resends verification email; already-verified User A does not spam
      const dupUnverifiedRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-up/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            name: "Bob Ochieng",
            email: "bob@scace.scryme.tech",
            password: "StrongPassword!456",
            callbackURL: "https://auth.scace.scryme.tech/callback?next=create-organization",
          }),
        }),
      );
      assert.equal(dupUnverifiedRes.status, 200);
      assert.equal(sentEmails.length, emailsBeforeResend + 2);
      const dupResentEmail = sentEmails[sentEmails.length - 1]!;
      const dupOtpMatch = dupResentEmail.subject.match(/^(\d{6}) — Verify your Scace email address$/);
      assert.ok(dupOtpMatch, "Expected OTP inside duplicate unverified sign-up email");
      const activeBobOtp = dupOtpMatch[1]!;

      const emailsBeforeVerifiedDup = sentEmails.length;
      const dupVerifiedRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-up/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            name: "Alice Vance",
            email: "alice@scace.scryme.tech",
            password: "StrongPassword!123",
          }),
        }),
      );
      assert.equal(dupVerifiedRes.status, 200);
      assert.equal(sentEmails.length, emailsBeforeVerifiedDup, "Verified user duplicate sign-up must not send extra email");

      // Wrong OTP is rejected (using standalone otpCode vs activeBobOtp)
      const badOtpCode = activeBobOtp === "000000" ? "111111" : "000000";
      const wrongOtpRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/email-otp/verify-email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "bob@scace.scryme.tech",
            otp: badOtpCode,
          }),
        }),
      );
      assert.equal(wrongOtpRes.status, 400);

      // Explicit OTP resend still works too, verify using activeBobOtp issued in verification email first:
      assert.notEqual(otpCode.length, 0);

      // Valid 6-digit OTP from verification email verifies email and issues session token
      const verifyOtpRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/email-otp/verify-email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "bob@scace.scryme.tech",
            otp: activeBobOtp,
          }),
        }),
      );
      assert.equal(verifyOtpRes.status, 200);
      const verifyOtpJson = (await verifyOtpRes.json()) as {
        status?: boolean;
        token?: string | null;
        user?: { emailVerified?: boolean };
      };
      assert.equal(verifyOtpJson.status, true);
      assert.ok(verifyOtpJson.token);
      assert.equal(verifyOtpJson.user?.emailVerified, true);

      // User B can now sign in with password
      const signInBRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-in/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "bob@scace.scryme.tech",
            password: "StrongPassword!456",
          }),
        }),
      );
      assert.equal(signInBRes.status, 200);

      // 6) Password reset link delivery via Resend + completion
      const forgotRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/request-password-reset", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "alice@scace.scryme.tech",
            redirectTo: "https://auth.scace.scryme.tech/reset-password",
          }),
        }),
      );
      assert.equal(forgotRes.status, 200);
      const resetEmail = sentEmails[sentEmails.length - 1]!;
      const resetLinkMatch = resetEmail.text?.match(
        /https:\/\/auth\.scace\.scryme\.tech\/reset-password\?token=[^\s]+/,
      );
      assert.ok(resetLinkMatch, "Expected portal /reset-password link in password reset email");
      const resetToken = new URL(resetLinkMatch[0]).searchParams.get("token")!;

      const completeResetRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/reset-password", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            token: resetToken,
            newPassword: "UpdatedStrongPassword!789",
          }),
        }),
      );
      assert.equal(completeResetRes.status, 200);

      const newPassLoginRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-in/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "alice@scace.scryme.tech",
            password: "UpdatedStrongPassword!789",
          }),
        }),
      );
      assert.equal(newPassLoginRes.status, 200);

      // 7) Production Resend failure must NOT silently return 200 on OTP endpoint
      emailDelivery.setClientForTesting({
        emails: {
          async send() {
            return {
              data: null,
              error: {
                name: "validation_error",
                statusCode: 403,
                message: "Domain not verified",
              },
            };
          },
        },
      });
      await assert.rejects(
        () =>
          emailDelivery.sendEmailOtp({
            to: "alice@scace.scryme.tech",
            otp: "123456",
            type: "sign-in",
          }),
        (err: unknown) =>
          err instanceof EmailDeliveryError &&
          err.code === "RESEND_SENDER_UNVERIFIED",
      );
      const failedOtpRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/email-otp/send-verification-otp", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            email: "alice@scace.scryme.tech",
            type: "sign-in",
          }),
        }),
      );
      assert.equal(failedOtpRes.status, 502, `Expected 502 when Resend fails in production, got ${failedOtpRes.status}`);
      const failedOtpJson = (await failedOtpRes.json()) as {
        code?: string;
        message?: string;
      };
      assert.equal(failedOtpJson.code, "RESEND_SENDER_UNVERIFIED");

      // Sign-up must also surface 502 with userCreated: true when Resend fails in production
      const failedSignUpRes = await testAuth.handler(
        new Request("https://api.scace.scryme.tech/api/auth/sign-up/email", {
          method: "POST",
          headers: portalHeaders,
          body: JSON.stringify({
            name: "Carol Mutua",
            email: "carol@scace.scryme.tech",
            password: "StrongPassword!789",
            callbackURL: "https://auth.scace.scryme.tech/callback?next=create-organization",
          }),
        }),
      );
      assert.equal(failedSignUpRes.status, 502);
      const failedSignUpJson = (await failedSignUpRes.json()) as {
        code?: string;
        userCreated?: boolean;
      };
      assert.equal(failedSignUpJson.code, "RESEND_SENDER_UNVERIFIED");
      assert.equal(failedSignUpJson.userCreated, true);
    } finally {
      emailDelivery.setClientForTesting(null);
      for (const key of Object.keys(process.env)) {
        if (!(key in savedEnv)) delete process.env[key];
      }
      for (const [key, val] of Object.entries(savedEnv)) {
        process.env[key] = val;
      }
      resetEnvCacheForTesting();
    }
  });

  it("does not silently fall back to an offline Prisma mock in production when PostgreSQL is configured", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const prodClient = createPrismaClient("postgresql://scace:pass@127.0.0.1:1/scace_db?schema=public");
    try {
      await assert.rejects(
        () => prodClient.$queryRaw`SELECT 1`,
        (err: unknown) => err instanceof Error,
      );
    } finally {
      await prodClient.$disconnect().catch(() => undefined);
      if (prevNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = prevNodeEnv;
      }
    }
  });

  it("normalizes multi-valued x-forwarded-proto and x-forwarded-host headers cleanly", () => {
    const headers: Record<string, string | string[] | undefined> = {
      "x-forwarded-proto": "https, http",
      "x-forwarded-host": "api.scace.scryme.tech, internal-proxy:3000",
    };
    normalizeForwardedProxyHeaders(headers);
    assert.equal(headers["x-forwarded-proto"], "https");
    assert.equal(headers["x-forwarded-host"], "api.scace.scryme.tech");

    const arrayHeaders: Record<string, string | string[] | undefined> = {
      "x-forwarded-proto": ["HTTPS", "http"],
      "x-forwarded-host": ["api.scace.scryme.tech", "localhost"],
    };
    normalizeForwardedProxyHeaders(arrayHeaders);
    assert.equal(arrayHeaders["x-forwarded-proto"], "https");
    assert.equal(arrayHeaders["x-forwarded-host"], "api.scace.scryme.tech");
  });
});

