import type { IncomingMessage, ServerResponse } from "node:http";
import { getEnv } from "../config/env.js";

type ApiEnv = ReturnType<typeof getEnv>;
import {
  isAllowedCustomerAuthOrigin,
  isAllowedTenantAppOrigin,
} from "../customer-auth/customer-auth.utils.js";
import {
  isOriginAllowedByConfiguredCors,
  isOriginAllowedByTrustedEnv,
} from "./trusted-origins.utils.js";

export const API_CORS_METHODS = [
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
];

export const API_CORS_ALLOWED_HEADERS = [
  "Content-Type",
  "Accept",
  "Authorization",
  "X-Requested-With",
  "X-API-Key",
  "X-Organization-Id",
  "X-Organization-Slug",
  "X-Device-Checkin-Token",
  "X-Location-Id",
  "X-Branch-Id",
  "X-Request-Id",
  "Mcp-Session-Id",
  "MCP-Protocol-Version",
  "Last-Event-ID",
];

export const API_CORS_EXPOSED_HEADERS = [
  "X-Request-Id",
  "WWW-Authenticate",
  "Content-Disposition",
  "Content-Length",
  "Mcp-Session-Id",
  "MCP-Protocol-Version",
  "X-Scace-Billing-Status",
  "X-Scace-Grace-Ends-At",
  "X-Scace-Plan-Code",
];

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return typeof value === "string" ? value : undefined;
}

function appendVaryHeader(res: ServerResponse, headerName: string): void {
  const existing = res.getHeader("Vary");
  const current =
    typeof existing === "string"
      ? existing
      : Array.isArray(existing)
        ? existing.join(", ")
        : "";
  const values = new Set(
    current
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
  values.add(headerName);
  res.setHeader("Vary", Array.from(values).join(", "));
}

export function isApiCorsOriginAllowed(
  origin: string | undefined | null,
  env: ApiEnv = getEnv(),
): boolean {
  if (!origin) {
    return false;
  }
  return (
    isOriginAllowedByTrustedEnv(origin, env) ||
    isOriginAllowedByConfiguredCors(origin, env.CORS_ALLOWED_ORIGINS) ||
    isOriginAllowedByConfiguredCors(origin, env.BETTER_AUTH_CORS) ||
    isOriginAllowedByConfiguredCors(origin, env.BETTER_AUTH_TRUSTED_ORIGINS) ||
    origin === env.AUTH_PORTAL_URL ||
    origin === env.POS_APP_URL ||
    origin === env.PRODUCTION_APP_URL ||
    origin === "https://app.scace.io" ||
    origin === "https://pos.scace.io" ||
    origin === "https://production.scace.io" ||
    origin === "https://auth.scace.io" ||
    origin === "https://api.scace.io" ||
    origin === `https://${env.TENANT_APP_DOMAIN}` ||
    isAllowedTenantAppOrigin(origin) ||
    isAllowedCustomerAuthOrigin(origin)
  );
}

/**
 * Applies CORS headers directly onto Node's raw ServerResponse.
 * Required for middleware-backed endpoints (such as Better Auth's toNodeHandler)
 * that write directly to `reply.raw` and bypass Fastify's `reply.send()` lifecycle.
 *
 * Returns `true` if the request was a handled CORS preflight (OPTIONS) and the
 * response was ended.
 */
export function applyNodeCorsHeaders(
  req: IncomingMessage | { raw?: IncomingMessage; headers?: IncomingMessage["headers"]; method?: string },
  res: ServerResponse | { raw?: ServerResponse },
  env: ApiEnv = getEnv(),
): boolean {
  const nodeReq = ("raw" in req && req.raw ? req.raw : req) as IncomingMessage;
  const nodeRes = ("raw" in res && res.raw ? res.raw : res) as ServerResponse;

  const origin = firstHeaderValue(nodeReq.headers?.origin);
  if (origin) {
    appendVaryHeader(nodeRes, "Origin");
  }

  const allowed = Boolean(origin && isApiCorsOriginAllowed(origin, env));
  if (allowed && origin) {
    nodeRes.setHeader("Access-Control-Allow-Origin", origin);
    nodeRes.setHeader("Access-Control-Allow-Credentials", "true");
    nodeRes.setHeader(
      "Access-Control-Expose-Headers",
      API_CORS_EXPOSED_HEADERS.join(", "),
    );
  }

  if (nodeReq.method?.toUpperCase() === "OPTIONS") {
    if (allowed) {
      nodeRes.setHeader(
        "Access-Control-Allow-Methods",
        API_CORS_METHODS.join(", "),
      );
      const requestedHeaders = firstHeaderValue(
        nodeReq.headers?.["access-control-request-headers"],
      );
      nodeRes.setHeader(
        "Access-Control-Allow-Headers",
        requestedHeaders && requestedHeaders.trim().length > 0
          ? requestedHeaders
          : API_CORS_ALLOWED_HEADERS.join(", "),
      );
      appendVaryHeader(nodeRes, "Access-Control-Request-Headers");
    }
    nodeRes.statusCode = 204;
    nodeRes.setHeader("Content-Length", "0");
    nodeRes.end();
    return true;
  }

  return false;
}
