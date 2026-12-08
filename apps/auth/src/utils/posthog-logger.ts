import { SeverityNumber } from "@opentelemetry/api-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";

// Server-only: import this module dynamically from server code (e.g. inside a
// createServerFn handler) so it never reaches the browser bundle.

type LogLevel = "debug" | "info" | "warn" | "error";
type LogAttributes = Record<string, string | number | boolean>;

const SEVERITY: Record<LogLevel, SeverityNumber> = {
  debug: SeverityNumber.DEBUG,
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
};

let loggerProvider: LoggerProvider | null = null;
let hasWarnedMissingToken = false;
let hasRegisteredShutdown = false;

function getLoggerProvider(): LoggerProvider | null {
  if (loggerProvider) return loggerProvider;

  const rawToken =
    process.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN ??
    import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN;
  const token =
    typeof rawToken === "string" && rawToken.trim()
      ? rawToken.trim()
      : undefined;

  // A missing token must never break the app: warn outside production and no-op.
  if (!token) {
    if (
      !import.meta.env.PROD &&
      process.env.NODE_ENV !== "production" &&
      !hasWarnedMissingToken
    ) {
      hasWarnedMissingToken = true;
      console.warn(
        "VITE_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_PUBLIC_POSTHOG_PROJECT_TOKEN is configured",
      );
    }
    return null;
  }

  const host = (
    process.env.VITE_PUBLIC_POSTHOG_HOST ||
    import.meta.env.VITE_PUBLIC_POSTHOG_HOST ||
    "https://us.i.posthog.com"
  )
    .trim()
    .replace(/\/+$/, "");

  loggerProvider = new LoggerProvider({
    resource: resourceFromAttributes({ "service.name": "scace-auth" }),
    processors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url: `${host}/i/v1/logs`,
          headers: { Authorization: `Bearer ${token}` },
        }),
      }),
    ],
  });

  registerShutdownFlush(loggerProvider);
  return loggerProvider;
}

// Flush buffered logs only when the process is going away; never during boot.
function registerShutdownFlush(provider: LoggerProvider) {
  if (hasRegisteredShutdown) return;
  hasRegisteredShutdown = true;

  const flush = () =>
    Promise.race([
      provider.shutdown().catch(() => {}),
      new Promise<void>((resolve) => setTimeout(resolve, 2000).unref()),
    ]);

  process.once("beforeExit", () => {
    void flush();
  });
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      // Listener is removed by `once`, so re-raising applies the default exit.
      void flush().finally(() => process.kill(process.pid, signal));
    });
  }
}

/**
 * Emit a log line to PostHog Logs through a dedicated logger. Only lines sent
 * through this function are exported; the app's other logs are untouched.
 * Never throws and never waits on delivery.
 */
export function logToPostHog(
  level: LogLevel,
  body: string,
  attributes: LogAttributes = {},
): void {
  try {
    const provider = getLoggerProvider();
    if (!provider) return;
    provider.getLogger("scace-auth").emit({
      severityNumber: SEVERITY[level],
      severityText: level,
      body,
      attributes,
    });
  } catch {
    // Logging must never affect the app's own work.
  }
}
