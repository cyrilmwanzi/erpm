import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Fastify from "fastify";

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
