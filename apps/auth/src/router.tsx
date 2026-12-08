import { createRouter } from "@tanstack/react-router";
import posthog from "posthog-js";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    // Route error boundaries swallow render/loader errors before they reach window.onerror,
    // so report them to PostHog here, in one place. No-op until posthog-js is initialized.
    defaultOnCatch: (error) => {
      if (typeof window !== "undefined" && posthog.__loaded) {
        posthog.captureException(error);
      }
    },
  });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
