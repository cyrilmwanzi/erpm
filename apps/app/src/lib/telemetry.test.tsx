import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sentryMocks = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  setTag: vi.fn(),
  setContext: vi.fn(),
  addBreadcrumb: vi.fn(),
  tanstackRouterBrowserTracingIntegration: vi.fn(() => ({ name: 'TanStackRouterTracing' })),
  replayIntegration: vi.fn(() => ({ name: 'Replay' })),
}));

const posthogMocks = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  capture: vi.fn(),
  register: vi.fn(),
  addExceptionStep: vi.fn(),
  startSessionRecording: vi.fn(),
}));

vi.mock('@sentry/react', async () => {
  const actual = await vi.importActual<typeof import('@sentry/react')>('@sentry/react');
  return {
    ...actual,
    init: sentryMocks.init,
    captureException: sentryMocks.captureException,
    setTag: sentryMocks.setTag,
    setContext: sentryMocks.setContext,
    addBreadcrumb: sentryMocks.addBreadcrumb,
    tanstackRouterBrowserTracingIntegration: sentryMocks.tanstackRouterBrowserTracingIntegration,
    replayIntegration: sentryMocks.replayIntegration,
  };
});

vi.mock('posthog-js', () => ({
  default: posthogMocks,
}));

import { AppErrorBoundary } from '@/components/erp/AppErrorBoundary';
import {
  captureAppError,
  getTelemetryStatus,
  initTelemetry,
  resetTelemetryForTests,
  setTelemetryContext,
} from '@/lib/telemetry';

function BrokenWidget(): never {
  throw new Error('Inventory table crashed');
}

describe('PostHog and Sentry telemetry wiring', () => {
  beforeEach(() => {
    resetTelemetryForTests();
    vi.clearAllMocks();
  });

  it('ignores blank and placeholder credentials safely', () => {
    const result = initTelemetry(undefined, {
      sentryDsn: 'YOUR_SENTRY_DSN',
      posthogKey: '',
    });

    expect(result).toEqual({
      initialized: true,
      sentryEnabled: false,
      posthogEnabled: false,
    });
    expect(sentryMocks.init).not.toHaveBeenCalled();
    expect(posthogMocks.init).not.toHaveBeenCalled();
  });

  it('initializes Sentry and PostHog with full exception capture when configured', () => {
    const fakeRouter = { state: {} };
    const result = initTelemetry(fakeRouter, {
      sentryDsn: 'https://abc123@o1.ingest.sentry.io/1',
      sentryEnvironment: 'staging',
      sentryTracesSampleRate: 0.5,
      posthogKey: 'phc_test_123456',
      posthogHost: 'https://us.i.posthog.com',
    });

    expect(result).toEqual({
      initialized: true,
      sentryEnabled: true,
      posthogEnabled: true,
    });
    expect(getTelemetryStatus().sentryEnabled).toBe(true);
    expect(sentryMocks.tanstackRouterBrowserTracingIntegration).toHaveBeenCalledWith(fakeRouter);
    expect(sentryMocks.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://abc123@o1.ingest.sentry.io/1',
        environment: 'staging',
        tracesSampleRate: 0.5,
      }),
    );
    expect(posthogMocks.init).toHaveBeenCalledWith(
      'phc_test_123456',
      expect.objectContaining({
        api_host: 'https://us.i.posthog.com',
        disable_session_recording: true,
        capture_exceptions: expect.objectContaining({
          capture_unhandled_errors: true,
          capture_unhandled_rejections: true,
          capture_console_errors: true,
        }),
      }),
    );
  });

  it('captures and deduplicates errors across both Sentry and PostHog and syncs workspace context', () => {
    initTelemetry(undefined, {
      sentryDsn: 'https://abc123@o1.ingest.sentry.io/1',
      posthogKey: 'phc_test_123456',
    });

    setTelemetryContext({
      activeBranchId: 'BR-EWR-01',
      workspaceCode: 'SCACE-OPS-01',
      companyName: 'Scace',
    });

    expect(sentryMocks.setTag).toHaveBeenCalledWith('branch_id', 'BR-EWR-01');
    expect(posthogMocks.register).toHaveBeenCalledWith(
      expect.objectContaining({ branch_id: 'BR-EWR-01', workspace_code: 'SCACE-OPS-01' }),
    );

    const err = new Error('Storage quota exceeded');
    captureAppError(err, { source: 'workspace_storage.write', tags: { branch: 'BR-EWR-01' } });
    // Second capture of the exact same Error object is deduplicated.
    captureAppError(err, { source: 'tanstack_router.error_fallback' });

    expect(sentryMocks.captureException).toHaveBeenCalledTimes(1);
    expect(posthogMocks.captureException).toHaveBeenCalledTimes(1);
    expect(posthogMocks.captureException).toHaveBeenCalledWith(
      err,
      expect.objectContaining({ source: 'workspace_storage.write', branch: 'BR-EWR-01' }),
    );
    expect(posthogMocks.startSessionRecording).toHaveBeenCalledWith(true);
  });

  it('only starts PostHog session recording when errors occur and not during standard usage', () => {
    initTelemetry(undefined, {
      posthogKey: 'phc_test_123456',
    });

    // On initial configuration and regular events, recording is not started
    expect(posthogMocks.startSessionRecording).not.toHaveBeenCalled();

    // Triggering an app error starts session recording
    captureAppError(new Error('Payment gateway timeout'), { source: 'checkout' });
    expect(posthogMocks.startSessionRecording).toHaveBeenCalledTimes(1);
    expect(posthogMocks.startSessionRecording).toHaveBeenCalledWith(true);
  });

  it('catches React render errors in AppErrorBoundary and forwards component stack to PostHog', () => {
    initTelemetry(undefined, {
      sentryDsn: 'https://abc123@o1.ingest.sentry.io/1',
      posthogKey: 'phc_test_123456',
    });

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <AppErrorBoundary>
        <BrokenWidget />
      </AppErrorBoundary>,
    );

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Inventory table crashed')).toBeInTheDocument();
    expect(posthogMocks.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Inventory table crashed' }),
      expect.objectContaining({
        source: 'react.error_boundary',
        component_stack: expect.any(String),
      }),
    );
    expect(posthogMocks.startSessionRecording).toHaveBeenCalledWith(true);

    consoleSpy.mockRestore();
  });
});
