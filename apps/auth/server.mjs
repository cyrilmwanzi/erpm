import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, "../../.env");
if (existsSync(rootEnvPath)) {
  for (const rawLine of readFileSync(rootEnvPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}
const clientDir = path.resolve(__dirname, "dist/client");
const serverEntryPath = path.resolve(__dirname, "dist/server/server.js");

function normalizeApiUrl(raw) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) {
    return "https://auth.scace.io";
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

const host = process.env.HOST || "0.0.0.0";
const rawPort = process.env.PORT || process.env.SCACE_AUTH_PORT || "3001";
const port = Number(
  process.env.NGINX_PORT && rawPort === process.env.NGINX_PORT
    ? process.env.SCACE_AUTH_PORT || "3001"
    : rawPort,
);
const apiTarget = normalizeApiUrl(
  process.env.SCACE_API_URL || process.env.API_URL || process.env.VITE_API_URL,
);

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
    const reqUrl = new URL(
      req.url || "/",
      `${proto}://${req.headers.host || `localhost:${port}`}`,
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
      res.end(JSON.stringify({ apiUrl: apiTarget }));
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
      forwardHeaders.set("x-forwarded-host", req.headers.host || `localhost:${port}`);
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
