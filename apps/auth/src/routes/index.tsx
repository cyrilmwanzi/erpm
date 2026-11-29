import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerSdk, sanitizeRedirectUrl } from "../lib/api.js";

export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { redirectTo?: string } => ({
    redirectTo:
      typeof search.redirectTo === "string"
        ? sanitizeRedirectUrl(search.redirectTo)
        : undefined,
  }),
  beforeLoad: async ({ search }) => {
    if (typeof window === "undefined") {
      try {
        const sdk = createServerSdk();
        const session = await sdk.auth.getSession();
        if (session?.user?.id) {
          throw redirect({
            to: "/workspaces",
            search: search.redirectTo ? { redirectTo: search.redirectTo } : {},
          });
        }
      } catch (err) {
        if (err && typeof err === "object" && "to" in err) {
          throw err;
        }
      }
    }
    throw redirect({
      to: "/sign-in",
      search: search.redirectTo ? { redirectTo: search.redirectTo } : {},
    });
  },
  component: () => null,
});
