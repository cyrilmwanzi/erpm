import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import { PrismaService } from "../database/prisma.service.js";
import { RedisService } from "../redis/redis.service.js";
import { RustfsService } from "../storage/rustfs.service.js";
import { TemporalConnectionService } from "../temporal/temporal-connection.service.js";

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutMsg: string,
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      const timer = setTimeout(() => reject(new Error(timeoutMsg)), ms);
      if (typeof timer === "object" && timer && "unref" in timer) {
        (timer as { unref: () => void }).unref();
      }
    }),
  ]);
}

@Controller("api/v1/health")
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(RedisService) private readonly redisService: RedisService,
    @Inject(RustfsService) private readonly rustfsService: RustfsService,
    @Optional()
    @Inject(TemporalConnectionService)
    private readonly temporalConnection?: TemporalConnectionService,
  ) {}

  @Get("live")
  @AllowAnonymous()
  @HttpCode(HttpStatus.OK)
  live() {
    return { status: "ok", timestamp: new Date().toISOString() };
  }

  @Get("ready")
  @AllowAnonymous()
  @HttpCode(HttpStatus.OK)
  async ready() {
    return this.check();
  }

  @Get()
  @AllowAnonymous()
  @HttpCode(HttpStatus.OK)
  async check() {
    const checks = {
      postgres: "down" as "up" | "down",
      redis: "down" as "up" | "down",
      rustfs: "down" as "up" | "down",
      temporal: "disabled" as "up" | "down" | "disabled",
    };
    const errors: Record<string, string> = {};

    try {
      await withTimeout(
        this.prismaService.ping(),
        3000,
        "PostgreSQL ping timed out after 3000ms",
      );
      checks.postgres = "up";
    } catch (err) {
      checks.postgres = "down";
      const msg = err instanceof Error ? err.message : String(err);
      errors.postgres = msg;
      this.logger.warn(`Health check: PostgreSQL ping failed: ${msg}`);
    }

    try {
      const pong = await withTimeout(
        this.redisService.ping(),
        3000,
        "Redis ping timed out after 3000ms",
      );
      checks.redis = pong === "PONG" ? "up" : "down";
      if (checks.redis !== "up") {
        errors.redis = `Unexpected response: ${pong}`;
        this.logger.warn(
          `Health check: Redis ping returned unexpected status: ${pong}`,
        );
      }
    } catch (err) {
      checks.redis = "down";
      const msg = err instanceof Error ? err.message : String(err);
      errors.redis = msg;
      this.logger.warn(`Health check: Redis ping failed: ${msg}`);
    }

    try {
      const ok = await withTimeout(
        this.rustfsService.ping(),
        3000,
        "RustFS ping timed out after 3000ms",
      );
      checks.rustfs = ok ? "up" : "down";
      if (!ok) {
        errors.rustfs = "RustFS ping returned false";
        this.logger.warn("Health check: RustFS ping returned false");
      }
    } catch (err) {
      checks.rustfs = "down";
      const msg = err instanceof Error ? err.message : String(err);
      errors.rustfs = msg;
      this.logger.warn(`Health check: RustFS ping failed: ${msg}`);
    }

    if (this.temporalConnection) {
      try {
        const settings = this.temporalConnection.getSettings();
        if (settings.enabled) {
          const temporalOk = await withTimeout(
            this.temporalConnection.ping(),
            3000,
            "Temporal ping timed out after 3000ms",
          );
          checks.temporal = temporalOk ? "up" : "down";
          if (!temporalOk) {
            errors.temporal = "Temporal ping returned false";
            this.logger.warn("Health check: Temporal ping returned false");
          }
        }
      } catch (err) {
        checks.temporal = "down";
        const msg = err instanceof Error ? err.message : String(err);
        errors.temporal = msg;
        this.logger.warn(`Health check: Temporal ping failed: ${msg}`);
      }
    }

    const healthy =
      checks.postgres === "up" &&
      checks.redis === "up" &&
      checks.rustfs === "up";

    const downServices = Object.entries(checks)
      .filter(([_, v]) => v === "down")
      .map(([k]) => k);

    const payload = {
      status: healthy ? ("ok" as const) : ("degraded" as const),
      message: healthy
        ? "All critical service dependencies are healthy"
        : `Service dependencies degraded: ${downServices.join(", ")} down`,
      timestamp: new Date().toISOString(),
      services: checks,
      ...(Object.keys(errors).length > 0 ? { errors } : {}),
    };

    if (!healthy) {
      this.logger.error(
        `Health check degraded: ${payload.message} (${JSON.stringify(errors)})`,
      );
      throw new ServiceUnavailableException(payload);
    }

    return payload;
  }
}
