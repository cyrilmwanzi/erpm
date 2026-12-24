import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { Redis } from "ioredis";
import { getEnv } from "../config/env.js";
import { createRedisClientWithFallback, MockRedis } from "./redis-mock.js";

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public readonly client: Redis;
  public readonly isConfigured: boolean;

  constructor() {
    const env = getEnv();
    const hasRedisUrl = Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim().length > 0);
    this.isConfigured = hasRedisUrl;

    if (!hasRedisUrl) {
      this.logger.warn(" REDIS_URL not configured — using in-memory Redis mock");
      this.client = new MockRedis({
        keyPrefix: env.REDIS_KEY_PREFIX,
      }) as unknown as Redis;
      return;
    }

    const isProduction = env.NODE_ENV === "production";
    this.client = createRedisClientWithFallback(
      () =>
        new Redis(env.REDIS_URL, {
          keyPrefix: env.REDIS_KEY_PREFIX,
          maxRetriesPerRequest: 2,
          connectTimeout: 5000,
          commandTimeout: 5000,
          retryStrategy: (times) => Math.min(times * 250, 5000),
          enableReadyCheck: true,
          lazyConnect: true,
        }),
      {
        keyPrefix: env.REDIS_KEY_PREFIX,
        label: "RedisService",
        reconnect: true,
        failWhenUnavailable: isProduction,
      },
    );
  }

  async ensureConnected(): Promise<void> {
    if (this.client.status === "wait") {
      await this.client.connect();
    }
  }

  async ping(timeoutMs?: number): Promise<"PONG"> {
    const run = async (): Promise<"PONG"> => {
      await this.ensureConnected();
      return this.client.ping();
    };
    if (!timeoutMs || timeoutMs <= 0) {
      return run();
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        run(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Redis PING timed out after ${timeoutMs}ms`)),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    await this.ensureConnected();
    const raw = await this.client.get(key);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  }

  async consumeJson<T>(key: string): Promise<T | null> {
    await this.ensureConnected();
    const clientWithGetDel = this.client as unknown as {
      getdel?: (k: string) => Promise<string | null>;
    };
    if (typeof clientWithGetDel.getdel === "function") {
      const raw = await clientWithGetDel.getdel(key);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as T;
    }
    const raw = await this.client.get(key);
    if (!raw) {
      return null;
    }
    await this.client.del(key);
    return JSON.parse(raw) as T;
  }

  async setJson<T>(key: string, value: T, ttlSeconds = 300): Promise<void> {
    await this.ensureConnected();
    const serialized = JSON.stringify(value);
    if (ttlSeconds > 0) {
      await this.client.set(key, serialized, "EX", ttlSeconds);
    } else {
      await this.client.set(key, serialized);
    }
  }

  async del(key: string): Promise<void> {
    await this.ensureConnected();
    await this.client.del(key);
  }

  async invalidateOrganizationCache(
    organizationId: string,
    namespace: string,
  ): Promise<void> {
    await this.del(`org:${organizationId}:${namespace}`);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status !== "end") {
      await this.client.quit();
    }
  }
}
