import "../instrument.js";
import "reflect-metadata";
import { Logger, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { BillingModule } from "../billing/billing.module.js";
import { getEnv } from "../config/env.js";
import { DatabaseModule } from "../database/database.module.js";
import { EmailModule } from "../email/email.module.js";
import { ObservabilityModule } from "../observability/observability.module.js";
import { OrganizationContextModule } from "../organizations/organization-context.module.js";
import { RedisModule } from "../redis/redis.module.js";
import { StorageModule } from "../storage/storage.module.js";
import { TemporalWorkerModule } from "./temporal-worker.module.js";
import { TemporalWorkerService } from "./temporal-worker.service.js";
import { TemporalModule } from "./temporal.module.js";

@Module({
  imports: [
    ObservabilityModule,
    DatabaseModule,
    RedisModule,
    StorageModule,
    EmailModule,
    OrganizationContextModule,
    BillingModule,
    TemporalModule,
    TemporalWorkerModule,
  ],
})
class TemporalWorkerStandaloneModule {}

async function bootstrapWorker() {
  const logger = new Logger("TemporalWorker");
  const env = getEnv();

  if (!env.TEMPORAL_ADDRESS) {
    logger.error(
      "TEMPORAL_ADDRESS must be configured before starting the standalone Temporal worker.",
    );
    process.exit(1);
  }

  const app = await NestFactory.createApplicationContext(
    TemporalWorkerStandaloneModule,
    {
      logger: ["log", "warn", "error"],
    },
  );
  app.enableShutdownHooks();

  const workerService = app.get(TemporalWorkerService);
  if (!workerService.isRunning()) {
    await workerService.startWorker({ throwOnError: true });
  }

  logger.log(
    `Standalone Temporal worker active [address=${env.TEMPORAL_ADDRESS}, namespace=${env.TEMPORAL_NAMESPACE}, taskQueue=${env.TEMPORAL_TASK_QUEUE}]`,
  );

  const shutdown = async (signal: string) => {
    logger.log(`Received ${signal}; shutting down Temporal worker...`);
    await app.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrapWorker().catch((error: unknown) => {
  console.error("Failed to start standalone Temporal worker:", error);
  process.exit(1);
});
