import { createServerFn } from "@tanstack/react-start";
import { extractCustomerPortalSlugFromHost } from "./api.js";

export const getServerCustomerPortalContext = createServerFn({
  method: "GET",
}).handler(async (): Promise<{ hostSlug: string | null }> => {
  try {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const forwardedHost = getRequestHeader("x-forwarded-host");
    const host = getRequestHeader("host");
    const hostSlug =
      extractCustomerPortalSlugFromHost(forwardedHost) ??
      extractCustomerPortalSlugFromHost(host);
    return { hostSlug };
  } catch {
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
