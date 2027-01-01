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
  path.resolve(__dirname, "../../.env"),
]) {
  applyEnvFile(envCandidate);
}

const clientDir = path.resolve(__dirname, "dist/client");
const serverEntryPath = path.resolve(__dirname, "dist/server/server.js");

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
  const apiUrl = (
    process.env.SCACE_API_URL?.trim() ||
    process.env.API_URL?.trim() ||
    process.env.VITE_API_URL?.trim() ||
    process.env.SCACE_DEFAULT_API_URL?.trim() ||
    "http://127.0.0.1:3002"
  ).replace(/\/+$/, "");
  const explicitPublicApiUrl = (
    process.env.SCACE_PUBLIC_API_URL?.trim() ||
    process.env.PUBLIC_API_URL?.trim() ||
    process.env.VITE_SCACE_PUBLIC_API_URL?.trim() ||
    process.env.VITE_API_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const apiIsInternal = isInternalDockerUrl(apiUrl);
  const publicApiUrl = explicitPublicApiUrl || (apiIsInternal ? requestOrigin || "" : apiUrl);
  const browserApiUrl = explicitPublicApiUrl || (apiIsInternal ? requestOrigin || "" : apiUrl);
  const authPortalUrl = (
    process.env.AUTH_PORTAL_URL?.trim() ||
    process.env.SCACE_AUTH_BASE_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const docsUrl = (
    process.env.DOCS_URL?.trim() ||
    process.env.SCACE_DOCS_URL?.trim() ||
    process.env.VITE_DOCS_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const appUrl = (
    process.env.APP_URL?.trim() ||
    process.env.SCACE_APP_URL?.trim() ||
    process.env.VITE_APP_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");

  return {
    apiUrl: requestOrigin ? browserApiUrl : apiUrl,
    publicApiUrl,
    authPortalUrl,
    docsUrl,
    appUrl,
  };
}

const host = process.env.HOST?.trim() || "0.0.0.0";
const rawPort =
  process.env.PORT?.trim() ||
  process.env.DOCS_PORT?.trim() ||
  process.env.SCACE_DOCS_PORT?.trim() ||
  "3000";
const port = Number(
  process.env.NGINX_PORT && rawPort === process.env.NGINX_PORT
    ? process.env.DOCS_PORT?.trim() ||
        process.env.SCACE_DOCS_PORT?.trim() ||
        "3000"
    : rawPort,
);
const apiTarget = getRuntimeConfig().apiUrl;

const serverEntry = await import(serverEntryPath);
const ssrHandler = serverEntry.default;

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

const DOCS_WELL_KNOWN_FILES = new Set([
  "/.well-known/agent.json",
  "/.well-known/mcp.json",
]);

function isAgentAssetPath(pathname) {
  return (
    pathname === "/llms.txt" ||
    pathname === "/llms-full.txt" ||
    pathname === "/AGENTS.md" ||
    pathname === "/openapi.json" ||
    pathname === "/api-catalog.json" ||
    pathname === "/agent-index.json" ||
    pathname === "/agent.json" ||
    pathname === "/mcp.json" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname.endsWith(".md") ||
    DOCS_WELL_KNOWN_FILES.has(pathname)
  );
}

function resolveMarkdownRelativePath(pathname) {
  const clean = pathname === "/" ? "/" : `/${pathname.replace(/^\/+|\/+$/g, "")}`;
  if (clean === "/") return "index.md";
  if (clean === "/api") return "api.md";
  if (clean.startsWith("/docs/") || clean.startsWith("/api/")) {
    return `${clean.replace(/^\/+/, "")}.md`;
  }
  return null;
}

function wantsMarkdown(req, reqUrl) {
  const format = (reqUrl.searchParams.get("format") || "").toLowerCase();
  if (format === "md" || format === "markdown") return true;
  const accept = String(req.headers.accept || "").toLowerCase();
  return accept.includes("text/markdown") || accept.includes("text/x-markdown");
}

function applyAgentCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Accept, Content-Type");
  res.setHeader("X-Robots-Tag", "all");
}

function isProxiedApiPath(pathname) {
  if (DOCS_WELL_KNOWN_FILES.has(pathname)) {
    return false;
  }
  return (
    pathname === "/api/v1" ||
    pathname.startsWith("/api/v1/") ||
    pathname === "/api/auth" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/.well-known" ||
    pathname.startsWith("/.well-known/") ||
    pathname === "/mcp" ||
    pathname.startsWith("/mcp/")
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

async function sendWebResponse(res, webResponse) {
  res.statusCode = webResponse.status;
  webResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === "transfer-encoding") return;
    res.setHeader(key, value);
  });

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
    const forwardedHost = req.headers["x-forwarded-host"];
    const effectiveHost =
      typeof forwardedHost === "string" && forwardedHost.trim().length > 0
        ? forwardedHost.split(",")[0].trim()
        : req.headers.host || `localhost:${port}`;
    const requestOrigin = `${proto}://${effectiveHost}`;
    const reqUrl = new URL(req.url || "/", requestOrigin);
    const pathname = reqUrl.pathname;

    if (pathname === "/healthz") {
      const cfg = getRuntimeConfig();
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          status: "ok",
          service: "@scace/docs",
          apiTarget,
          publicApiUrl: cfg.publicApiUrl,
        }),
      );
      return;
    }

    if (pathname === "/runtime-config.json") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(getRuntimeConfig(requestOrigin)));
      return;
    }

    if (pathname === "/runtime-config.js") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      const serialized = JSON.stringify(getRuntimeConfig(requestOrigin)).replace(/</g, "\\u003c");
      res.end(`window.__SCACE_DOCS_RUNTIME_CONFIG__=${serialized};\n`);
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
      await sendWebResponse(res, upstream);
      return;
    }

    if (method === "OPTIONS" && isAgentAssetPath(pathname)) {
      res.statusCode = 204;
      applyAgentCorsHeaders(res);
      res.end();
      return;
    }

    if ((method === "GET" || method === "HEAD") && wantsMarkdown(req, reqUrl)) {
      const mdRelPath = resolveMarkdownRelativePath(pathname);
      if (mdRelPath) {
        const mdCandidate = path.resolve(clientDir, mdRelPath);
        if (
          mdCandidate.startsWith(clientDir + path.sep) &&
          existsSync(mdCandidate) &&
          statSync(mdCandidate).isFile()
        ) {
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/markdown; charset=utf-8");
          res.setHeader("Vary", "Accept");
          applyAgentCorsHeaders(res);
          res.setHeader("Link", `</llms.txt>; rel="describedby"; type="text/plain", </openapi.json>; rel="service-desc"; type="application/openapi+json"`);
          if (method === "HEAD") {
            res.end();
            return;
          }
          createReadStream(mdCandidate).pipe(res);
          return;
        }
      }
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
            pathname === "/openapi.json"
              ? "application/openapi+json; charset=utf-8"
              : MIME_TYPES[ext] || "application/octet-stream",
          );
          if (isAgentAssetPath(pathname)) {
            applyAgentCorsHeaders(res);
          }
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
    const mdRelForLink = resolveMarkdownRelativePath(pathname);
    if (mdRelForLink) {
      res.setHeader("Vary", "Accept");
      res.setHeader(
        "Link",
        `</${mdRelForLink}>; rel="alternate"; type="text/markdown", </llms.txt>; rel="describedby"; type="text/plain", </openapi.json>; rel="service-desc"; type="application/openapi+json"`,
      );
    }
    await sendWebResponse(res, webResponse);
  } catch (err) {
    console.error("[scace-docs] Request error:", err);
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Docs server failed to process request." }));
    } else {
      res.end();
    }
  }
});

server.listen(port, host, () => {
  console.log(`[scace-docs] Listening on http://${host}:${port} (API proxy: ${apiTarget})`);
});
