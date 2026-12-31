import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Body, Controller, Get, Inject, Module, Post } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import { withOrganizationIsolation, type PrismaClient } from "@scace/db";
import { auth } from "./auth.config.js";
import {
  decodeJwt,
  generateAsymmetricKeyPair,
  sha256Base64Url,
  sha256Hex,
  signJwt,
  verifyJwtSignature,
} from "./crypto.utils.js";
import { MeController } from "./me.controller.js";
import { OAuthClientsController } from "./oauth-clients.controller.js";
import { OAuthClientsService } from "./oauth-clients.service.js";
import { OAuthProviderController } from "./oauth-provider.controller.js";
import { OAuthProviderService } from "./oauth-provider.service.js";
import { PatController } from "./pat.controller.js";
import { PatService } from "./pat.service.js";
import { ALL_ERP_SCOPES } from "./permissions.js";
import { UnifiedAuthGuard } from "./unified-auth.guard.js";
import { getEnv, resetEnvCacheForTesting } from "../config/env.js";
import { PrismaService } from "../database/prisma.service.js";
import { RootController } from "../health/root.controller.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import { EnterpriseExceptionFilter } from "../observability/enterprise-exception.filter.js";
import { SentryService } from "../observability/sentry.service.js";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { RedisService } from "../redis/redis.service.js";

@Controller("api/v1/mcp-test-items")
@RequireActiveOrganization()
class McpProbeController {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  @Get()
  @RequiredOrgPermissions({ item: ["read"] })
  listItems(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return {
      organizationId: tenant.organizationId,
      userId: tenant.userId,
      role: tenant.role,
      authMethod: tenant.authMethod,
      isServicePrincipal: Boolean(tenant.isServicePrincipal),
      grantedScopes: tenant.grantedScopes ?? [],
    };
  }

  @Post()
  @RequiredOrgPermissions({ item: ["create"] })
  async createItem(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: { sku?: string },
  ) {
    const audit = await this.prismaService.scoped.auditLog.create({
      data: {
        organizationId: tenant.organizationId,
        actorUserId: tenant.userId,
        action: "item.created",
        resourceType: "Item",
        resourceId: "item_1",
        metadata: { sku: body?.sku ?? "SKU-1" },
      },
    });
    return { ok: true, audit };
  }
}

