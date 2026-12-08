import { createServerFn } from "@tanstack/react-start";
import { extractCustomerPortalSlugFromHost } from "./api.js";

export const getServerCustomerPortalContext = createServerFn({
  method: "GET",
}).handler(async (): Promise<{ hostSlug: string | null }> => {
  try {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const { logToPostHog } = await import("../utils/posthog-logger");
    const forwardedHost = getRequestHeader("x-forwarded-host");
    const host = getRequestHeader("host");
    const hostSlug =
      extractCustomerPortalSlugFromHost(forwardedHost) ??
      extractCustomerPortalSlugFromHost(host);
    logToPostHog("info", "customer portal host context resolved", {
      host_slug_resolved: hostSlug !== null,
    });
    return { hostSlug };
  } catch (error) {
    try {
      const { logToPostHog } = await import("../utils/posthog-logger");
      logToPostHog("warn", "customer portal host context lookup failed", {
        error_name: error instanceof Error ? error.name : "UnknownError",
      });
    } catch {
      // Logging must never affect the request.
    }
    return { hostSlug: null };
  }
});

export async function resolveHostCustomerPortalSlug(): Promise<string | null> {
  if (typeof window === "undefined") {
    const ctx = await getServerCustomerPortalContext();
    return ctx.hostSlug;
  }
  return extractCustomerPortalSlugFromHost(window.location.hostname);
}
