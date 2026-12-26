import assert from "node:assert/strict";
import { describe, it } from "node:test";
import cors from "@fastify/cors";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import { betterAuth } from "better-auth";
import { getEnv, resetEnvCacheForTesting } from "../config/env.js";
import {
  API_CORS_ALLOWED_HEADERS,
  API_CORS_EXPOSED_HEADERS,
  API_CORS_METHODS,
  applyNodeCorsHeaders,
  isApiCorsOriginAllowed,
} from "./api-cors.utils.js";
import { resolveBetterAuthTrustedOrigins } from "./trusted-origins.utils.js";

describe("API & Better Auth CORS", () => {
  it("recognizes Scace portals, wildcard tenant origins, and rejects untrusted origins", () => {
    resetEnvCacheForTesting();
    const env = getEnv();

    assert.equal(isApiCorsOriginAllowed("https://app.scace.io", env), true);
    assert.equal(isApiCorsOriginAllowed("https://pos.scace.io", env), true);
    assert.equal(isApiCorsOriginAllowed("https://production.scace.io", env), true);
    assert.equal(isApiCorsOriginAllowed("https://auth.scace.io", env), true);
    assert.equal(isApiCorsOriginAllowed("https://api.scace.io", env), true);
    assert.equal(
      isApiCorsOriginAllowed("https://bakery.app.scace.io", env),
      true,
    );
    assert.equal(
      isApiCorsOriginAllowed("https://bakery.customers.auth.scace.io", env),
      true,
    );
    assert.equal(isApiCorsOriginAllowed("https://evil.example.com", env), false);
    assert.equal(isApiCorsOriginAllowed(undefined, env), false);
  });

  it("sets Access-Control-Allow-Origin and Access-Control-Allow-Credentials on Better Auth /api/auth/get-session and preflight OPTIONS", async () => {
    resetEnvCacheForTesting();
    const env = getEnv();

    const testAuth = betterAuth({
      appName: "Scace Test",
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL || env.APP_URL,
      basePath: "/api/auth",
      trustedOrigins: () => resolveBetterAuthTrustedOrigins(getEnv()),
    });

    @Module({
      imports: [
        AuthModule.forRoot({
          auth: testAuth,
          isGlobal: true,
          disableGlobalAuthGuard: true,
          disableTrustedOriginsCors: true,
          middleware: (req, res, next) => {
            if (
              applyNodeCorsHeaders(
                req as unknown as Parameters<typeof applyNodeCorsHeaders>[0],
                res as unknown as Parameters<typeof applyNodeCorsHeaders>[1],
                getEnv(),
              )
            ) {
              return;
            }
            return next();
          },
        }),
      ],
    })
    class CorsTestModule {}

    const app = await NestFactory.create<NestFastifyApplication>(
      CorsTestModule,
      new FastifyAdapter({ ignoreTrailingSlash: true }),
      { bodyParser: false, logger: false },
    );

    await app.register(cors as never, {
      origin: (origin: string | undefined, cb: (err: Error | null, allow: boolean) => void) => {
        if (!origin) {
          cb(null, true);
          return;
        }
        cb(null, isApiCorsOriginAllowed(origin, getEnv()));
      },
      credentials: true,
      methods: API_CORS_METHODS,
      allowedHeaders: API_CORS_ALLOWED_HEADERS,
      exposedHeaders: API_CORS_EXPOSED_HEADERS,
    });

    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    try {
      const getSessionAllowed = await app.inject({
        method: "GET",
        url: "/api/auth/get-session",
        headers: {
          origin: "https://app.scace.io",
        },
      });
      assert.equal(getSessionAllowed.statusCode, 200);
      assert.equal(
        getSessionAllowed.headers["access-control-allow-origin"],
        "https://app.scace.io",
      );
      assert.equal(
        getSessionAllowed.headers["access-control-allow-credentials"],
        "true",
      );
      assert.ok(API_CORS_EXPOSED_HEADERS.includes("Content-Disposition"));
      assert.ok(API_CORS_EXPOSED_HEADERS.includes("Content-Length"));
      const exposed = String(
        getSessionAllowed.headers["access-control-expose-headers"] ?? "",
      );
      assert.ok(exposed.includes("Content-Disposition"));
      assert.ok(exposed.includes("Content-Length"));

      const getSessionTenant = await app.inject({
        method: "GET",
        url: "/api/auth/get-session",
        headers: {
          origin: "https://roastery.app.scace.io",
        },
      });
      assert.equal(getSessionTenant.statusCode, 200);
      assert.equal(
        getSessionTenant.headers["access-control-allow-origin"],
        "https://roastery.app.scace.io",
      );
      assert.equal(
        getSessionTenant.headers["access-control-allow-credentials"],
        "true",
      );

      const preflightAllowed = await app.inject({
        method: "OPTIONS",
        url: "/api/auth/get-session",
        headers: {
          origin: "https://app.scace.io",
          "access-control-request-method": "GET",
          "access-control-request-headers": "content-type,authorization",
        },
      });
      assert.equal(preflightAllowed.statusCode, 204);
      assert.equal(
        preflightAllowed.headers["access-control-allow-origin"],
        "https://app.scace.io",
      );
      assert.equal(
        preflightAllowed.headers["access-control-allow-credentials"],
        "true",
      );

      const getSessionEvil = await app.inject({
        method: "GET",
        url: "/api/auth/get-session",
        headers: {
          origin: "https://evil.example.com",
        },
      });
      assert.equal(
        getSessionEvil.headers["access-control-allow-origin"],
        undefined,
      );
    } finally {
      await app.close();
    }
  });
});
