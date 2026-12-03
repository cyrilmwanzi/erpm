import { createFileRoute } from "@tanstack/react-router";
import { CustomerAuthPortalView } from "../components/CustomerAuthPortalView.js";
import { sanitizeEcommerceRedirectUrl } from "../lib/api.js";
import { type CustomerAuthMode } from "../lib/customer-auth.js";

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

export const Route = createFileRoute("/c/$orgSlug")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    redirectTo?: string;
    state?: string;
    mode?: CustomerAuthMode;
  } => ({
    redirectTo:
      typeof search.redirectTo === "string"
        ? sanitizeEcommerceRedirectUrl(search.redirectTo)
        : undefined,
    state:
      typeof search.state === "string" && search.state.trim().length > 0
        ? search.state.trim().slice(0, 512)
        : undefined,
    mode: parseCustomerMode(search.mode),
  }),
  head: ({ params }) => ({
    meta: [{ title: `${params.orgSlug} — Customer Portal` }],
  }),
  component: CustomerPortalFallbackRoute,
});

function CustomerPortalFallbackRoute() {
  const { orgSlug } = Route.useParams();
  const search = Route.useSearch();

  return (
    <CustomerAuthPortalView
      orgSlug={orgSlug.trim().toLowerCase()}
      redirectTo={search.redirectTo}
      state={search.state}
      initialMode={search.mode ?? "sign-in"}
    />
  );
}
