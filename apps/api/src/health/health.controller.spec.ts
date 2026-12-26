import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
  it("returns status ok when all dependencies are up", async () => {
    const mockPrisma = {
      ping: async () => true,
    } as any;
    const mockRedis = {
      ping: async () => "PONG" as const,
    } as any;
    const mockRustfs = {
      ping: async () => true,
    } as any;

    const controller = new HealthController(mockPrisma, mockRedis, mockRustfs);
    const result = await controller.check();

    assert.equal(result.status, "ok");
    assert.equal(result.services.postgres, "up");
    assert.equal(result.services.redis, "up");
    assert.equal(result.services.rustfs, "up");
    assert.equal(result.services.temporal, "disabled");
  });

  it("throws ServiceUnavailableException with degraded service names and errors when a service fails", async () => {
    const mockPrisma = {
      ping: async () => true,
    } as any;
    const mockRedis = {
      ping: async () => {
        throw new Error("ECONNREFUSED 127.0.0.1:6379");
      },
    } as any;
    const mockRustfs = {
      ping: async () => true,
    } as any;

    const controller = new HealthController(mockPrisma, mockRedis, mockRustfs);

    await assert.rejects(
      async () => controller.check(),
      (err: unknown) => {
        assert.ok(err instanceof ServiceUnavailableException);
        const resp = err.getResponse() as any;
        assert.equal(resp.status, "degraded");
        assert.equal(resp.services.postgres, "up");
        assert.equal(resp.services.redis, "down");
        assert.equal(resp.services.rustfs, "up");
        assert.ok(resp.message.includes("redis down"));
        assert.equal(resp.errors?.redis, "ECONNREFUSED 127.0.0.1:6379");
        return true;
      },
    );
  });

  it("returns status ok on liveness check without running dependency checks", () => {
    const controller = new HealthController({} as any, {} as any, {} as any);
    const live = controller.live();
    assert.equal(live.status, "ok");
    assert.ok(live.timestamp);
  });
});
