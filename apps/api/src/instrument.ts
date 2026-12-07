import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import * as Sentry from "@sentry/nestjs";
import { getEnv } from "./config/env.js";
import {
  sanitizeSentryBreadcrumb,
  sanitizeSentryEvent,
} from "./observability/scrubbing.utils.js";

function findRootEnvPath(startDir: string): string | null {
  let dir = startDir;
  for (let i = 0; i < 8; i += 1) {
    if (
      existsSync(resolve(dir, "turbo.json")) ||
      existsSync(resolve(dir, "pnpm-workspace.yaml"))
    ) {
      return resolve(dir, ".env");
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

const rootEnvPath = findRootEnvPath(dirname(fileURLToPath(import.meta.url)));
if (rootEnvPath && existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}
dotenv.config({ path: resolve(process.cwd(), "../../.env") });
dotenv.config();

const env = getEnv();

if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT,
    release: env.SENTRY_RELEASE ?? undefined,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
    beforeSend(event) {
      return sanitizeSentryEvent(event);
    },
    beforeSendTransaction(event) {
      return sanitizeSentryEvent(event);
    },
    beforeBreadcrumb(breadcrumb) {
      return sanitizeSentryBreadcrumb(breadcrumb);
    },
  });
}

export function isSentryConfigured(): boolean {
  return Boolean(getEnv().SENTRY_DSN && Sentry.getClient());
}
