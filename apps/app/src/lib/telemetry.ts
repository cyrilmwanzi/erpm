import * as Sentry from '@sentry/react';
import posthog from 'posthog-js';

export interface TelemetryConfig {
  sentryDsn?: string;
  sentryEnvironment?: string;
  sentryTracesSampleRate?: number;
  posthogKey?: string;
  posthogHost?: string;
}

export interface ErrorCaptureContext {
  source?: string;
  componentStack?: string;
  route?: string;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  skipSentry?: boolean;
  skipPosthog?: boolean;
}

interface TelemetryStatus {
  initialized: boolean;
  sentryEnabled: boolean;
  posthogEnabled: boolean;
}

const status: TelemetryStatus = {
  initialized: false,
  sentryEnabled: false,
  posthogEnabled: false,
};

let capturedErrorObjects = new WeakSet<object>();
let globalListenersAttached = false;
let lastTrackedPathname: string | null = null;

function isConfiguredSecret(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^(YOUR_|MY_|REPLACE_|PLACEHOLDER)/i.test(trimmed)) return false;
  return true;
}

export function normalizeError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }
  if (typeof error === 'string' && error.trim()) {
    return new Error(error);
  }
  try {
    return new Error(JSON.stringify(error) ?? 'Unknown application error');
  } catch {
    return new Error('Unknown application error');
  }
}

export function readTelemetryConfigFromEnv(): TelemetryConfig {
  const env = import.meta.env as Record<string, string | undefined>;
  const procEnv = typeof process !== 'undefined' && process.env ? process.env : {};
  const winCfg =
    typeof window !== 'undefined'
      ? (
          window as unknown as {
            __SCACE_RUNTIME_CONFIG__?: Partial<TelemetryConfig>;
          }
        ).__SCACE_RUNTIME_CONFIG__
      : undefined;

  const rawSampleRateValue =
    winCfg?.sentryTracesSampleRate ??
    (procEnv.VITE_SENTRY_TRACES_SAMPLE_RATE ||
      procEnv.SENTRY_TRACES_SAMPLE_RATE ||
      env.VITE_SENTRY_TRACES_SAMPLE_RATE ||
      '1.0');
  const rawSampleRate =
    typeof rawSampleRateValue === 'number'
      ? rawSampleRateValue
      : Number.parseFloat(String(rawSampleRateValue));

  return {
    sentryDsn:
      winCfg?.sentryDsn || procEnv.VITE_SENTRY_DSN || procEnv.SENTRY_DSN || env.VITE_SENTRY_DSN,
    sentryEnvironment:
      winCfg?.sentryEnvironment ||
      procEnv.VITE_SENTRY_ENVIRONMENT ||
      procEnv.SENTRY_ENVIRONMENT ||
      env.VITE_SENTRY_ENVIRONMENT ||
      env.MODE ||
      'production',
    sentryTracesSampleRate: Number.isFinite(rawSampleRate)
      ? Math.min(1, Math.max(0, rawSampleRate))
      : 1.0,
    posthogKey:
      winCfg?.posthogKey ||
      procEnv.VITE_POSTHOG_KEY ||
      procEnv.POSTHOG_API_KEY ||
      env.VITE_POSTHOG_KEY,
    posthogHost:
      winCfg?.posthogHost ||
      procEnv.VITE_POSTHOG_HOST ||
      procEnv.POSTHOG_HOST ||
      env.VITE_POSTHOG_HOST ||
      'https://us.i.posthog.com',
  };
}

function attachGlobalFallbackListeners(): void {
  if (typeof window === 'undefined' || globalListenersAttached) {
    return;
  }
  globalListenersAttached = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    if (status.posthogEnabled) {
      try {
        posthog.startSessionRecording?.(true);
      } catch {
        // ignore session recording errors
      }
    }
    const err = event.error ?? new Error(event.message || 'Uncaught window error');
    captureAppError(err, {
      source: 'window.onerror',
      extra: {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      },
      // Sentry GlobalHandlers & PostHog exception autocapture handle raw window errors natively
      // when enabled; only forward here if an SDK isn't already capturing natively or to dedupe.
      skipSentry: status.sentryEnabled,
      skipPosthog: status.posthogEnabled,
    });
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    if (status.posthogEnabled) {
      try {
        posthog.startSessionRecording?.(true);
      } catch {
        // ignore session recording errors
      }
    }
    captureAppError(event.reason, {
      source: 'window.unhandledrejection',
      skipSentry: status.sentryEnabled,
      skipPosthog: status.posthogEnabled,
    });
  });
}

