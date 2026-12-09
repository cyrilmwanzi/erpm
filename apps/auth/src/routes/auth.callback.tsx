import { createFileRoute } from "@tanstack/react-router";
import {
  AuthCallbackView,
  validateAuthCallbackSearch,
  type AuthCallbackSearch,
} from "../components/AuthCallbackView.js";
import { extractRedirectSearchParam } from "../lib/api.js";

export const Route = createFileRoute("/auth/callback")({
  validateSearch: (search: Record<string, unknown>): AuthCallbackSearch =>
    validateAuthCallbackSearch(search, extractRedirectSearchParam),
  head: () => ({
    meta: [{ title: "Completing Sign In — Scace Auth" }],
  }),
  component: AuthNestedCallbackPage,
});

function AuthNestedCallbackPage() {
  const search = Route.useSearch();
  return <AuthCallbackView search={search} />;
}