function createInMemoryAuthStore() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const organizations = new Map<string, any>([
    ["org_alpha", { id: "org_alpha", name: "Alpha Org", slug: "alpha-org", logo: null }],
    ["org_beta", { id: "org_beta", name: "Beta Org", slug: "beta-org", logo: null }],
  ]);

  const users = new Map<string, any>([
    [
      "user_owner",
      {
        id: "user_owner",
        email: "owner@alpha.test",
        name: "Alpha Owner",
        emailVerified: true,
        platformRole: "USER",
      },
    ],
  ]);

  const members = new Map<string, any>([
    [
      "mem_alpha_owner",
      {
        id: "mem_alpha_owner",
        organizationId: "org_alpha",
        userId: "user_owner",
        role: "owner",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ],
  ]);

  const sessions = new Map<string, any>([
    [
      "sess_owner_token",
      {
        id: "sess_1",
        token: "sess_owner_token",
        userId: "user_owner",
        activeOrganizationId: "org_alpha",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    ],
  ]);

  const authSigningKeys: any[] = [];
  const oauthClients = new Map<string, any>();
  const oauthClientKeys = new Map<string, any>();
  const oauthAuthCodes = new Map<string, any>();
  const oauthDeviceCodes = new Map<string, any>();
  const oauthRefreshTokens = new Map<string, any>();
  const pats = new Map<string, any>();
  const devices = new Map<string, any>();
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
      if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
        if ("gt" in v && !(row[k] > (v as any).gt)) return false;
        if ("organizationId" in v && "userId" in v && k === "organizationId_userId") {
          if (
            row.organizationId !== (v as any).organizationId ||
            row.userId !== (v as any).userId
          ) {
            return false;
          }
          continue;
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
    if (table === "oAuthClient") {
      copy.keys = Array.from(oauthClientKeys.values()).filter(
        (k) => k.oauthClientId === copy.id,
      );
      copy._count = {
        keys: copy.keys.length,
        registeredDevices: Array.from(devices.values()).filter(
          (d) => d.oauthClientId === copy.id,
        ).length,
      };
    }
    if (table === "oAuthAuthorizationCode") {
      copy.user = users.get(copy.userId) ?? null;
      copy.oauthClient = oauthClients.get(copy.oauthClientId) ?? null;
    }
    if (table === "oAuthRefreshToken") {
      copy.user = copy.userId ? (users.get(copy.userId) ?? null) : null;
      copy.registeredDevice = copy.registeredDeviceId
        ? (devices.get(copy.registeredDeviceId) ?? null)
        : null;
      copy.oauthClient = oauthClients.get(copy.oauthClientId) ?? null;
    }
    if (table === "personalAccessToken") {
      copy.user = users.get(copy.userId) ?? null;
    }
    if (table === "member") {
      copy.organization = organizations.get(copy.organizationId) ?? null;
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
    findMany: async ({ where }: any = {}) => {
      return Array.from(map.values())
        .filter((row) => matchWhere(row, where))
        .map((row) => attachRelations(table, row));
    },
    create: async ({ data }: any) => {
      const id = data.id ?? nextId(table);
      const record = {
        createdAt: new Date(),
        updatedAt: new Date(),
        ...(table === "oAuthAuthorizationCode" ? { consumedAt: null } : {}),
        ...(table === "oAuthDeviceCode" ? { consumedAt: null, lastPolledAt: null } : {}),
        ...(table === "oAuthRefreshToken" ? { revokedAt: null } : {}),
        ...(table === "personalAccessToken" ? { revokedAt: null, expiresAt: null } : {}),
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
    user: makeMapDelegate("user", users),
    member: makeMapDelegate("member", members),
    session: makeMapDelegate("session", sessions),
    oAuthClient: makeMapDelegate("oAuthClient", oauthClients),
    oAuthClientKey: makeMapDelegate("oAuthClientKey", oauthClientKeys),
    oAuthAuthorizationCode: makeMapDelegate("oAuthAuthorizationCode", oauthAuthCodes),
    oAuthDeviceCode: makeMapDelegate("oAuthDeviceCode", oauthDeviceCodes),
    oAuthRefreshToken: makeMapDelegate("oAuthRefreshToken", oauthRefreshTokens),
    personalAccessToken: makeMapDelegate("personalAccessToken", pats),
    registeredDevice: makeMapDelegate("registeredDevice", devices),
    authSigningKey: {
      findFirst: async ({ where, orderBy }: any) => {
        const matches = authSigningKeys.filter((k) => matchWhere(k, where));
        if (orderBy?.createdAt === "desc") {
          matches.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return matches[0] ?? null;
      },
      findMany: async ({ where, orderBy }: any = {}) => {
        const matches = authSigningKeys.filter((k) => matchWhere(k, where));
        if (orderBy?.createdAt === "desc") {
          matches.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return matches;
      },
      create: async ({ data }: any) => {
        const rec = {
          id: nextId("sig"),
          createdAt: new Date(),
          expiresAt: null,
          ...data,
        };
        authSigningKeys.push(rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const idx = authSigningKeys.findIndex((k) => matchWhere(k, where));
        if (idx === -1) throw new Error("Not found in authSigningKey");
        const updated = { ...authSigningKeys[idx], ...data };
        authSigningKeys[idx] = updated;
        return updated;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (let i = 0; i < authSigningKeys.length; i++) {
          if (matchWhere(authSigningKeys[i], where)) {
            authSigningKeys[i] = { ...authSigningKeys[i], ...data };
            count++;
          }
        }
        return { count };
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        // Simulate Postgres FK constraint audit_log_actorUserId_fkey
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

  return { rawClient, scopedClient, auditLogs, authSigningKeys };
}

const activeStore = createInMemoryAuthStore();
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
  controllers: [
    RootController,
    MeController,
    OAuthProviderController,
    OAuthClientsController,
    PatController,
    McpProbeController,
  ],
  providers: [
    OAuthProviderService,
    OAuthClientsService,
    PatService,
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
class McpAuthTestModule {}

describe("MCP & Agent Authentication End-to-End Pipeline", () => {
  let app: NestFastifyApplication;

  before(async () => {
    app = await NestFactory.create<NestFastifyApplication>(
      McpAuthTestModule,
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

  it("exposes RFC 9728 protected resource metadata, RFC 8414 server metadata, OIDC config, and JWKS", async () => {
    const prRes = await app.inject({
      method: "GET",
      url: "/.well-known/oauth-protected-resource",
    });
    assert.equal(prRes.statusCode, 200);
    const pr = prRes.json();
    assert.ok(pr.resource);
    assert.ok(Array.isArray(pr.authorization_servers) && pr.authorization_servers.length === 1);
    assert.deepEqual(pr.bearer_methods_supported, ["header"]);
    assert.ok(pr.scopes_supported.includes("item:read"));
    assert.ok(pr.scopes_supported.includes("order:create"));

    const subPrRes = await app.inject({
      method: "GET",
      url: "/.well-known/oauth-protected-resource/api/v1",
    });
    assert.equal(subPrRes.statusCode, 200);
    assert.ok(subPrRes.json().resource.endsWith("/api/v1"));

    const asRes = await app.inject({
      method: "GET",
      url: "/.well-known/oauth-authorization-server",
    });
    assert.equal(asRes.statusCode, 200);
    const asMeta = asRes.json();
    assert.equal(asMeta.resource_indicators_supported, true);
    assert.ok(asMeta.scopes_supported.includes("customerPo:read"));
    assert.ok(asMeta.grant_types_supported.includes("authorization_code"));
    assert.ok(asMeta.grant_types_supported.includes("client_credentials"));
    assert.ok(asMeta.code_challenge_methods_supported.includes("S256"));

    const jwksRes = await app.inject({
      method: "GET",
      url: "/.well-known/jwks.json",
    });
    assert.equal(jwksRes.statusCode, 200);
    assert.ok(Array.isArray(jwksRes.json().keys) && jwksRes.json().keys.length >= 1);
  });

  it("returns RFC 9728 WWW-Authenticate Bearer header on 401 and blocks invalid Bearer fallback to session cookies", async () => {
    const unauth = await app.inject({
      method: "GET",
      url: "/api/v1/mcp-test-items",
    });
    assert.equal(unauth.statusCode, 401);
    const wwwAuth = String(unauth.headers["www-authenticate"] ?? "");
    assert.ok(wwwAuth.startsWith("Bearer resource_metadata="));
    assert.ok(wwwAuth.includes("/.well-known/oauth-protected-resource"));

    const invalidJwt = "eyJhbGciOiJFUzI1NiJ9.eyJpc3MiOiJiYWQifQ.invalidsig";
    const badBearerRes = await app.inject({
      method: "GET",
      url: "/api/v1/mcp-test-items",
      headers: {
        authorization: `Bearer ${invalidJwt}`,
        cookie: "scace.session_token=sess_owner_token",
      },
    });
    assert.equal(badBearerRes.statusCode, 401);
  });

  it("supports OAuth 2.1 Authorization Code + PKCE S256 redirect, form-urlencoded token exchange, resource indicator, refresh rotation & reuse detection", async () => {
    const metaRes = await app.inject({
      method: "GET",
      url: "/.well-known/oauth-authorization-server",
    });
    assert.equal(metaRes.statusCode, 200);
    const { issuer } = metaRes.json() as { issuer: string };
    const resourceTarget = `${issuer}/api/v1`;

    // 1. Register a PUBLIC_PKCE client using owner bearer session
    const createClientRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/oauth-clients",
      headers: {
        authorization: "Bearer sess_owner_token",
        "content-type": "application/json",
      },
      payload: {
        name: "MCP Desktop Agent",
        clientType: "PUBLIC_PKCE",
        appCategory: "OTHER",
        redirectUris: ["http://127.0.0.1:43123/callback"],
        allowedScopes: ["openid", "profile", "offline_access", "item:read"],
      },
    });
    assert.equal(createClientRes.statusCode, 201);
    const client = createClientRes.json();
    assert.ok(client.clientId.startsWith("scace_cli_"));

    // 2. GET /api/v1/oauth/authorize issues 302 redirect by default with code, state, and iss
    const verifier = "mcp_pkce_verifier_with_high_entropy_0123456789abcdef";
    const challenge = sha256Base64Url(verifier);
    const authRes = await app.inject({
      method: "GET",
      url: `/api/v1/oauth/authorize?response_type=code&client_id=${encodeURIComponent(client.clientId)}&redirect_uri=${encodeURIComponent("http://127.0.0.1:43123/callback")}&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256&state=xyz123&scope=${encodeURIComponent("openid item:read offline_access")}&resource=${encodeURIComponent(resourceTarget)}`,
      headers: {
        authorization: "Bearer sess_owner_token",
      },
    });
    assert.equal(authRes.statusCode, 302);
    const locationUrl = new URL(String(authRes.headers.location));
    assert.equal(locationUrl.searchParams.get("state"), "xyz123");
    assert.equal(locationUrl.searchParams.get("iss"), issuer);
    const code = locationUrl.searchParams.get("code")!;
    assert.ok(code.startsWith("scace_ac_"));

    // 3. Exchange code via standard application/x-www-form-urlencoded POST /api/v1/oauth/token
    const formBody = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.clientId,
      code,
      redirect_uri: "http://127.0.0.1:43123/callback",
      code_verifier: verifier,
      resource: resourceTarget,
    }).toString();

    const tokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: formBody,
    });
    assert.equal(tokenRes.statusCode, 200);
    const tokenPayload = tokenRes.json();
    assert.equal(tokenPayload.token_type, "Bearer");
    assert.ok(tokenPayload.access_token);
    assert.ok(tokenPayload.refresh_token);
    assert.ok(tokenPayload.id_token);

    // Verify JWT aud includes both issuer and RFC 8707 resource, and signature matches JWKS
    const decoded = decodeJwt(tokenPayload.access_token)!;
    assert.ok(Array.isArray(decoded.payload.aud));
    assert.ok(decoded.payload.aud.includes(resourceTarget));
    const jwksRes = await app.inject({ method: "GET", url: "/.well-known/jwks.json" });
    assert.equal(verifyJwtSignature(decoded, jwksRes.json().keys[0]), true);

    // 4. Call protected ERP route using the OAuth2 access token -> item:read allowed, item:create denied by scope
    const readRes = await app.inject({
      method: "GET",
      url: "/api/v1/mcp-test-items",
      headers: { authorization: `Bearer ${tokenPayload.access_token}` },
    });
    assert.equal(readRes.statusCode, 200);
    assert.equal(readRes.json().authMethod, "OAUTH2_ACCESS_TOKEN");

    const crossOrgRes = await app.inject({
      method: "GET",
      url: "/api/v1/mcp-test-items",
      headers: {
        authorization: `Bearer ${tokenPayload.access_token}`,
        "x-organization-id": "org_beta",
      },
    });
    assert.equal(crossOrgRes.statusCode, 403);

    const writeDeniedRes = await app.inject({
      method: "POST",
      url: "/api/v1/mcp-test-items",
      headers: {
        authorization: `Bearer ${tokenPayload.access_token}`,
        "content-type": "application/json",
      },
      payload: { sku: "SKU-DENIED" },
    });
    assert.equal(writeDeniedRes.statusCode, 403);

    // 5. Refresh token rotation & reuse detection
    const refreshRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: client.clientId,
        refresh_token: tokenPayload.refresh_token,
      }).toString(),
    });
    assert.equal(refreshRes.statusCode, 200);
    const rotated = refreshRes.json();
    assert.notEqual(rotated.refresh_token, tokenPayload.refresh_token);

    // Reusing old refresh token must fail & revoke entire token family
    const reuseRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: client.clientId,
        refresh_token: tokenPayload.refresh_token,
      }).toString(),
    });
    assert.equal(reuseRes.statusCode, 401);
    assert.equal(reuseRes.json().error, "invalid_grant");
    assert.ok(reuseRes.json().error_description);

    const rotatedAfterReuseRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: client.clientId,
        refresh_token: rotated.refresh_token,
      }).toString(),
    });
    assert.equal(rotatedAfterReuseRes.statusCode, 401);
  });

  it("supports M2M client_credentials (Basic, Post, private_key_jwt), service-principal AuditLog FK safety, introspection, and revocation", async () => {
    const metaRes = await app.inject({
      method: "GET",
      url: "/.well-known/oauth-authorization-server",
    });
    assert.equal(metaRes.statusCode, 200);
    const { token_endpoint: tokenEndpoint } = metaRes.json() as {
      token_endpoint: string;
    };

    const m2mRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/oauth-clients",
      headers: {
        authorization: "Bearer sess_owner_token",
        "content-type": "application/json",
      },
      payload: {
        name: "MCP Autonomous Agent",
        clientType: "M2M_SERVICE",
        appCategory: "ERP_INTEGRATION",
        authMethods: ["client_secret_basic", "client_secret_post", "private_key_jwt"],
        allowedScopes: ["item:read", "item:create"],
        serviceRole: "admin",
      },
    });
    assert.equal(m2mRes.statusCode, 201);
    const m2m = m2mRes.json();
    assert.ok(m2m.clientSecret);

    // 1. client_secret_basic via form-urlencoded
    const basicCreds = Buffer.from(
      `${encodeURIComponent(m2m.clientId)}:${encodeURIComponent(m2m.clientSecret)}`,
      "utf8",
    ).toString("base64");
    const basicTokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: {
        authorization: `Basic ${basicCreds}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: new URLSearchParams({
        grant_type: "client_credentials",
        scope: "item:read item:create",
      }).toString(),
    });
    assert.equal(basicTokenRes.statusCode, 200);
    const serviceToken = basicTokenRes.json().access_token;

    // 2. Service principal calls protected mutation writing AuditLog via scoped Prisma (must NOT fail FK!)
    const createItemRes = await app.inject({
      method: "POST",
      url: "/api/v1/mcp-test-items",
      headers: {
        authorization: `Bearer ${serviceToken}`,
        "content-type": "application/json",
      },
      payload: { sku: "MCP-AGENT-SKU-1" },
    });
    assert.equal(createItemRes.statusCode, 201);
    const createdAudit = createItemRes.json().audit;
    assert.equal(createdAudit.actorUserId, null);
    assert.equal(createdAudit.metadata.actorPrincipalId, `service:${m2m.clientId}`);

    // 3. private_key_jwt M2M assertion via form-urlencoded
    const kp = generateAsymmetricKeyPair("ES256", "agent-key-1");
    const addKeyRes = await app.inject({
      method: "POST",
      url: `/api/v1/auth/oauth-clients/${m2m.clientId}/keys`,
      headers: {
        authorization: "Bearer sess_owner_token",
        "content-type": "application/json",
      },
      payload: {
        name: "Agent Signing Key",
        kid: kp.kid,
        algorithm: "ES256",
        publicKeyPem: kp.publicKeyPem,
      },
    });
    assert.equal(addKeyRes.statusCode, 201);

    const nowSec = Math.floor(Date.now() / 1000);
    const assertionJwt = signJwt({
      payload: {
        iss: m2m.clientId,
        sub: m2m.clientId,
        aud: tokenEndpoint,
        jti: `jti_${Date.now()}_unique_1234`,
        iat: nowSec,
        exp: nowSec + 120,
      },
      privateKeyPem: kp.privateKeyPem,
      kid: kp.kid,
      algorithm: "ES256",
    });

    const jwtClientTokenRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "client_credentials",
        client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
        client_assertion: assertionJwt,
      }).toString(),
    });
    assert.equal(jwtClientTokenRes.statusCode, 200);
    const jwtClientAccess = jwtClientTokenRes.json().access_token;

    // Replay of same client_assertion jti must fail
    const replayRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "client_credentials",
        client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
        client_assertion: assertionJwt,
      }).toString(),
    });
    assert.equal(replayRes.statusCode, 401);

    // 4. Introspect & revoke access token
    const introspectBefore = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/introspect",
      headers: {
        authorization: `Basic ${basicCreds}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: new URLSearchParams({ token: jwtClientAccess }).toString(),
    });
    assert.equal(introspectBefore.statusCode, 200);
    assert.equal(introspectBefore.json().active, true);

    const revokeRes = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/revoke",
      headers: {
        authorization: `Basic ${basicCreds}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      payload: new URLSearchParams({ token: jwtClientAccess }).toString(),
    });
    assert.equal(revokeRes.statusCode, 200);

    const afterRevokeCall = await app.inject({
      method: "GET",
      url: "/api/v1/mcp-test-items",
      headers: { authorization: `Bearer ${jwtClientAccess}` },
    });
    assert.equal(afterRevokeCall.statusCode, 401);
  });

  it("supports PAT (scace_pat_*) Bearer and X-API-Key agent authentication with scope & organization enforcement", async () => {
    const createPatRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/pats",
      headers: {
        authorization: "Bearer sess_owner_token",
        "content-type": "application/json",
      },
      payload: {
        name: "MCP CLI Agent PAT",
        scopes: ["item:read"],
      },
    });
    assert.equal(createPatRes.statusCode, 201);
    const pat = createPatRes.json();
    assert.ok(pat.token.startsWith("scace_pat_"));

    const meRes = await app.inject({
      method: "GET",
      url: "/api/v1/me",
      headers: { "x-api-key": pat.token },
    });
    assert.equal(meRes.statusCode, 200);
    assert.equal(meRes.json().authContext.authMethod, "PAT");
    assert.equal(meRes.json().activeOrganizationId, "org_alpha");

    const allowedRead = await app.inject({
      method: "GET",
      url: "/api/v1/mcp-test-items",
      headers: { authorization: `Bearer ${pat.token}` },
    });
    assert.equal(allowedRead.statusCode, 200);

    const deniedWrite = await app.inject({
      method: "POST",
      url: "/api/v1/mcp-test-items",
      headers: {
        authorization: `Bearer ${pat.token}`,
        "content-type": "application/json",
      },
      payload: { sku: "DENIED" },
    });
    assert.equal(deniedWrite.statusCode, 403);

    const wrongOrg = await app.inject({
      method: "GET",
      url: "/api/v1/mcp-test-items",
      headers: {
        authorization: `Bearer ${pat.token}`,
        "x-organization-id": "org_beta",
      },
    });
    assert.equal(wrongOrg.statusCode, 403);

    // Reject external RFC 8707 resource target
    const badTarget = await app.inject({
      method: "POST",
      url: "/api/v1/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: "any",
        client_secret: "any",
        resource: "https://evil.example.com/api",
      }).toString(),
    });
    assert.ok(badTarget.statusCode === 400 || badTarget.statusCode === 401);
  });

  it("advertises valid ERP scopes consistent with ALL_ERP_SCOPES", () => {
    assert.ok(ALL_ERP_SCOPES.includes("item:read"));
    assert.ok(ALL_ERP_SCOPES.includes("invoice:issue"));
    assert.ok(ALL_ERP_SCOPES.includes("customerPo:create"));
    assert.ok(sha256Hex("abc").length === 64);
  });

  it("uses trusted forwarded public origin for discovery, WWW-Authenticate, DCR auth, and tokens when OAUTH_ISSUER_URL is loopback", async () => {
    const prevIssuer = process.env.OAUTH_ISSUER_URL;
    const prevAppUrl = process.env.APP_URL;
    const prevBetterAuthUrl = process.env.BETTER_AUTH_URL;
    const prevAuthPortalUrl = process.env.AUTH_PORTAL_URL;
    const prevTenantDomain = process.env.TENANT_APP_DOMAIN;

    try {
      process.env.OAUTH_ISSUER_URL = "http://localhost:3002";
      process.env.APP_URL = "http://localhost:3002";
      process.env.BETTER_AUTH_URL = "http://localhost:3002";
      process.env.AUTH_PORTAL_URL = "https://auth.scace.io";
      process.env.TENANT_APP_DOMAIN = "app.scace.io";
      resetEnvCacheForTesting();

      const forwardedHeaders = {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "api.scace.io",
      };

      const asRes = await app.inject({
        method: "GET",
        url: "/.well-known/oauth-authorization-server",
        headers: forwardedHeaders,
      });
      assert.equal(asRes.statusCode, 200);
      const asMeta = asRes.json();
      assert.equal(asMeta.issuer, "https://api.scace.io");
      assert.equal(
        asMeta.registration_endpoint,
        "https://api.scace.io/api/v1/oauth/register",
      );
      assert.equal(
        asMeta.authorization_endpoint,
        "https://api.scace.io/api/v1/oauth/authorize",
      );
      assert.equal(
        asMeta.token_endpoint,
        "https://api.scace.io/api/v1/oauth/token",
      );
      assert.equal(
        asMeta.jwks_uri,
        "https://api.scace.io/.well-known/jwks.json",
      );

      const oidcRes = await app.inject({
        method: "GET",
        url: "/.well-known/openid-configuration",
        headers: forwardedHeaders,
      });
      assert.equal(oidcRes.statusCode, 200);
      assert.equal(oidcRes.json().issuer, "https://api.scace.io");

      const prRootRes = await app.inject({
        method: "GET",
        url: "/.well-known/oauth-protected-resource",
        headers: forwardedHeaders,
      });
      assert.equal(prRootRes.statusCode, 200);
      assert.equal(prRootRes.json().resource, "https://api.scace.io");
      assert.deepEqual(prRootRes.json().authorization_servers, [
        "https://api.scace.io",
      ]);

      const prMcpRes = await app.inject({
        method: "GET",
        url: "/.well-known/oauth-protected-resource/mcp",
        headers: forwardedHeaders,
      });
      assert.equal(prMcpRes.statusCode, 200);
      assert.equal(prMcpRes.json().resource, "https://api.scace.io/mcp");
      assert.deepEqual(prMcpRes.json().authorization_servers, [
        "https://api.scace.io",
      ]);

      const unauthRes = await app.inject({
        method: "GET",
        url: "/api/v1/mcp-test-items",
        headers: forwardedHeaders,
      });
      assert.equal(unauthRes.statusCode, 401);
      const wwwAuth = String(unauthRes.headers["www-authenticate"] ?? "");
      assert.ok(
        wwwAuth.includes(
          'resource_metadata="https://api.scace.io/.well-known/oauth-protected-resource/mcp"',
        ),
        `Expected public resource_metadata URL in WWW-Authenticate, got: ${wwwAuth}`,
      );

      // Full DCR -> authorize -> token -> protected call flow under resolved public issuer
      const dcrRes = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/register",
        headers: { ...forwardedHeaders, "content-type": "application/json" },
        payload: {
          client_name: "Claude MCP Cloud",
          redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
          token_endpoint_auth_method: "none",
        },
      });
      assert.equal(dcrRes.statusCode, 201);
      const dcrClient = dcrRes.json();

      const verifier = "proxy_fallback_pkce_verifier_0123456789abcdefghijkl";
      const challenge = sha256Base64Url(verifier);
      const authzRes = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/authorize",
        headers: {
          ...forwardedHeaders,
          authorization: "Bearer sess_owner_token",
          "content-type": "application/json",
        },
        payload: {
          client_id: dcrClient.client_id,
          redirect_uri: "https://claude.ai/api/mcp/auth_callback",
          code_challenge: challenge,
          code_challenge_method: "S256",
          scope: "openid item:read",
          resource: "https://api.scace.io/mcp",
        },
      });
      assert.equal(authzRes.statusCode, 201);
      const authzJson = authzRes.json();
      assert.equal(authzJson.iss, "https://api.scace.io");
      assert.equal(
        new URL(authzJson.redirectTo).searchParams.get("iss"),
        "https://api.scace.io",
      );

      const tokRes = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/token",
        headers: {
          ...forwardedHeaders,
          "content-type": "application/x-www-form-urlencoded",
        },
        payload: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: dcrClient.client_id,
          code: authzJson.code,
          redirect_uri: "https://claude.ai/api/mcp/auth_callback",
          code_verifier: verifier,
          resource: "https://api.scace.io/mcp",
        }).toString(),
      });
      assert.equal(tokRes.statusCode, 200);
      const accessToken = tokRes.json().access_token;
      const decoded = decodeJwt(accessToken)!;
      assert.equal(decoded.payload.iss, "https://api.scace.io");
      assert.ok(
        Array.isArray(decoded.payload.aud) &&
          decoded.payload.aud.includes("https://api.scace.io/mcp"),
      );

      const protectedRes = await app.inject({
        method: "GET",
        url: "/api/v1/mcp-test-items",
        headers: {
          ...forwardedHeaders,
          authorization: `Bearer ${accessToken}`,
        },
      });
      assert.equal(protectedRes.statusCode, 200);

      // Untrusted or malformed forwarded hosts must fall back safely to configured issuer
      for (const badHeaders of [
        { "x-forwarded-proto": "https", "x-forwarded-host": "evil.example.com" },
        { "x-forwarded-proto": "javascript", "x-forwarded-host": "api.scace.io" },
        { "x-forwarded-proto": "https", "x-forwarded-host": "api.scace.io/evil" },
        { "x-forwarded-proto": "https", "x-forwarded-host": "user@api.scace.io" },
      ]) {
        const res = await app.inject({
          method: "GET",
          url: "/.well-known/oauth-authorization-server",
          headers: badHeaders,
        });
        assert.equal(res.statusCode, 200);
        assert.equal(res.json().issuer, "http://localhost:3002");
      }

      // Explicit non-loopback OAUTH_ISSUER_URL always takes precedence over forwarded headers
      process.env.OAUTH_ISSUER_URL = "https://auth.example.com";
      resetEnvCacheForTesting();
      assert.equal(getEnv().OAUTH_ISSUER_URL, "https://auth.example.com");

      const explicitRes = await app.inject({
        method: "GET",
        url: "/.well-known/oauth-authorization-server",
        headers: forwardedHeaders,
      });
      assert.equal(explicitRes.statusCode, 200);
      assert.equal(explicitRes.json().issuer, "https://auth.example.com");
      assert.equal(
        explicitRes.json().registration_endpoint,
        "https://auth.example.com/api/v1/oauth/register",
      );
    } finally {
      if (prevIssuer === undefined) delete process.env.OAUTH_ISSUER_URL;
      else process.env.OAUTH_ISSUER_URL = prevIssuer;
      if (prevAppUrl === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prevAppUrl;
      if (prevBetterAuthUrl === undefined) delete process.env.BETTER_AUTH_URL;
      else process.env.BETTER_AUTH_URL = prevBetterAuthUrl;
      if (prevAuthPortalUrl === undefined) delete process.env.AUTH_PORTAL_URL;
      else process.env.AUTH_PORTAL_URL = prevAuthPortalUrl;
      if (prevTenantDomain === undefined) delete process.env.TENANT_APP_DOMAIN;
      else process.env.TENANT_APP_DOMAIN = prevTenantDomain;
      resetEnvCacheForTesting();
    }
  });

  it("supports proxied authorize/preview, empty client_secret on public PKCE, >500-char state, RFC 8252 loopback ports, strict https callback checks, and M2M client_secret_post", async () => {
    const prevIssuer = process.env.OAUTH_ISSUER_URL;
    const prevAppUrl = process.env.APP_URL;
    const prevBetterAuthUrl = process.env.BETTER_AUTH_URL;
    const prevAuthPortalUrl = process.env.AUTH_PORTAL_URL;
    const prevTenantDomain = process.env.TENANT_APP_DOMAIN;

    process.env.OAUTH_ISSUER_URL = "http://localhost:3002";
    process.env.APP_URL = "https://app.scace.io";
    process.env.BETTER_AUTH_URL = "https://api.scace.io";
    process.env.AUTH_PORTAL_URL = "https://auth.scace.io";
    process.env.TENANT_APP_DOMAIN = "app.scace.io";
    resetEnvCacheForTesting();

    const forwardedHeaders = {
      "x-forwarded-proto": "https",
      "x-forwarded-host": "api.scace.io",
    };

    try {
      // 1) DCR client with both loopback and external https callback
      const dcrRes = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/register",
        headers: { ...forwardedHeaders, "content-type": "application/json" },
        payload: {
          client_name: "External Agent Regression",
          redirect_uris: [
            "http://127.0.0.1:8787/callback",
            "https://chat.openai.com/aip/g-test/oauth/callback",
          ],
          grant_types: ["authorization_code", "refresh_token"],
          token_endpoint_auth_method: "none",
          scope: "openid item:read",
        },
      });
      assert.equal(dcrRes.statusCode, 201);
      const dcrClient = dcrRes.json();

      const verifier = "v".repeat(50);
      const challenge = sha256Base64Url(verifier);
      const longState = "s".repeat(900);

      // 2) authorize/preview accepts proxied resource indicator, >500-char state, and RFC 8252 loopback port variance
      const previewOk = await app.inject({
        method: "GET",
        url: `/api/v1/oauth/authorize/preview?${new URLSearchParams({
          client_id: dcrClient.client_id,
          redirect_uri: "http://127.0.0.1:49999/callback",
          state: longState,
          resource: "https://api.scace.io/mcp",
          code_challenge: challenge,
          code_challenge_method: "S256",
          scope: "openid item:read",
        }).toString()}`,
        headers: {
          ...forwardedHeaders,
          authorization: "Bearer sess_owner_token",
        },
      });
      assert.equal(previewOk.statusCode, 200);
      assert.equal(previewOk.json().state, longState);

      // 3) authorize/preview strictly rejects mismatched https callback path
      const previewBadHttps = await app.inject({
        method: "GET",
        url: `/api/v1/oauth/authorize/preview?${new URLSearchParams({
          client_id: dcrClient.client_id,
          redirect_uri: "https://chat.openai.com/aip/evil/oauth/callback",
          code_challenge: challenge,
          code_challenge_method: "S256",
        }).toString()}`,
        headers: {
          ...forwardedHeaders,
          authorization: "Bearer sess_owner_token",
        },
      });
      assert.equal(previewBadHttps.statusCode, 400);

      // 4) authorize with empty resource param and ephemeral loopback port + long state
      const authzRes = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/authorize",
        headers: {
          ...forwardedHeaders,
          authorization: "Bearer sess_owner_token",
          "content-type": "application/json",
        },
        payload: {
          client_id: dcrClient.client_id,
          redirect_uri: "http://127.0.0.1:49999/callback",
          state: longState,
          resource: "",
          code_challenge: challenge,
          code_challenge_method: "S256",
          scope: "openid item:read",
        },
      });
      assert.equal(authzRes.statusCode, 201);
      const authzCode = authzRes.json().code;

      // 5) Token exchange succeeds when public PKCE client sends empty client_secret=
      const tokRes = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/token",
        headers: {
          ...forwardedHeaders,
          "content-type": "application/x-www-form-urlencoded",
        },
        payload: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: dcrClient.client_id,
          client_secret: "",
          code: authzCode,
          redirect_uri: "http://127.0.0.1:49999/callback",
          code_verifier: verifier,
        }).toString(),
      });
      assert.equal(tokRes.statusCode, 200);
      assert.ok(tokRes.json().access_token);

      // 6) M2M_SERVICE client defaults include client_secret_post and reject empty secret
      const createM2mRes = await app.inject({
        method: "POST",
        url: "/api/v1/auth/oauth-clients",
        headers: {
          ...forwardedHeaders,
          authorization: "Bearer sess_owner_token",
          "content-type": "application/json",
        },
        payload: {
          name: "M2M Form Post Worker",
          clientType: "M2M_SERVICE",
          allowedScopes: ["item:read"],
          serviceRole: "member",
        },
      });
      assert.equal(createM2mRes.statusCode, 201);
      const m2mClient = createM2mRes.json();
      assert.ok(m2mClient.authMethods.includes("client_secret_post"));

      const m2mEmptySecret = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/token",
        headers: {
          ...forwardedHeaders,
          "content-type": "application/x-www-form-urlencoded",
        },
        payload: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: m2mClient.clientId,
          client_secret: "",
          scope: "item:read",
        }).toString(),
      });
      assert.equal(m2mEmptySecret.statusCode, 401);

      const m2mPostOk = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/token",
        headers: {
          ...forwardedHeaders,
          "content-type": "application/x-www-form-urlencoded",
        },
        payload: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: m2mClient.clientId,
          client_secret: m2mClient.clientSecret,
          scope: "item:read",
        }).toString(),
      });
      assert.equal(m2mPostOk.statusCode, 200);
      const m2mAccessToken = m2mPostOk.json().access_token;
      assert.ok(m2mAccessToken);

      // Verify GET /api/v1/me resolves successfully with access token even without forwarded headers
      const meWithoutForwarded = await app.inject({
        method: "GET",
        url: "/api/v1/me",
        headers: {
          authorization: `Bearer ${m2mAccessToken}`,
        },
      });
      assert.equal(meWithoutForwarded.statusCode, 200);
      const meBody = meWithoutForwarded.json();
      assert.equal(meBody.authContext?.authMethod, "OAUTH2_ACCESS_TOKEN");
      assert.deepEqual(meBody.activePermissions?.item, ["read"]);
      assert.deepEqual(meBody.activePermissions?.order, []);
      assert.deepEqual(meBody.activePermissions?.organizationSettings, []);

      // Service principal M2M token must be rejected from interactive OAuth2 authorize/preview
      const spPreviewRes = await app.inject({
        method: "GET",
        url: `/api/v1/oauth/authorize/preview?${new URLSearchParams({
          client_id: dcrClient.client_id,
          redirect_uri: "http://127.0.0.1:49999/callback",
          code_challenge: challenge,
          code_challenge_method: "S256",
        }).toString()}`,
        headers: {
          ...forwardedHeaders,
          authorization: `Bearer ${m2mAccessToken}`,
        },
      });
      assert.equal(spPreviewRes.statusCode, 403);
    } finally {
      if (prevIssuer === undefined) delete process.env.OAUTH_ISSUER_URL;
      else process.env.OAUTH_ISSUER_URL = prevIssuer;
      if (prevAppUrl === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prevAppUrl;
      if (prevBetterAuthUrl === undefined) delete process.env.BETTER_AUTH_URL;
      else process.env.BETTER_AUTH_URL = prevBetterAuthUrl;
      if (prevAuthPortalUrl === undefined) delete process.env.AUTH_PORTAL_URL;
      else process.env.AUTH_PORTAL_URL = prevAuthPortalUrl;
      if (prevTenantDomain === undefined) delete process.env.TENANT_APP_DOMAIN;
      else process.env.TENANT_APP_DOMAIN = prevTenantDomain;
      resetEnvCacheForTesting();
    }
  });

  it("recovers from undecryptable or expired primary signing keys, merges fallback keys into JWKS, and sends clean 302 HTML authorize redirects", async () => {
    // 1. HTML GET /api/v1/oauth/authorize sends a single clean 302 redirect to consent UI
    const htmlAuthRes = await app.inject({
      method: "GET",
      url: "/api/v1/oauth/authorize?response_type=code&client_id=scace_dcr_test123&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&prompt=consent",
      headers: {
        accept: "text/html,application/xhtml+xml",
      },
    });
    assert.equal(htmlAuthRes.statusCode, 302);
    const consentLocation = String(htmlAuthRes.headers.location ?? "");
    assert.ok(consentLocation.includes("/oauth/consent?"));
    assert.ok(consentLocation.includes("client_id=scace_dcr_test123"));

    // Register an M2M client to exercise token minting & immediate verification
    const clientRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/oauth-clients",
      headers: {
        authorization: "Bearer sess_owner_token",
        "content-type": "application/json",
      },
      payload: {
        name: "Key Rotation Regression Client",
        clientType: "M2M_SERVICE",
        allowedScopes: ["item:read"],
        serviceRole: "member",
      },
    });
    assert.equal(clientRes.statusCode, 201);
    const m2m = clientRes.json();

    const mintAndVerify = async () => {
      const tokenRes = await app.inject({
        method: "POST",
        url: "/api/v1/oauth/token",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        payload: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: m2m.clientId,
          client_secret: m2m.clientSecret,
          scope: "item:read",
        }).toString(),
      });
      assert.equal(tokenRes.statusCode, 200);
      const accessToken = tokenRes.json().access_token;
      const decoded = decodeJwt(accessToken)!;
      const probeRes = await app.inject({
        method: "GET",
        url: "/api/v1/mcp-test-items",
        headers: { authorization: `Bearer ${accessToken}` },
      });
      assert.equal(probeRes.statusCode, 200);
      return { accessToken, kid: String(decoded.header.kid) };
    };

    // 2. Undecryptable DB primary signing key (simulates rotated/ephemeral encryption secret)
    const staleKp = generateAsymmetricKeyPair("ES256", "scace-stale-undecryptable");
    activeStore.authSigningKeys.splice(
      0,
      activeStore.authSigningKeys.length,
      {
        id: "sig_stale_undecryptable",
        kid: staleKp.kid,
        algorithm: "ES256",
        publicJwk: staleKp.publicJwk,
        encryptedPrivateKeyPem: "corrupted:not-decryptable-with-current-secret",
        isPrimary: true,
        isActive: true,
        expiresAt: null,
        createdAt: new Date(Date.now() + 60_000),
      },
    );

    const afterCorrupt = await mintAndVerify();
    assert.notEqual(afterCorrupt.kid, staleKp.kid);
    const demotedRow = activeStore.authSigningKeys.find(
      (k: any) => k.id === "sig_stale_undecryptable",
    );
    assert.equal(demotedRow.isPrimary, false);
    const jwksAfterCorrupt = (
      await app.inject({ method: "GET", url: "/.well-known/jwks.json" })
    ).json();
    assert.ok(jwksAfterCorrupt.keys.some((k: any) => k.kid === afterCorrupt.kid));

    // 3. Expired DB primary signing key is skipped and rotated
    const expiredKp = generateAsymmetricKeyPair("ES256", "scace-expired-primary");
    activeStore.authSigningKeys.splice(
      0,
      activeStore.authSigningKeys.length,
      {
        id: "sig_expired_primary",
        kid: expiredKp.kid,
        algorithm: "ES256",
        publicJwk: expiredKp.publicJwk,
        encryptedPrivateKeyPem: "irrelevant-expired",
        isPrimary: true,
        isActive: true,
        expiresAt: new Date(Date.now() - 60_000),
        createdAt: new Date(Date.now() + 120_000),
      },
    );

    const afterExpired = await mintAndVerify();
    assert.notEqual(afterExpired.kid, expiredKp.kid);

    // 4. Fallback in-memory key is advertised in JWKS even when another active DB row exists
    const legacyKp = generateAsymmetricKeyPair("ES256", "scace-legacy-other");
    activeStore.authSigningKeys.splice(
      0,
      activeStore.authSigningKeys.length,
      {
        id: "sig_legacy_other",
        kid: legacyKp.kid,
        algorithm: "ES256",
        publicJwk: legacyKp.publicJwk,
        encryptedPrivateKeyPem: "corrupted:triggers-rotation",
        isPrimary: true,
        isActive: true,
        expiresAt: null,
        createdAt: new Date(Date.now() + 180_000),
      },
    );

    const originalCreate = activeStore.rawClient.authSigningKey.create;
    activeStore.rawClient.authSigningKey.create = async () => {
      throw new Error("Simulated DB write failure");
    };
    try {
      const afterFallback = await mintAndVerify();
      assert.ok(afterFallback.kid.startsWith("scace-ephem-"));
      const jwksAfterFallback = (
        await app.inject({ method: "GET", url: "/.well-known/jwks.json" })
      ).json();
      assert.ok(jwksAfterFallback.keys.some((k: any) => k.kid === afterFallback.kid));
      assert.ok(jwksAfterFallback.keys.some((k: any) => k.kid === legacyKp.kid));
    } finally {
      activeStore.rawClient.authSigningKey.create = originalCreate;
    }
  });
});
