import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { PostHogMCP } from "@posthog/mcp";
import { getEnv } from "../config/env.js";

@Injectable()
export class McpAnalyticsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(McpAnalyticsService.name);
  private client: PostHogMCP | null = null;

  onModuleInit(): void {
    const env = getEnv();
    if (!env.POSTHOG_ENABLED || !env.POSTHOG_API_KEY) {
      return;
    }

    try {
      this.client = new PostHogMCP(env.POSTHOG_API_KEY, {
        host: env.POSTHOG_HOST,
        disableGeoip: true,
        requestTimeout: 5000,
        flushAt: 20,
        flushInterval: 5000,
        serverBuild: env.SENTRY_RELEASE ?? undefined,
        captureModel: true,
        enableConversationId: true,
      });

      this.client.on("error", (err: unknown) => {
        this.logger.warn(
          `PostHog MCP analytics client error: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    } catch (err) {
      this.logger.warn(
        `Failed to initialize PostHog MCP analytics client; running disabled: ${err instanceof Error ? err.message : String(err)}`,
      );
      this.client = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.shutdown();
  }

  isEnabled(): boolean {
    return this.client !== null;
  }

  getClient(): PostHogMCP | null {
    return this.client;
  }

  async flush(): Promise<void> {
    if (!this.client) {
      return;
    }
    try {
      await this.client.flush();
    } catch (err) {
      this.logger.warn(
        `PostHog MCP flush warning: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async shutdown(): Promise<void> {
    if (!this.client) {
      return;
    }
    try {
      await this.client.shutdown(2500);
    } catch (err) {
      this.logger.warn(
        `PostHog MCP shutdown warning: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.client = null;
    }
  }
}
