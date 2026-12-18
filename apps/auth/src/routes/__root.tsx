import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import { getRuntimeConfig } from "../lib/api.js";
import appCss from "../styles.css?url";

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
          "Centralized authentication, workspace provisioning, team invitations, email OTP verification, and OAuth2 consent for Scace ERP, Scace POS, and Scace Production.",
      },
    ],
    links: [
      { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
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
        <Outlet />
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