export function initTelemetry(router?: unknown, configOverride?: TelemetryConfig): TelemetryStatus {
  if (typeof window === 'undefined') {
    return { ...status };
  }
  if (status.initialized) {
    return { ...status };
  }

  const config = { ...readTelemetryConfigFromEnv(), ...configOverride };

  if (isConfiguredSecret(config.sentryDsn)) {
    const integrations = [
      ...(router ? [Sentry.tanstackRouterBrowserTracingIntegration(router)] : []),
      Sentry.replayIntegration({
        maskAllText: false,
        blockAllMedia: false,
      }),
    ];

    Sentry.init({
      dsn: config.sentryDsn,
      environment: config.sentryEnvironment ?? 'production',
      tracesSampleRate: config.sentryTracesSampleRate ?? 1.0,
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1.0,
      integrations,
    });
    status.sentryEnabled = true;
  }

  if (isConfiguredSecret(config.posthogKey)) {
    posthog.init(config.posthogKey, {
      api_host: config.posthogHost || 'https://us.i.posthog.com',
      autocapture: true,
      capture_pageview: 'history_change',
      capture_pageleave: true,
      disable_session_recording: true,
      person_profiles: 'identified_only',
      capture_exceptions: {
        capture_unhandled_errors: true,
        capture_unhandled_rejections: true,
        capture_console_errors: true,
      },
    });
    status.posthogEnabled = true;
  }

  attachGlobalFallbackListeners();
  status.initialized = true;
  return { ...status };
}

export function getTelemetryStatus(): TelemetryStatus {
  return { ...status };
}

export function captureAppError(error: unknown, context: ErrorCaptureContext = {}): Error {
  const normalized = normalizeError(error);

  if (typeof error === 'object' && error !== null) {
    if (capturedErrorObjects.has(error)) {
      return normalized;
    }
    capturedErrorObjects.add(error);
  }

  const route =
    context.route ??
    (typeof window !== 'undefined' ? window.location.pathname + window.location.search : undefined);

  if (status.sentryEnabled && !context.skipSentry) {
    Sentry.captureException(normalized, {
      tags: {
        ...(context.source ? { source: context.source } : {}),
        ...context.tags,
      },
      extra: {
        ...(context.componentStack ? { componentStack: context.componentStack } : {}),
        ...(route ? { route } : {}),
        ...context.extra,
      },
    });
  }

  if (status.posthogEnabled) {
    try {
      posthog.startSessionRecording?.(true);
    } catch {
      // ignore session recording errors
    }
    if (!context.skipPosthog) {
      posthog.captureException(normalized, {
        ...(context.source ? { source: context.source } : {}),
        ...(context.componentStack ? { component_stack: context.componentStack } : {}),
        ...(route ? { route } : {}),
        ...context.tags,
        ...context.extra,
      });
    }
  }

  return normalized;
}

export function setTelemetryContext(context: {
  activeBranchId: string;
  workspaceCode: string;
  companyName: string;
}): void {
  if (typeof window === 'undefined') return;

  if (status.sentryEnabled) {
    Sentry.setTag('branch_id', context.activeBranchId);
    Sentry.setTag('workspace_code', context.workspaceCode);
    Sentry.setContext('workspace', {
      branchId: context.activeBranchId,
      workspaceCode: context.workspaceCode,
      companyName: context.companyName,
    });
  }

  if (status.posthogEnabled) {
    posthog.register({
      branch_id: context.activeBranchId,
      workspace_code: context.workspaceCode,
      company_name: context.companyName,
    });
  }
}

export function addTelemetryBreadcrumb(message: string, data?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;

  if (status.sentryEnabled) {
    Sentry.addBreadcrumb({
      category: 'workspace.action',
      message,
      data,
      level: 'info',
    });
  }

  if (status.posthogEnabled) {
    posthog.addExceptionStep(message, data);
  }
}

export function trackTelemetryEvent(eventName: string, properties?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;

  addTelemetryBreadcrumb(eventName, properties);

  if (status.posthogEnabled) {
    posthog.capture(eventName, properties);
  }
}

export function trackPageView(pathname: string): void {
  if (typeof window === 'undefined') return;
  if (lastTrackedPathname === pathname) return;
  lastTrackedPathname = pathname;

  if (status.sentryEnabled) {
    Sentry.addBreadcrumb({
      category: 'navigation',
      message: pathname,
      level: 'info',
    });
  }

  if (status.posthogEnabled) {
    posthog.capture('$pageview', {
      $current_url: window.location.href,
      pathname,
    });
  }
}

export function resetTelemetryForTests(): void {
  status.initialized = false;
  status.sentryEnabled = false;
  status.posthogEnabled = false;
  capturedErrorObjects = new WeakSet<object>();
  lastTrackedPathname = null;
}
