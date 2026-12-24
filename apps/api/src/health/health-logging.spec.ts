import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Logger } from "@nestjs/common";
import Fastify, { type FastifyReply } from "fastify";
import type { PrismaService } from "../database/prisma.service.js";
import type { RedisService } from "../redis/redis.service.js";
import type { RustfsService } from "../storage/rustfs.service.js";
import { HealthController } from "./health.controller.js";

function createMockReply() {
  let statusCode = 200;
  const reply = {
    sent: false,
    code(code: number) {
      statusCode = code;
      return reply;
    },
  };
  return {
    reply: reply as unknown as FastifyReply,
    getStatusCode: () => statusCode,
  };
}

describe("Health Logging Suppression", () => {
  it("silences request and response logs on health check endpoints while preserving other routes", async () => {
    const logs: string[] = [];
    const stream = {
      write(chunk: string) {
        logs.push(chunk);
      },
    };

    const fastify = Fastify({
      logger: {
        level: "info",
        stream,
      },
    });

    const isHealthCheckUrl = (url?: string): boolean => {
      if (!url) return false;
      const firstPart = url.split("?")[0];
      const pathname = (firstPart ? firstPart.replace(/\/+$/, "") : "") || "/";
      return (
        pathname === "/api/v1/health" ||
        pathname.startsWith("/api/v1/health/") ||
        pathname === "/health" ||
        pathname === "/healthz" ||
        pathname === "/live" ||
        pathname === "/ready" ||
        pathname === "/api/auth/ok"
      );
    };

    fastify.addHook("onRoute", (routeOptions) => {
      if (isHealthCheckUrl(routeOptions.url)) {
        routeOptions.logLevel = "silent";
      }
    });

    fastify.addHook("onRequest", async (request) => {
      if (isHealthCheckUrl(request.raw.url ?? request.url)) {
        (request as unknown as { log: typeof fastify.log }).log =
          fastify.log.child({}, { level: "silent" });
      }
    });

    fastify.get("/api/v1/health", async () => ({ status: "ok" }));
    fastify.get("/healthz", async () => ({ status: "ok" }));
    fastify.get("/api/v1/me", async () => ({ user: "test" }));

    await fastify.inject({ method: "GET", url: "/api/v1/health" });
    await fastify.inject({ method: "GET", url: "/healthz" });

    assert.equal(
      logs.length,
      0,
      `Expected zero logs for health endpoints, but got: ${logs.join("")}`,
    );

    await fastify.inject({ method: "GET", url: "/api/v1/me" });

    assert.ok(
      logs.length > 0,
      "Expected application endpoint to produce logs, but got zero logs",
    );
    assert.ok(
      logs.some((l) => l.includes("incoming request") || l.includes("request completed")),
      "Expected incoming/completed request log for /api/v1/me",
    );
  });
});

describe("HealthController", () => {
  it("returns 200 ok with all core services up", async () => {
    const controller = new HealthController(
      { ping: async () => true } as unknown as PrismaService,
      { ping: async () => "PONG" } as unknown as RedisService,
      { ping: async () => true } as unknown as RustfsService,
    );
    const { reply, getStatusCode } = createMockReply();

    const result = await controller.check(reply);

    assert.equal(getStatusCode(), 200);
    assert.equal(result.status, "ok");
    assert.deepEqual(result.services, {
      postgres: "up",
      redis: "up",
      rustfs: "up",
      temporal: "disabled",
    });
    assert.ok(result.timestamp);
  });

  it("returns 503 degraded without throwing, throttles warnings, scrubs secrets, and logs recovery", async () => {
    let redisHealthy = false;
    let rustfsHealthy = false;

    const controller = new HealthController(
      { ping: async () => true } as unknown as PrismaService,
      {
        ping: async () => {
          if (!redisHealthy) {
            throw Object.assign(
              new Error("connect ECONNREFUSED redis://user:supersecret@redis:6379"),
              { code: "ECONNREFUSED" },
            );
          }
          return "PONG";
        },
      } as unknown as RedisService,
      {
        ping: async () => {
          if (!rustfsHealthy) {
            throw Object.assign(new Error("Access Denied"), {
              name: "AccessDenied",
              code: "AccessDenied",
              $metadata: { httpStatusCode: 403 },
            });
          }
          return true;
        },
      } as unknown as RustfsService,
    );

    const warnings: string[] = [];
    const infos: string[] = [];
    const origWarn = Logger.prototype.warn;
    const origLog = Logger.prototype.log;
    Logger.prototype.warn = function (message: unknown) {
      warnings.push(String(message));
    };
    Logger.prototype.log = function (message: unknown) {
      infos.push(String(message));
    };

    try {
      const first = createMockReply();
      const firstPayload = await controller.check(first.reply);

      assert.equal(first.getStatusCode(), 503);
      assert.equal(firstPayload.status, "degraded");
      assert.deepEqual(firstPayload.services, {
        postgres: "up",
        redis: "down",
        rustfs: "down",
        temporal: "disabled",
      });
      assert.equal(warnings.length, 1);
      assert.ok(warnings[0]?.includes("redis="));
      assert.ok(warnings[0]?.includes("rustfs="));
      assert.ok(warnings[0]?.includes("HTTP 403"));
      assert.ok(
        !warnings[0]?.includes("supersecret"),
        `Expected secret to be scrubbed from warning, got: ${warnings[0]}`,
      );
      assert.equal(
        JSON.stringify(firstPayload).includes("supersecret"),
        false,
        "Health payload must not leak internal error details",
      );

      const second = createMockReply();
      const secondPayload = await controller.check(second.reply);
      assert.equal(second.getStatusCode(), 503);
      assert.equal(secondPayload.status, "degraded");
      assert.equal(
        warnings.length,
        1,
        "Identical repeated degraded check should be throttled",
      );

      redisHealthy = true;
      rustfsHealthy = true;

      const recovered = createMockReply();
      const recoveredPayload = await controller.check(recovered.reply);
      assert.equal(recovered.getStatusCode(), 200);
      assert.equal(recoveredPayload.status, "ok");
      assert.equal(infos.length, 1);
      assert.ok(infos[0]?.toLowerCase().includes("recovered"));
    } finally {
      Logger.prototype.warn = origWarn;
      Logger.prototype.log = origLog;
    }
  });
});

