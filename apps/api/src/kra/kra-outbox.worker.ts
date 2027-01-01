import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { getEnv } from "../config/env.js";
import { KraComplianceService } from "./kra-compliance.service.js";

@Injectable()
export class KraOutboxWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KraOutboxWorker.name);
  private timer: NodeJS.Timeout | null = null;
  private isTickRunning = false;

  constructor(
    @Inject(KraComplianceService)
    private readonly complianceService: KraComplianceService,
  ) {}

  onModuleInit(): void {
    const env = getEnv();
    if (!env.KRA_OUTBOX_WORKER_ENABLED || env.NODE_ENV === "test") {
      return;
    }

    this.timer = setInterval(() => {
      void this.runTick();
    }, 30_000);
    if (typeof this.timer.unref === "function") {
      this.timer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async runTick(): Promise<void> {
    if (this.isTickRunning) return;
    this.isTickRunning = true;
    try {
      await this.complianceService.processDueOutboxSubmissions(20);
    } catch (err) {
      this.logger.debug(
        `KRA outbox tick skipped/failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      this.isTickRunning = false;
    }
  }
}
