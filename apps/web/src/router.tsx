import { createRouter } from '@tanstack/react-router';
import { RouteErrorFallback } from '@/components/erp/AppErrorBoundary';
import { captureAppError, initTelemetry } from '@/lib/telemetry';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    defaultErrorComponent: ({ error, reset }) => (
      <RouteErrorFallback error={error} resetError={reset} />
    ),
    defaultOnCatch: (error, errorInfo) => {
      captureAppError(error, {
        source: 'tanstack_router.on_catch',
        componentStack: errorInfo.componentStack ?? undefined,
      });
    },
    defaultNotFoundComponent: () => (
      <div className="p-8 text-center">
        <h2 className="font-headline text-lg font-semibold">Route not found</h2>
        <p className="text-sm text-muted-foreground mt-1">
          The requested Scace workspace page does not exist.
        </p>
      </div>
    ),
  });

  if (typeof window !== 'undefined') {
    initTelemetry(router);
  }

  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
