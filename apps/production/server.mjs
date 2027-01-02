import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @param {string | undefined} filePath */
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
    if (
      key &&
      (current === undefined || current.trim() === "") &&
      val.trim() !== ""
    ) {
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
  path.resolve(__dirname, "../.env"),
  path.resolve(__dirname, "../../.env"),
]) {
  applyEnvFile(envCandidate);
}

const distDir = path.resolve(__dirname, "dist");

/** @param {string | undefined} raw */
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

/**
 * @param {string | undefined} raw
 * @param {string} fallback
 */
function normalizeServiceUrl(raw, fallback) {
  const trimmed = stripMatchingOuterQuotes(raw);
  if (!trimmed) {
    return fallback;
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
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
  const apiUrl = normalizeServiceUrl(
    process.env.SCACE_API_URL ||
      process.env.API_URL ||
      process.env.VITE_SCACE_API_URL ||
      process.env.VITE_API_URL ||
      process.env.SCACE_API_BASE_URL,
    "https://api.scace.io",
  );
  const publicApiRaw =
    process.env.SCACE_PUBLIC_API_URL ||
    process.env.PUBLIC_API_URL ||
    process.env.VITE_SCACE_PUBLIC_API_URL ||
    process.env.VITE_SCACE_API_URL ||
    process.env.VITE_API_URL ||
    process.env.SCACE_API_BASE_URL ||
    "";
  const apiIsInternal = isInternalDockerUrl(apiUrl);
  const explicitPublicApi = stripMatchingOuterQuotes(publicApiRaw)
    ? normalizeServiceUrl(publicApiRaw, apiUrl)
    : "";
  const publicApiUrl = explicitPublicApi || (apiIsInternal ? requestOrigin || "" : apiUrl);
  const browserApiUrl = explicitPublicApi || (apiIsInternal ? requestOrigin || "" : apiUrl);
  const authPortalUrl = normalizeServiceUrl(
    process.env.SCACE_AUTH_URL ||
      process.env.SCACE_AUTH_PORTAL_URL ||
      process.env.AUTH_PORTAL_URL ||
      process.env.SCACE_AUTH_BASE_URL ||
      process.env.VITE_SCACE_AUTH_URL ||
      process.env.VITE_AUTH_PORTAL_URL,
    "https://auth.scace.io",
  );
  const appUrlRaw =
    process.env.SCACE_PRODUCTION_URL ||
    process.env.SCACE_APP_URL ||
    process.env.VITE_SCACE_PRODUCTION_URL ||
    process.env.VITE_SCACE_APP_URL ||
    process.env.VITE_APP_URL ||
    "";
  const appUrl = stripMatchingOuterQuotes(appUrlRaw)
    ? normalizeServiceUrl(appUrlRaw, "")
    : undefined;
  const oauthClientId =
    stripMatchingOuterQuotes(
      process.env.SCACE_PRODUCTION_OAUTH_CLIENT_ID ||
        process.env.SCACE_OAUTH_CLIENT_ID ||
        process.env.VITE_SCACE_OAUTH_CLIENT_ID ||
        "scace_production_web",
    ) || "scace_production_web";
  const sentryDsn = stripMatchingOuterQuotes(
    process.env.VITE_SENTRY_DSN || process.env.SENTRY_DSN || "",
  );
  const sentryEnvironment = stripMatchingOuterQuotes(
    process.env.VITE_SENTRY_ENVIRONMENT ||
      process.env.SENTRY_ENVIRONMENT ||
      process.env.NODE_ENV ||
      "production",
  );
  const rawSampleRate = Number.parseFloat(
    stripMatchingOuterQuotes(
      process.env.VITE_SENTRY_TRACES_SAMPLE_RATE ||
        process.env.SENTRY_TRACES_SAMPLE_RATE ||
        "0.2",
    ) || "0.2",
  );
  const posthogKey = stripMatchingOuterQuotes(
    process.env.VITE_POSTHOG_KEY ||
      process.env.POSTHOG_API_KEY ||
      process.env.POSTHOG_PROJECT_TOKEN ||
      "",
  );
  const posthogHost = normalizeServiceUrl(
    process.env.VITE_POSTHOG_HOST || process.env.POSTHOG_HOST,
    "https://us.i.posthog.com",
  );

  return {
    apiUrl: requestOrigin ? browserApiUrl : apiUrl,
    publicApiUrl,
    apiBaseUrl: publicApiUrl,
    authPortalUrl,
    ...(appUrl ? { appUrl } : {}),
    oauthClientId,
    ...(sentryDsn ? { sentryDsn } : {}),
    sentryEnvironment: sentryEnvironment || "production",
    sentryTracesSampleRate: Number.isFinite(rawSampleRate)
      ? Math.min(1, Math.max(0, rawSampleRate))
      : 0.2,
    ...(posthogKey ? { posthogKey } : {}),
    posthogHost,
  };
}

const host = process.env.HOST?.trim() || "0.0.0.0";
const rawPort =
  process.env.PORT?.trim() ||
  process.env.SCACE_PRODUCTION_PORT?.trim() ||
  process.env.PRODUCTION_PORT?.trim() ||
  "3000";
const port = Number(
  process.env.NGINX_PORT && rawPort === process.env.NGINX_PORT
    ? process.env.SCACE_PRODUCTION_PORT?.trim() ||
        process.env.PRODUCTION_PORT?.trim() ||
        "3000"
    : rawPort,
);

/** @type {Record<string, string>} */
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** @param {string} pathname */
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

/** @param {http.IncomingMessage} req */
function readNodeRequestBody(req) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/**
 * @param {string} cookieHeader
 * @param {boolean} isHttpsRequest
 */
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

/**
 * @param {http.ServerResponse} res
 * @param {Response} webResponse
 * @param {boolean} [isHttpsRequest]
 */
async function sendWebResponse(res, webResponse, isHttpsRequest = true) {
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

  const nodeStream = Readable.fromWeb(/** @type {any} */ (webResponse.body));
  await new Promise((resolve, reject) => {
    nodeStream.on("error", reject);
    res.on("finish", resolve);
    nodeStream.pipe(res);
  });
}

function renderIndexHtml(requestOrigin) {
  const indexPath = path.resolve(distDir, "index.html");
  if (!existsSync(indexPath)) {
    return null;
  }
  const html = readFileSync(indexPath, "utf8");
  const serialized = JSON.stringify(getRuntimeConfig(requestOrigin)).replace(/</g, "\\u003c");
  const scriptTag = `<script>window.__SCACE_PRODUCTION_RUNTIME_CONFIG__=${serialized};</script>`;
  if (html.includes("</head>")) {
    return html.replace("</head>", `  ${scriptTag}\n  </head>`);
  }
  return `${scriptTag}\n${html}`;
}

const server = http.createServer(async (req, res) => {
  try {
    const method = req.method || "GET";
    const forwardedProto = req.headers["x-forwarded-proto"];
    const proto =
      typeof forwardedProto === "string" && forwardedProto.trim().length > 0
        ? forwardedProto.split(",")[0].trim()
        : "http";
    const forwardedHost = req.headers["x-forwarded-host"];
    const effectiveHost =
      typeof forwardedHost === "string" && forwardedHost.trim().length > 0
        ? forwardedHost.split(",")[0].trim()
        : req.headers.host || `localhost:${port}`;
    const reqUrl = new URL(req.url || "/", `${proto}://${effectiveHost}`);
    const pathname = reqUrl.pathname;

    if (pathname === "/healthz") {
      const cfg = getRuntimeConfig();
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(
        JSON.stringify({
          status: "ok",
          service: "scace-production",
          apiTarget: cfg.apiUrl,
          publicApiUrl: cfg.publicApiUrl,
          authPortalUrl: cfg.authPortalUrl,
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
      res.end(`window.__SCACE_PRODUCTION_RUNTIME_CONFIG__=${serialized};\n`);
      return;
    }

    if (isProxiedApiPath(pathname)) {
      const apiTarget = getRuntimeConfig().apiUrl;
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
      await sendWebResponse(res, upstream, proto.toLowerCase() === "https");
      return;
    }

    if (method !== "GET" && method !== "HEAD") {
      res.statusCode = 405;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Method not allowed." }));
      return;
    }

    let decodedPathname;
    try {
      decodedPathname = decodeURIComponent(pathname);
    } catch {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Malformed request path." }));
      return;
    }

    const cleanPath = decodedPathname.replace(/^\/+/, "");
    if (cleanPath.length > 0 && cleanPath !== "index.html") {
      const candidate = path.resolve(distDir, cleanPath);
      if (
        candidate.startsWith(distDir + path.sep) &&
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
        } else {
          res.setHeader("Cache-Control", "public, max-age=3600");
        }
        if (method === "HEAD") {
          res.end();
          return;
        }
        createReadStream(candidate).pipe(res);
        return;
      }

      if (pathname.startsWith("/assets/")) {
        res.statusCode = 404;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "Asset not found." }));
        return;
      }
    }

    const renderedHtml = renderIndexHtml(`${proto}://${effectiveHost}`);
    if (!renderedHtml) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          error: "Production web bundle is not built (dist/index.html missing).",
        }),
      );
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    if (method === "HEAD") {
      res.end();
      return;
    }
    res.end(renderedHtml);
  } catch (err) {
    console.error("[scace-production] Request error:", err);
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          error: "Production web server failed to process request.",
        }),
      );
    } else {
      res.end();
    }
  }
});

server.listen(port, host, () => {
  console.log(
    `[scace-production] Listening on http://${host}:${port} (API target: ${getRuntimeConfig().apiUrl})`,
  );
});
