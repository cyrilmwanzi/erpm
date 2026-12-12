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
import { redisStorage } from "@better-auth/redis-storage";
import { auth, closeAuthConnections } from "./auth.config.js";
import { OAuthProviderController } from "./oauth-provider.controller.js";
import { OAuthProviderService } from "./oauth-provider.service.js";
import { emailDelivery } from "../email/email.service.js";
import { resetEnvCacheForTesting } from "../config/env.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { MockRedis } from "../redis/redis-mock.js";
import {
  deriveSiblingScacePortalOrigins,
  isOriginAllowedByConfiguredCors,
  isOriginAllowedByTrustedEnv,
  resolveBetterAuthTrustedOrigins,
  sanitizeAuthRedirectTarget,
} from "./trusted-origins.utils.js";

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
    assert.deepEqual(pending.grantedApps, ["Vektor ERP", "Scace POS"]);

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
          clientId: "vektor-web-pos",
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
      clientId: "vektor-web-pos",
      redirectUri: "https://pos.scace.io/callback",
      scope: "openid item:read",
      state: "xyz_state_123",
      codeChallenge: "a".repeat(43),
      codeChallengeMethod: "S256",
    });

    assert.equal(preview.client.clientId, "vektor-web-pos");
    assert.equal(preview.client.name, "Scace POS Terminal");
    assert.equal(preview.organization.name, "Apex Retail Group");
    assert.deepEqual(preview.scopes, ["openid", "item:read"]);
    assert.equal(preview.state, "xyz_state_123");

    await assert.rejects(
      () =>
        oauthService.previewAuthorizationRequest(tenant, {
          clientId: "vektor-web-pos",
          redirectUri: "https://evil.example.com/callback",
          codeChallenge: "a".repeat(43),
          codeChallengeMethod: "S256",
        }),
      (err: unknown) => err instanceof BadRequestException,
    );

    await assert.rejects(
      () =>
        oauthService.previewAuthorizationRequest(tenant, {
          clientId: "vektor-web-pos",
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
  });

  it("renders all apps/auth SSR routes, defaults API URL to https://auth.scace.io, and proxies API requests", async () => {
    const authAppDir = path.resolve(process.cwd(), "../auth");
    const serverScript = path.join(authAppDir, "server.mjs");
    const builtServerEntry = path.join(authAppDir, "dist/server/server.js");

    if (!fs.existsSync(builtServerEntry)) {
      throw new Error(
        `Missing built SSR bundle at ${builtServerEntry}. Run "pnpm --filter @scace/auth build" before running E2E tests.`,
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
              grantedApps: ["Vektor ERP", "Scace POS"],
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
});

