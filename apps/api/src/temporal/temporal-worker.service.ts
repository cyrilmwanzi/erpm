import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { NativeConnection, Worker } from "@temporalio/worker";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TemporalActivitiesService } from "./temporal-activities.service.js";
import { TemporalConnectionService } from "./temporal-connection.service.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function resolveTemporalWorkflowWorkerSource():
  | { workflowBundle: { codePath: string } }
  | { workflowsPath: string } {
  const prebuiltBundle = resolve(__dirname, "./workflow-bundle.js");
  if (existsSync(prebuiltBundle)) {
    return { workflowBundle: { codePath: prebuiltBundle } };
  }

  const tsEntry = resolve(__dirname, "./workflows/index.ts");
  if (existsSync(tsEntry)) {
    return { workflowsPath: tsEntry };
  }

  return { workflowsPath: resolve(__dirname, "./workflows/index.js") };
}

@Injectable()
export class TemporalWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TemporalWorkerService.name);
  private worker: Worker | null = null;
  private nativeConnection: NativeConnection | null = null;
  private workerRunPromise: Promise<void> | null = null;
  private shuttingDown = false;

  constructor(
    @Inject(TemporalConnectionService)
    private readonly connectionService: TemporalConnectionService,
    @Inject(TemporalActivitiesService)
    private readonly activitiesService: TemporalActivitiesService,
  ) {}

  async onModuleInit(): Promise<void> {
    const settings = this.connectionService.getSettings();
    if (!settings.enabled || !settings.embeddedWorkerEnabled) {
      if (settings.enabled && !settings.embeddedWorkerEnabled) {
        this.logger.log(
          "Embedded Temporal worker disabled (TEMPORAL_EMBEDDED_WORKER_ENABLED=false); expecting standalone worker process.",
        );
      }
      return;
    }

    await this.startWorker({ throwOnError: false });
  }

  async onModuleDestroy(): Promise<void> {
    await this.stopWorker();
  }

  isRunning(): boolean {
    return this.worker !== null;
  }

  async startWorker(options?: { throwOnError?: boolean }): Promise<boolean> {
    const settings = this.connectionService.getSettings();
    if (!settings.enabled || !settings.address) {
      return false;
    }
    if (this.worker) {
      return true;
    }

    try {
      const nativeConnection =
        await this.connectionService.createNativeConnection();
      if (!nativeConnection) {
        return false;
      }

      const workflowCode = resolveTemporalWorkflowWorkerSource();
      const worker = await Worker.create({
        connection: nativeConnection,
        namespace: settings.namespace,
        taskQueue: settings.taskQueue,
        activities: this.activitiesService.createBoundActivities() as unknown as Record<
          string,
          (...args: unknown[]) => Promise<unknown>
        >,
        maxConcurrentActivityTaskExecutions: settings.maxConcurrentActivities,
        maxConcurrentWorkflowTaskExecutions: settings.maxConcurrentWorkflowTasks,
        ...workflowCode,
      });

      this.nativeConnection = nativeConnection;
      this.worker = worker;
      this.shuttingDown = false;

      this.workerRunPromise = worker.run().catch((err) => {
        if (!this.shuttingDown) {
          this.logger.error(
            `Temporal worker stopped unexpectedly: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      });

      this.logger.log(
        `Temporal worker polling taskQueue="${settings.taskQueue}" on namespace="${settings.namespace}"`,
      );
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Failed to start Temporal worker (${settings.address}): ${message}`,
      );
      if (options?.throwOnError) {
        throw error;
      }
      return false;
    }
  }

  async stopWorker(): Promise<void> {
    this.shuttingDown = true;
    const worker = this.worker;
    const conn = this.nativeConnection;
    const runPromise = this.workerRunPromise;

    this.worker = null;
    this.nativeConnection = null;
    this.workerRunPromise = null;

    if (worker) {
      try {
        worker.shutdown();
      } catch {
        // ignore if already stopped
      }
    }

    if (runPromise) {
      await Promise.race([
        runPromise,
        new Promise((resolve) => setTimeout(resolve, 5000)),
      ]);
    }

    if (conn) {
      try {
        await conn.close();
      } catch {
        // ignore close errors
      }
    }
  }
}
