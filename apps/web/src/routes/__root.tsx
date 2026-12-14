import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useRouterState,
} from '@tanstack/react-router';
import * as React from 'react';
import { AppErrorBoundary, RouteErrorFallback } from '@/components/erp/AppErrorBoundary';
import { AppShell } from '@/components/erp/AppShell';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WorkspaceProvider } from '@/lib/store';
import { initTelemetry, trackPageView } from '@/lib/telemetry';
import { THEME_BOOTSTRAP_SCRIPT, ThemeProvider } from '@/lib/theme';
import appCss from '../index.css?url';

function TelemetryRouteObserver() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  React.useEffect(() => {
    initTelemetry();
  }, []);

  React.useEffect(() => {
    trackPageView(pathname);
  }, [pathname]);

  return null;
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Scace — Multi-Branch Operations ERP' },
      {
        name: 'description',
        content:
          'Scace ERP — Multi-branch retail and wholesale inventory, procurement, logistics, workforce, and task operations platform.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Source+Code+Pro:wght@400;500;600&family=Wix+Madefor+Display:wght@600;700&display=swap',
      },
    ],
  }),
  errorComponent: ({ error, reset }) => <RouteErrorFallback error={error} resetError={reset} />,
  component: RootComponent,
});

function RootComponent() {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: SSR theme initialization prevents dark/light flicker
          dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }}
        />
      </head>
      <body className="min-h-screen bg-surface-canvas text-foreground antialiased">
        <AppErrorBoundary>
          <ThemeProvider>
            <WorkspaceProvider>
              <TooltipProvider>
                <TelemetryRouteObserver />
                <AppShell>
                  <Outlet />
                </AppShell>
                <Toaster position="bottom-right" richColors closeButton />
              </TooltipProvider>
            </WorkspaceProvider>
          </ThemeProvider>
        </AppErrorBoundary>
        <Scripts />
      </body>
    </html>
  );
}
