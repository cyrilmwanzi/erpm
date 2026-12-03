import { createFileRoute, redirect } from "@tanstack/react-router";
import { CustomerAuthPortalView } from "../components/CustomerAuthPortalView.js";
import {
  createServerSdk,
  sanitizeEcommerceRedirectUrl,
  sanitizeRedirectUrl,
  validateTenantSlug,
} from "../lib/api.js";
import { type CustomerAuthMode } from "../lib/customer-auth.js";
import { resolveHostCustomerPortalSlug } from "../lib/customer-server.js";

const VALID_MODES = new Set<CustomerAuthMode>([
  "sign-in",
  "sign-up",
  "otp-verify",
  "forgot-password",
  "reset-password",
]);

function parseCustomerMode(raw: unknown): CustomerAuthMode | undefined {
  if (typeof raw !== "string") return undefined;
  return VALID_MODES.has(raw as CustomerAuthMode)
    ? (raw as CustomerAuthMode)
    : undefined;
}

export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    redirectTo?: string;
    org?: string;
    state?: string;
    mode?: CustomerAuthMode;
  } => {
    const rawOrg =
      typeof search.org === "string" ? validateTenantSlug(search.org) : null;
    return {
      redirectTo:
        typeof search.redirectTo === "string" &&
        search.redirectTo.trim().length > 0 &&
        search.redirectTo.trim().length <= 2048
          ? search.redirectTo.trim()
          : undefined,
      org: rawOrg?.valid ? rawOrg.cleanSlug : undefined,
      state:
        typeof search.state === "string" && search.state.trim().length > 0
          ? search.state.trim().slice(0, 512)
          : undefined,
      mode: parseCustomerMode(search.mode),
    };
  },
  beforeLoad: async ({ search }) => {
    const hostSlug = await resolveHostCustomerPortalSlug();
    const effectiveSlug = hostSlug ?? search.org ?? null;

    if (effectiveSlug) {
      return {
        customerOrgSlug: effectiveSlug,
        isHostSubdomain: Boolean(hostSlug),
      };
    }

    const staffRedirectTo = sanitizeRedirectUrl(search.redirectTo);
    if (typeof window === "undefined") {
      try {
        const sdk = createServerSdk();
        const session = await sdk.auth.getSession();
        if (session?.user?.id) {
          throw redirect({
            to: "/workspaces",
            search: staffRedirectTo ? { redirectTo: staffRedirectTo } : {},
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
      search: staffRedirectTo ? { redirectTo: staffRedirectTo } : {},
    });
  },
  head: ({ match }) => {
    const slug = (
      match?.context as { customerOrgSlug?: string } | undefined
    )?.customerOrgSlug;
    return {
      meta: [
        {
          title: slug
            ? `${slug} — Customer Portal`
            : "Scace Auth — Identity & Access",
        },
      ],
    };
  },
  component: IndexPage,
});

function IndexPage() {
  const search = Route.useSearch();
  const context = Route.useRouteContext() as {
    customerOrgSlug?: string;
  };

  if (!context.customerOrgSlug) {
    return null;
  }

  return (
    <CustomerAuthPortalView
      orgSlug={context.customerOrgSlug}
      redirectTo={sanitizeEcommerceRedirectUrl(search.redirectTo)}
      state={search.state}
      initialMode={search.mode ?? "sign-in"}
    />
  );
}
