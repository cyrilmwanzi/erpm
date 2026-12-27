import * as Sentry from '@sentry/react';
import { getRuntimePosConfig } from '@/src/services/scaceSdk';

const SENSITIVE_KEY_PATTERN = /(pin|password|token|secret|authorization|cookie|dataurl)/i;

function scrubRecord(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[Filtered]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = scrubRecord(value as Record<string, unknown>);
    } else {
      out[key] = value;
    }
  }
  return out;
}

let sentryInitialized = false;

export function isSentryEnabled(): boolean {
  return sentryInitialized;
}

export function initSentry(): boolean {
  const runtimeCfg = getRuntimePosConfig();
  const dsn =
    (typeof runtimeCfg?.sentryDsn === 'string' && runtimeCfg.sentryDsn.trim()) ||
    import.meta.env.VITE_SENTRY_DSN?.trim() ||
    '';
  if (!dsn) {
    sentryInitialized = false;
    return false;
  }

  const environment =
    (typeof runtimeCfg?.sentryEnvironment === 'string' && runtimeCfg.sentryEnvironment.trim()) ||
    import.meta.env.VITE_SENTRY_ENVIRONMENT?.trim() ||
    import.meta.env.MODE ||
    'development';
  const tracesSampleRate =
    typeof runtimeCfg?.sentryTracesSampleRate === 'number' &&
    Number.isFinite(runtimeCfg.sentryTracesSampleRate)
      ? Math.min(1, Math.max(0, runtimeCfg.sentryTracesSampleRate))
      : 0.2;

  Sentry.init({
    dsn,
    environment,
    tracesSampleRate,
    beforeSend(event) {
      if (event.extra) {
        event.extra = scrubRecord(event.extra);
      }
      if (event.contexts) {
        const cleanedContexts: Record<string, Record<string, unknown>> = {};
        for (const [ctxKey, ctxVal] of Object.entries(event.contexts)) {
          if (ctxVal && typeof ctxVal === 'object') {
            cleanedContexts[ctxKey] = scrubRecord(ctxVal as Record<string, unknown>);
          }
        }
        event.contexts = cleanedContexts;
      }
      return event;
    },
  });

  sentryInitialized = true;
  return true;
}

export function capturePosException(
  error: unknown,
  context?: {
    area: string;
    screen?: string;
    extra?: Record<string, string | number | boolean>;
  },
): void {
  if (!sentryInitialized) return;

  const err = error instanceof Error ? error : new Error(String(error));
  Sentry.withScope((scope) => {
    if (context?.area) {
      scope.setTag('pos.area', context.area);
    }
    if (context?.screen) {
      scope.setTag('pos.screen', context.screen);
    }
    if (context?.extra) {
      scope.setExtras(scrubRecord(context.extra));
    }
    Sentry.captureException(err);
  });
}

export { Sentry };
