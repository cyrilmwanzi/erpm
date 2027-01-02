import { Toaster } from '@scace/ui/sonner';
import { TooltipProvider } from '@scace/ui/tooltip';
import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router';
import * as React from 'react';
import { AppErrorBoundary, RouteErrorFallback } from '@/components/erp/AppErrorBoundary';
import { AppShell } from '@/components/erp/AppShell';
import { AuthGatewayScreen } from '@/components/erp/AuthGatewayScreen';
import { getRuntimeConfig, sanitizeErpReturnPath } from '@/lib/auth';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { useWorkspace, WorkspaceProvider } from '@/lib/store';
import { initTelemetry, trackPageView } from '@/lib/telemetry';
import { THEME_BOOTSTRAP_SCRIPT, ThemeProvider, useTheme } from '@/lib/theme';
import appCss from '../index.css?url';

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster theme={resolvedTheme} position="bottom-right" richColors closeButton />;
}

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

function WorkspaceAuthBridge() {
  const { session, organization, isAuthenticated } = useAuth();
  const { bindAuth } = useWorkspace();

  React.useEffect(() => {
    bindAuth(session, organization, isAuthenticated);
  }, [session, organization, isAuthenticated, bindAuth]);

  return null;
}

function AuthenticatedAppRoot() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const { isLoading, isAuthenticated, session, organizations } = useAuth();
  const isPublicAuthRoute =
    pathname === '/callback' ||
    pathname === '/sign-in' ||
    pathname === '/pos-demo' ||
    pathname.startsWith('/pos-demo');

  React.useEffect(() => {
    if (isLoading || isPublicAuthRoute || session || isAuthenticated) {
      return;
    }
    const rawTarget =
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : pathname;
    const redirectTo = sanitizeErpReturnPath(rawTarget);
    void navigate({
      to: '/sign-in',
      search: redirectTo !== '/' ? { redirectTo } : {},
      replace: true,
    });
  }, [isLoading, isPublicAuthRoute, session, isAuthenticated, pathname, navigate]);

  if (isPublicAuthRoute) {
    return (
      <>
        <WorkspaceAuthBridge />
        <Outlet />
      </>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-canvas p-4 text-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="size-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-xs font-mono text-muted-foreground">Authenticating Scace session...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <WorkspaceAuthBridge />
        <div className="min-h-screen flex items-center justify-center bg-surface-canvas p-4 text-foreground">
          <div className="flex flex-col items-center gap-3">
            <div className="size-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <p className="text-xs font-mono text-muted-foreground">Redirecting to sign in...</p>
          </div>
        </div>
      </>
    );
  }

  const missingOrganization = Boolean(
    session && !session.profileLoadError && !session.organization && organizations.length === 0,
  );

  if (!isAuthenticated || missingOrganization) {
    return (
      <>
        <WorkspaceAuthBridge />
        <AuthGatewayScreen />
      </>
    );
  }

  return (
    <>
      <WorkspaceAuthBridge />
      <AppShell>
        <Outlet />
      </AppShell>
    </>
  );
}

export const Route = createRootRoute({
  loader: () => getRuntimeConfig(),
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
      { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
      { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' },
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
  const runtimeConfig = Route.useLoaderData();
  const serializedRuntimeConfig = JSON.stringify(runtimeConfig).replace(/</g, '\\u003c');

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: SSR runtime config injection for Docker container environment overrides
          dangerouslySetInnerHTML={{
            __html: `window.__SCACE_RUNTIME_CONFIG__=${serializedRuntimeConfig};`,
          }}
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: SSR theme initialization prevents dark/light flicker
          dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }}
        />
      </head>
      <body className="min-h-screen bg-surface-canvas text-foreground antialiased">
        <AppErrorBoundary>
          <ThemeProvider>
            <AuthProvider>
              <WorkspaceProvider>
                <TooltipProvider>
                  <TelemetryRouteObserver />
                  <AuthenticatedAppRoot />
                  <ThemedToaster />
                </TooltipProvider>
              </WorkspaceProvider>
            </AuthProvider>
          </ThemeProvider>
        </AppErrorBoundary>
        <Scripts />
      </body>
    </html>
  );
}
