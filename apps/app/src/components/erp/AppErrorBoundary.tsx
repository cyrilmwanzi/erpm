import * as Sentry from '@sentry/react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { captureAppError, normalizeError } from '@/lib/telemetry';

interface ErrorFallbackProps {
  error: unknown;
  resetError?: () => void;
}

export function RouteErrorFallback({ error, resetError }: ErrorFallbackProps) {
  const normalized = React.useMemo(() => normalizeError(error), [error]);

  React.useEffect(() => {
    captureAppError(error, {
      source: 'tanstack_router.error_fallback',
    });
  }, [error]);

  return (
    <div className="min-h-[320px] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-card border border-border rounded-[6px] p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="size-9 rounded-[4px] bg-status-error-bg text-status-error-fg flex items-center justify-center shrink-0">
            <AlertTriangle className="size-4" />
          </div>
          <div className="space-y-1">
            <h2 className="font-headline text-base font-bold tracking-tight">
              Something went wrong
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              An unexpected error occurred while rendering this Scace view. The incident has been
              recorded for inspection.
            </p>
          </div>
        </div>

        <div className="p-3 rounded-[4px] bg-surface-subtle border border-border font-mono text-[11px] text-muted-foreground break-words">
          {normalized.message}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.location.assign('/');
              }
            }}
          >
            <Home className="size-3.5" />
            <span>Return to Overview</span>
          </Button>
          {resetError ? (
            <Button
              type="button"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={resetError}
            >
              <RotateCcw className="size-3.5" />
              <span>Try Again</span>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function AppErrorBoundary({ children }: { children: React.ReactNode }) {
  return (
    <Sentry.ErrorBoundary
      onError={(error, componentStack, eventId) => {
        captureAppError(error, {
          source: 'react.error_boundary',
          componentStack,
          extra: { sentryEventId: eventId },
          skipSentry: true,
        });
      }}
      fallback={({ error, resetError }) => (
        <RouteErrorFallback error={error} resetError={resetError} />
      )}
    >
      {children}
    </Sentry.ErrorBoundary>
  );
}
