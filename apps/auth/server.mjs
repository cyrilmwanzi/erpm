import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function applyEnvFile(filePath) {
  if (!filePath) return;
  const resolved = path.resolve(filePath);
  if (!existsSync(resolved)) return;
  for (const rawLine of readFileSync(resolved, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    const current = process.env[key];
    if (key && (current === undefined || current.trim() === "") && val.trim() !== "") {
      process.env[key] = val;
    }
  }
}

const explicitEnvFile =
  process.env.ENV_FILE?.trim() || process.env.SCACE_ENV_FILE?.trim();
for (const envCandidate of [
  explicitEnvFile,
  path.resolve(process.cwd(), ".env"),
  path.resolve(__dirname, ".env"),
  path.resolve(__dirname, "../../.env"),
]) {
  applyEnvFile(envCandidate);
}

const clientDir = path.resolve(__dirname, "dist/client");
const serverEntryPath = path.resolve(__dirname, "dist/server/server.js");

function stripMatchingOuterQuotes(raw) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeApiUrl(raw) {
  const trimmed = stripMatchingOuterQuotes(raw);
  if (!trimmed) {
    return "https://auth.scace.io";
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

function parseOriginEntries(raw) {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return [];
  }
  return raw
    .split(/[\s,;]+/)
    .map((v) =>
      v
        .trim()
        .replace(/^["']+|["']+$/g, "")
        .trim()
        .replace(/\/+$/, ""),
    )
    .filter((v) => v.length > 0 && v !== "*");
}

function isInternalDockerUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host) return false;
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host === "host.docker.internal" ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return true;
    }
    if (!host.includes(".") && !host.includes(":")) {
      return true;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (a === 10 || a === 127 || a === 0) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function getRuntimeConfig(requestOrigin) {
  const apiUrl = normalizeApiUrl(
    process.env.SCACE_API_URL || process.env.API_URL || process.env.VITE_API_URL,
  );
  const publicApiRaw =
    process.env.SCACE_PUBLIC_API_URL ||
    process.env.PUBLIC_API_URL ||
    process.env.VITE_API_URL ||
    "";
  const apiIsInternal = isInternalDockerUrl(apiUrl);
  const explicitPublicApi = publicApiRaw.trim()
    ? normalizeApiUrl(publicApiRaw)
    : "";
  const publicApiUrl = explicitPublicApi || (apiIsInternal ? requestOrigin || "" : apiUrl);
  const browserApiUrl = explicitPublicApi || (apiIsInternal ? requestOrigin || "" : apiUrl);
  const authPortalUrl = normalizeApiUrl(
    process.env.AUTH_PORTAL_URL || process.env.SCACE_AUTH_PORTAL_URL || "https://auth.scace.io",
  );
  const tenantAppDomain =
    (
      process.env.SCACE_TENANT_APP_DOMAIN ||
      process.env.TENANT_APP_DOMAIN ||
      "app.scace.io"
    ).trim() || "app.scace.io";
  const customerAuthDomain =
    (
      process.env.SCACE_CUSTOMER_AUTH_DOMAIN ||
      process.env.CUSTOMER_AUTH_DOMAIN ||
      "customers.auth.scace.io"
    ).trim() || "customers.auth.scace.io";

  const corsAllowed = parseOriginEntries(process.env.CORS_ALLOWED_ORIGINS);
  const betterAuthCorsExplicit = parseOriginEntries(process.env.BETTER_AUTH_CORS);
  const betterAuthCors =
    betterAuthCorsExplicit.length > 0 ? betterAuthCorsExplicit : corsAllowed;
  const betterAuthTrusted = parseOriginEntries(process.env.BETTER_AUTH_TRUSTED_ORIGINS);
  const explicitRedirects = parseOriginEntries(
    process.env.AUTH_ALLOWED_REDIRECT_ORIGINS,
  );
  const urlFallbacks = parseOriginEntries(
    [
      process.env.APP_URL,
      process.env.AUTH_PORTAL_URL,
      process.env.BETTER_AUTH_URL,
    ]
      .filter(Boolean)
      .join(","),
  );

  const allowedRedirectOrigins = Array.from(
    new Set([
      ...explicitRedirects,
      ...betterAuthCors,
      ...corsAllowed,
      ...betterAuthTrusted,
      ...urlFallbacks,
    ]),
  );

  return {
    apiUrl: requestOrigin ? browserApiUrl : apiUrl,
    publicApiUrl,
    authPortalUrl,
    tenantAppDomain,
    customerAuthDomain,
    allowedRedirectOrigins,
  };
}

const host = process.env.HOST?.trim() || "0.0.0.0";
const rawPort =
  process.env.PORT?.trim() ||
  process.env.SCACE_AUTH_PORT?.trim() ||
  process.env.AUTH_PORT?.trim() ||
  "3001";
const port = Number(
  process.env.NGINX_PORT && rawPort === process.env.NGINX_PORT
    ? process.env.SCACE_AUTH_PORT?.trim() ||
        process.env.AUTH_PORT?.trim() ||
        "3001"
    : rawPort,
);
const apiTarget = getRuntimeConfig().apiUrl;

const serverEntry = await import(serverEntryPath);
const ssrHandler = serverEntry.default;

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function isProxiedApiPath(pathname) {
  return (
    pathname === "/api/v1" ||
    pathname.startsWith("/api/v1/") ||
    pathname === "/api/auth" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/.well-known" ||
    pathname.startsWith("/.well-known/")
  );
}

function readNodeRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sanitizeSetCookieForLocalProxy(cookieHeader, isHttpsRequest) {
  if (isHttpsRequest) {
    return cookieHeader;
  }
  return cookieHeader
    .replace(/;\s*Domain=[^;]+/gi, "")
    .replace(/;\s*Secure/gi, "")
    .replace(/;\s*Partitioned/gi, "")
    .replace(/;\s*SameSite=None/gi, "; SameSite=Lax");
}

async function sendWebResponse(res, webResponse, isHttpsRequest) {
  res.statusCode = webResponse.status;
  const setCookies =
    typeof webResponse.headers.getSetCookie === "function"
      ? webResponse.headers.getSetCookie()
      : [];

  webResponse.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "transfer-encoding" || lower === "set-cookie") {
      return;
    }
    res.setHeader(key, value);
  });

  if (setCookies.length > 0) {
    res.setHeader(
      "Set-Cookie",
      setCookies.map((c) => sanitizeSetCookieForLocalProxy(c, isHttpsRequest)),
    );
  } else {
    const fallbackSetCookie = webResponse.headers.get("set-cookie");
    if (fallbackSetCookie) {
      res.setHeader(
        "Set-Cookie",
        sanitizeSetCookieForLocalProxy(fallbackSetCookie, isHttpsRequest),
      );
    }
  }

  if (!webResponse.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(webResponse.body);
  await new Promise((resolve, reject) => {
    nodeStream.on("error", reject);
    res.on("finish", resolve);
    nodeStream.pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const method = req.method || "GET";
    const forwardedProto = req.headers["x-forwarded-proto"];
    const proto =
      typeof forwardedProto === "string" && forwardedProto.trim().length > 0
        ? forwardedProto.split(",")[0].trim()
        : "http";
    const isHttpsRequest = proto === "https";
    const forwardedHost = req.headers["x-forwarded-host"];
    const effectiveHost =
      typeof forwardedHost === "string" && forwardedHost.trim().length > 0
        ? forwardedHost.split(",")[0].trim()
        : req.headers.host || `localhost:${port}`;
    const reqUrl = new URL(
      req.url || "/",
      `${proto}://${effectiveHost}`,
    );
    const pathname = reqUrl.pathname;

    if (pathname === "/healthz") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          status: "ok",
          service: "@scace/auth",
          apiTarget,
        }),
      );
      return;
    }

    if (pathname === "/runtime-config.json") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(getRuntimeConfig(`${proto}://${effectiveHost}`)));
      return;
    }

    if (pathname === "/runtime-config.js") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      const serialized = JSON.stringify(getRuntimeConfig(`${proto}://${effectiveHost}`)).replace(
        /</g,
        "\\u003c",
      );
      res.end(`window.__SCACE_RUNTIME_CONFIG__=${serialized};\n`);
      return;
    }

    if (isProxiedApiPath(pathname)) {
      const targetUrl = `${apiTarget}${reqUrl.pathname}${reqUrl.search}`;
      const forwardHeaders = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        const lower = key.toLowerCase();
        if (
          !value ||
          lower === "host" ||
          lower === "connection" ||
          lower === "content-length"
        ) {
          continue;
        }
        forwardHeaders.set(key, Array.isArray(value) ? value.join(", ") : value);
      }
      forwardHeaders.set("x-forwarded-host", effectiveHost);
      forwardHeaders.set("x-forwarded-proto", proto);

      const body =
        method !== "GET" && method !== "HEAD"
          ? await readNodeRequestBody(req)
          : undefined;

      const upstream = await fetch(targetUrl, {
        method,
        headers: forwardHeaders,
        body,
        redirect: "manual",
      });
      await sendWebResponse(res, upstream, isHttpsRequest);
      return;
    }

    if (method === "GET" || method === "HEAD") {
      const cleanPath = decodeURIComponent(pathname).replace(/^\/+/, "");
      if (cleanPath.length > 0) {
        const candidate = path.resolve(clientDir, cleanPath);
        if (
          candidate.startsWith(clientDir + path.sep) &&
          existsSync(candidate) &&
          statSync(candidate).isFile()
        ) {
          const ext = path.extname(candidate).toLowerCase();
          res.statusCode = 200;
          res.setHeader(
            "Content-Type",
            MIME_TYPES[ext] || "application/octet-stream",
          );
          if (pathname.startsWith("/assets/")) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
          if (method === "HEAD") {
            res.end();
            return;
          }
          createReadStream(candidate).pipe(res);
          return;
        }
      }
    }

    const requestHeaders = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (!value) continue;
      requestHeaders.set(key, Array.isArray(value) ? value.join(", ") : value);
    }

    const body =
      method !== "GET" && method !== "HEAD"
        ? await readNodeRequestBody(req)
        : undefined;

    const webRequest = new Request(reqUrl.toString(), {
      method,
      headers: requestHeaders,
      body,
    });

    const webResponse = await ssrHandler.fetch(webRequest);
    await sendWebResponse(res, webResponse, isHttpsRequest);
  } catch (err) {
    console.error("[scace-auth] Request error:", err);
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Auth server failed to process request." }));
    } else {
      res.end();
    }
  }
});

server.listen(port, host, () => {
  console.log(
    `[scace-auth] Listening on http://${host}:${port} (API proxy: ${apiTarget})`,
  );
});
