import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Logger,
  Optional,
  Res,
} from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { FastifyReply } from "fastify";
import { PrismaService } from "../database/prisma.service.js";
import { scrubStringValue } from "../observability/scrubbing.utils.js";
import { RedisService } from "../redis/redis.service.js";
import { RustfsService } from "../storage/rustfs.service.js";
import { TemporalConnectionService } from "../temporal/temporal-connection.service.js";

const HEALTH_CHECK_TIMEOUT_MS = 3500;
const DEGRADED_LOG_INTERVAL_MS = 60_000;

function formatHealthError(error: unknown): string {
  if (error instanceof Error) {
    const errWithCode = error as Error & {
      code?: unknown;
      $metadata?: { httpStatusCode?: number };
    };
    const parts: string[] = [];
    if (typeof errWithCode.code === "string" && errWithCode.code.trim()) {
      parts.push(errWithCode.code.trim());
    }
    if (typeof errWithCode.$metadata?.httpStatusCode === "number") {
      parts.push(`HTTP ${errWithCode.$metadata.httpStatusCode}`);
    }
    if (error.message?.trim()) {
      parts.push(error.message.trim());
    } else if (error.name?.trim()) {
      parts.push(error.name.trim());
    }
    return scrubStringValue(parts.join(": ") || "unknown error").slice(0, 240);
  }
  return scrubStringValue(String(error ?? "unknown error")).slice(0, 240);
}

async function withTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} health check timed out after ${timeoutMs}ms`)),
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

export interface HealthCheckResponse {
  status: "ok" | "degraded";
  timestamp: string;
  services: {
    postgres: "up" | "down";
    redis: "up" | "down";
    rustfs: "up" | "down";
    temporal: "up" | "down" | "disabled";
  };
}

@Controller("api/v1/health")
export class HealthController {
  private readonly logger = new Logger(HealthController.name);
  private lastDegradedSignature: string | null = null;
  private lastDegradedLogAt = 0;

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(RedisService) private readonly redisService: RedisService,
    @Inject(RustfsService) private readonly rustfsService: RustfsService,
    @Optional()
    @Inject(TemporalConnectionService)
    private readonly temporalConnection?: TemporalConnectionService,
  ) {}

  @Get()
  @AllowAnonymous()
  async check(
    @Res({ passthrough: true }) reply?: FastifyReply,
  ): Promise<HealthCheckResponse> {
    const checks: HealthCheckResponse["services"] = {
      postgres: "down",
      redis: "down",
      rustfs: "down",
      temporal: "disabled",
    };
    const failures: string[] = [];

    const checkPostgres = async () => {
      try {
        await withTimeout(
          this.prismaService.ping(),
          HEALTH_CHECK_TIMEOUT_MS,
          "postgres",
        );
        checks.postgres = "up";
      } catch (error) {
        checks.postgres = "down";
        failures.push(`postgres=${formatHealthError(error)}`);
      }
    };

    const checkRedis = async () => {
      try {
        const pong = await withTimeout(
          this.redisService.ping(HEALTH_CHECK_TIMEOUT_MS),
          HEALTH_CHECK_TIMEOUT_MS,
          "redis",
        );
        if (pong === "PONG") {
          checks.redis = "up";
        } else {
          checks.redis = "down";
          failures.push(`redis=unexpected PING response`);
        }
      } catch (error) {
        checks.redis = "down";
        failures.push(`redis=${formatHealthError(error)}`);
      }
    };

    const checkRustfs = async () => {
      try {
        const ok = await withTimeout(
          this.rustfsService.ping(),
          HEALTH_CHECK_TIMEOUT_MS,
          "rustfs",
        );
        if (ok) {
          checks.rustfs = "up";
        } else {
          checks.rustfs = "down";
          failures.push("rustfs=ping returned false");
        }
      } catch (error) {
        checks.rustfs = "down";
        failures.push(`rustfs=${formatHealthError(error)}`);
      }
    };

    const checkTemporal = async () => {
      if (!this.temporalConnection) {
        return;
      }
      const settings = this.temporalConnection.getSettings();
      if (!settings.enabled) {
        return;
      }
      try {
        const temporalOk = await withTimeout(
          this.temporalConnection.ping(),
          HEALTH_CHECK_TIMEOUT_MS,
          "temporal",
        );
        checks.temporal = temporalOk ? "up" : "down";
      } catch {
        checks.temporal = "down";
      }
    };

    await Promise.all([
      checkPostgres(),
      checkRedis(),
      checkRustfs(),
      checkTemporal(),
    ]);

    const healthy =
      checks.postgres === "up" &&
      checks.redis === "up" &&
      checks.rustfs === "up";

    if (!healthy) {
      const signature = failures.sort().join(" | ") || "unknown dependency failure";
      const now = Date.now();
      if (
        signature !== this.lastDegradedSignature ||
        now - this.lastDegradedLogAt >= DEGRADED_LOG_INTERVAL_MS
      ) {
        this.lastDegradedSignature = signature;
        this.lastDegradedLogAt = now;
        this.logger.warn(`Health check degraded (503): ${signature}`);
      }
    } else if (this.lastDegradedSignature !== null) {
      this.logger.log("Health check recovered — all core dependencies are up.");
      this.lastDegradedSignature = null;
      this.lastDegradedLogAt = 0;
    }

    const payload: HealthCheckResponse = {
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      services: checks,
    };

    if (reply && !reply.sent) {
      reply.code(healthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    }

    return payload;
  }
}
