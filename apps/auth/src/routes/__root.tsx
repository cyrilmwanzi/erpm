import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import { PostHogProvider } from "@posthog/react";
import { getRuntimeConfig } from "../lib/api.js";
import appCss from "../styles.css?url";

const rawPosthogToken = import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN;
const posthogToken =
  typeof rawPosthogToken === "string" && rawPosthogToken.trim()
    ? rawPosthogToken.trim()
    : undefined;
const posthogHost =
  import.meta.env.VITE_PUBLIC_POSTHOG_HOST?.trim() ||
  "https://us.i.posthog.com";

// Only emit the browser console error on the client in development when the token is unconfigured.
if (typeof window !== "undefined" && !posthogToken && import.meta.env.DEV) {
  console.error(
    "VITE_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_PUBLIC_POSTHOG_PROJECT_TOKEN is configured",
  );
}

export const Route = createRootRoute({
  loader: () => getRuntimeConfig(),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Scace Auth — Identity & Access" },
      {
        name: "description",
        content:
          "Centralized authentication, workspace provisioning, team invitations, email OTP verification, and OAuth2 consent for Vektor ERP, Scace POS, and Vektor Production.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=Red+Hat+Text:wght@500;600;700&family=Source+Code+Pro:wght@500&display=swap",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block",
      },
    ],
  }),
  component: RootDocument,
  notFoundComponent: AuthNotFound,
});

function RootDocument() {
  const runtimeConfig = Route.useLoaderData();
  const serializedConfig = JSON.stringify(runtimeConfig).replace(
    /</g,
    "\\u003c",
  );
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__SCACE_RUNTIME_CONFIG__=${serializedConfig};`,
          }}
        />
      </head>
      <body className="bg-light-surface text-light-on-surface font-body antialiased">
        {/* Skip PostHogProvider when the project token is missing instead of passing an empty apiKey. */}
        {posthogToken ? (
          <PostHogProvider
            apiKey={posthogToken}
            options={{
              api_host: posthogHost,
              ui_host: posthogHost.includes("eu.")
                ? "https://eu.posthog.com"
                : "https://us.posthog.com",
              defaults: "2026-08-30",
              capture_exceptions: true,
              debug: import.meta.env.DEV,
            }}
          >
            <Outlet />
          </PostHogProvider>
        ) : (
          <Outlet />
        )}
        <Scripts />
      </body>
    </html>
  );
}

function AuthNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-light-surface p-gutter-xl">
      <div className="max-w-[440px] w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex items-center gap-2 text-light-primary">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            shield_lock
          </span>
          <span className="font-mono text-mono-sm">404 · ROUTE NOT FOUND</span>
        </div>
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Authentication page not found
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          The identity route you requested is unavailable. Return to sign in or inspect your active workspaces.
        </p>
        <div className="flex items-center gap-3 pt-2">
          <Link
            to="/sign-in"
            className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
          >
            Sign In
          </Link>
          <Link
            to="/workspaces"
            className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
          >
            Workspaces
          </Link>
        </div>
      </div>
    </div>
  );
}
