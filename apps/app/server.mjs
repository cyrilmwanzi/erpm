import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function applyEnvFile(filePath) {
  if (!filePath) return;
  const resolved = path.resolve(filePath);
  if (!existsSync(resolved)) return;
  for (const rawLine of readFileSync(resolved, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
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
    if (key && (current === undefined || current.trim() === '') && val.trim() !== '') {
      process.env[key] = val;
    }
  }
}

const explicitEnvFile =
  process.env.ENV_FILE?.trim() || process.env.SCACE_ENV_FILE?.trim();
for (const envCandidate of [
  explicitEnvFile,
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '.env'),
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
]) {
  applyEnvFile(envCandidate);
}

const distClientDir = path.resolve(__dirname, 'dist/client');
const publicDir = path.resolve(__dirname, 'public');
const serverEntryPath = path.resolve(__dirname, 'dist/server/server.js');

function stripMatchingOuterQuotes(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeServiceUrl(raw, fallback) {
  const trimmed = stripMatchingOuterQuotes(raw);
  if (!trimmed) return fallback;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

function normalizeDomainHost(raw, fallback) {
  const trimmed = stripMatchingOuterQuotes(raw);
  if (!trimmed) return fallback;
  return (
    trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .toLowerCase() || fallback
  );
}

function isInternalDockerUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === 'host.docker.internal' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return true;
    }
    if (!host.includes('.') && !host.includes(':')) {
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
    'https://api.scace.io',
  );
  const publicApiRaw =
    process.env.SCACE_PUBLIC_API_URL ||
    process.env.PUBLIC_API_URL ||
    process.env.VITE_SCACE_PUBLIC_API_URL ||
    process.env.VITE_SCACE_API_URL ||
    process.env.VITE_API_URL ||
    process.env.SCACE_API_BASE_URL ||
    '';
  const apiIsInternal = isInternalDockerUrl(apiUrl);
  const explicitPublicApi = stripMatchingOuterQuotes(publicApiRaw)
    ? normalizeServiceUrl(publicApiRaw, apiUrl)
    : '';
  const publicApiUrl = explicitPublicApi || (apiIsInternal ? requestOrigin || '' : apiUrl);
  const browserApiUrl = explicitPublicApi || (apiIsInternal ? requestOrigin || '' : apiUrl);
  const authPortalUrl = normalizeServiceUrl(
    process.env.SCACE_AUTH_URL ||
      process.env.SCACE_AUTH_PORTAL_URL ||
      process.env.AUTH_PORTAL_URL ||
      process.env.SCACE_AUTH_BASE_URL ||
      process.env.VITE_SCACE_AUTH_URL ||
      process.env.VITE_AUTH_PORTAL_URL,
    'https://auth.scace.io',
  );
  const tenantAppDomain = normalizeDomainHost(
    process.env.SCACE_TENANT_APP_DOMAIN ||
      process.env.TENANT_APP_DOMAIN ||
      process.env.VITE_TENANT_APP_DOMAIN,
    'app.scace.io',
  );
  const customerAuthDomain = normalizeDomainHost(
    process.env.SCACE_CUSTOMER_AUTH_DOMAIN ||
      process.env.CUSTOMER_AUTH_DOMAIN ||
      process.env.VITE_CUSTOMER_AUTH_DOMAIN,
    'customers.auth.scace.io',
  );
  const appUrl = normalizeServiceUrl(
    process.env.SCACE_APP_URL ||
      process.env.VITE_SCACE_APP_URL ||
      process.env.VITE_APP_URL,
    `https://${tenantAppDomain}`,
  );
  const oauthClientId =
    stripMatchingOuterQuotes(
      process.env.SCACE_OAUTH_CLIENT_ID ||
        process.env.VITE_SCACE_OAUTH_CLIENT_ID ||
        'scace_erp',
    ) || 'scace_erp';

  const sentryDsn = stripMatchingOuterQuotes(
    process.env.VITE_SENTRY_DSN || process.env.SENTRY_DSN || '',
  );
  const sentryEnvironment = stripMatchingOuterQuotes(
    process.env.VITE_SENTRY_ENVIRONMENT || process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'production',
  );
  const rawSampleRate = Number.parseFloat(
    stripMatchingOuterQuotes(
      process.env.VITE_SENTRY_TRACES_SAMPLE_RATE || process.env.SENTRY_TRACES_SAMPLE_RATE || '1.0',
    ) || '1.0',
  );
  const posthogKey = stripMatchingOuterQuotes(
    process.env.VITE_POSTHOG_KEY || process.env.POSTHOG_API_KEY || process.env.POSTHOG_PROJECT_TOKEN || '',
  );
  const posthogHost =
    normalizeServiceUrl(
      process.env.VITE_POSTHOG_HOST || process.env.POSTHOG_HOST,
      'https://us.i.posthog.com',
    );

  return {
    apiUrl: requestOrigin ? browserApiUrl : apiUrl,
    publicApiUrl,
    apiBaseUrl: publicApiUrl,
    authPortalUrl,
    appUrl,
    tenantAppDomain,
    customerAuthDomain,
    oauthClientId,
    ...(sentryDsn ? { sentryDsn } : {}),
    sentryEnvironment: sentryEnvironment || 'production',
    sentryTracesSampleRate: Number.isFinite(rawSampleRate)
      ? Math.min(1, Math.max(0, rawSampleRate))
      : 1.0,
    ...(posthogKey ? { posthogKey } : {}),
    posthogHost,
  };
}

const HOST = process.env.HOST?.trim() || '0.0.0.0';
const rawPort =
  process.env.PORT?.trim() ||
  process.env.SCACE_APP_PORT?.trim() ||
  process.env.APP_PORT?.trim() ||
  '3000';
const PORT = Number(
  process.env.NGINX_PORT && rawPort === process.env.NGINX_PORT
    ? process.env.SCACE_APP_PORT?.trim() || process.env.APP_PORT?.trim() || '3000'
    : rawPort,
);
const apiTarget = getRuntimeConfig().apiUrl;

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

if (!existsSync(serverEntryPath)) {
  console.error(`Missing server bundle at ${serverEntryPath}. Run "bun run build" first.`);
  process.exit(1);
}

const serverModule = await import(serverEntryPath);
const ssrEntry = serverModule.default;

function isProxiedApiPath(pathname) {
  return (
    pathname === '/api/v1' ||
    pathname.startsWith('/api/v1/') ||
    pathname === '/api/auth' ||
    pathname.startsWith('/api/auth/') ||
    pathname === '/.well-known' ||
    pathname.startsWith('/.well-known/') ||
    pathname === '/mcp' ||
    pathname.startsWith('/mcp/')
  );
}

function readNodeRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function resolveSafeStaticFile(baseDir, urlPath) {
  if (!existsSync(baseDir)) {
    return null;
  }
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const relativePath = decodedPath.replace(/^\/+/, '');
  if (!relativePath) {
    return null;
  }
  const resolved = path.resolve(baseDir, relativePath);
  if (resolved !== baseDir && !resolved.startsWith(`${baseDir}${path.sep}`)) {
    return null;
  }
  if (!existsSync(resolved)) {
    return null;
  }
  const stat = statSync(resolved);
  if (!stat.isFile()) {
    return null;
  }
  return { filePath: resolved, stat };
}

function sendStaticFile(req, res, fileInfo, isHashedAsset) {
  const ext = path.extname(fileInfo.filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', fileInfo.stat.size);
  res.setHeader(
    'Cache-Control',
    isHashedAsset ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
  );

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = createReadStream(fileInfo.filePath);
  stream.on('error', (err) => {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end('Internal Server Error');
    } else {
      res.destroy(err);
    }
  });
  stream.pipe(res);
}

function sanitizeSetCookieForLocalProxy(cookieHeader, isHttpsRequest) {
  if (isHttpsRequest) {
    return cookieHeader;
  }
  return cookieHeader
    .replace(/;\s*Domain=[^;]+/gi, '')
    .replace(/;\s*Secure/gi, '')
    .replace(/;\s*Partitioned/gi, '')
    .replace(/;\s*SameSite=None/gi, '; SameSite=Lax');
}

async function sendWebResponse(res, webResponse, isHttpsRequest = true) {
  res.statusCode = webResponse.status;
  if (webResponse.statusText) {
    res.statusMessage = webResponse.statusText;
  }

  const setCookies =
    typeof webResponse.headers.getSetCookie === 'function'
      ? webResponse.headers.getSetCookie()
      : [];

  for (const [key, value] of webResponse.headers.entries()) {
    const lower = key.toLowerCase();
    if (lower === 'set-cookie' || lower === 'transfer-encoding') continue;
    res.setHeader(key, value);
  }
  if (setCookies.length > 0) {
    res.setHeader(
      'set-cookie',
      setCookies.map((c) => sanitizeSetCookieForLocalProxy(c, isHttpsRequest)),
    );
  } else {
    const fallbackSetCookie = webResponse.headers.get('set-cookie');
    if (fallbackSetCookie) {
      res.setHeader(
        'set-cookie',
        sanitizeSetCookieForLocalProxy(fallbackSetCookie, isHttpsRequest),
      );
    }
  }

  if (!webResponse.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(webResponse.body);
  nodeStream.on('error', (err) => {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end('Internal Server Error');
    } else {
      res.destroy(err);
    }
  });
  nodeStream.pipe(res);
}

function createWebRequest(req) {
  const protoHeader = req.headers['x-forwarded-proto'];
  const protocol = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'http';
  const forwardedHost = req.headers['x-forwarded-host'];
  const host =
    typeof forwardedHost === 'string' && forwardedHost.trim().length > 0
      ? forwardedHost.split(',')[0].trim()
      : (req.headers.host ?? `127.0.0.1:${PORT}`);
  const url = new URL(req.url ?? '/', `${protocol}://${host}`);

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, value);
    }
  }

  const method = req.method ?? 'GET';
  const init = {
    method,
    headers,
  };

  if (method !== 'GET' && method !== 'HEAD') {
    init.body = Readable.toWeb(req);
    init.duplex = 'half';
  }

  return new Request(url, init);
}

const server = http.createServer(async (req, res) => {
  try {
    const method = req.method ?? 'GET';
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto =
      typeof protoHeader === 'string' && protoHeader.trim().length > 0
        ? protoHeader.split(',')[0].trim()
        : 'http';
    const forwardedHost = req.headers['x-forwarded-host'];
    const effectiveHost =
      typeof forwardedHost === 'string' && forwardedHost.trim().length > 0
        ? forwardedHost.split(',')[0].trim()
        : (req.headers.host ?? `127.0.0.1:${PORT}`);
    const reqUrl = new URL(req.url ?? '/', `${proto}://${effectiveHost}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/healthz' || pathname === '/health') {
      const cfg = getRuntimeConfig();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          status: 'ok',
          message: 'OK',
          service: 'scace-app',
          apiTarget: cfg.apiUrl,
          publicApiUrl: cfg.publicApiUrl,
          authPortalUrl: cfg.authPortalUrl,
          tenantAppDomain: cfg.tenantAppDomain,
          customerAuthDomain: cfg.customerAuthDomain,
        }),
      );
      return;
    }

    if (pathname === '/runtime-config.json') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(getRuntimeConfig(`${proto}://${effectiveHost}`)));
      return;
    }

    if (pathname === '/runtime-config.js') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      const serialized = JSON.stringify(getRuntimeConfig(`${proto}://${effectiveHost}`)).replace(
        /</g,
        '\\u003c',
      );
      res.end(`window.__SCACE_RUNTIME_CONFIG__=${serialized};\n`);
      return;
    }

    if (isProxiedApiPath(pathname)) {
      const targetUrl = `${apiTarget}${reqUrl.pathname}${reqUrl.search}`;
      const forwardHeaders = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        const lower = key.toLowerCase();
        if (!value || lower === 'host' || lower === 'connection' || lower === 'content-length') {
          continue;
        }
        forwardHeaders.set(key, Array.isArray(value) ? value.join(', ') : value);
      }
      forwardHeaders.set('x-forwarded-host', effectiveHost);
      forwardHeaders.set('x-forwarded-proto', proto);

      const body = method !== 'GET' && method !== 'HEAD' ? await readNodeRequestBody(req) : undefined;
      const upstream = await fetch(targetUrl, {
        method,
        headers: forwardHeaders,
        body,
        redirect: 'manual',
      });
      await sendWebResponse(res, upstream, proto === 'https');
      return;
    }

    if (method === 'GET' || method === 'HEAD') {
      if (pathname === '/pos' || pathname === '/pos/') {
        const posIndex = resolveSafeStaticFile(publicDir, '/pos/index.html');
        if (posIndex) {
          sendStaticFile(req, res, posIndex, false);
          return;
        }
      }

      const clientFile = resolveSafeStaticFile(distClientDir, pathname);
      if (clientFile) {
        sendStaticFile(req, res, clientFile, pathname.startsWith('/assets/'));
        return;
      }

      const publicFile = resolveSafeStaticFile(publicDir, pathname);
      if (publicFile) {
        sendStaticFile(req, res, publicFile, false);
        return;
      }
    }

    const webRequest = createWebRequest(req);
    const webResponse = await ssrEntry.fetch(webRequest);

    if (method === 'HEAD') {
      res.statusCode = webResponse.status;
      if (webResponse.statusText) {
        res.statusMessage = webResponse.statusText;
      }
      for (const [key, value] of webResponse.headers.entries()) {
        if (key.toLowerCase() === 'transfer-encoding') continue;
        res.setHeader(key, value);
      }
      res.end();
      return;
    }

    await sendWebResponse(res, webResponse, proto === 'https');
  } catch (error) {
    console.error('SSR server error:', error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Internal Server Error');
    } else {
      res.end();
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Scace ERP server listening on http://${HOST}:${PORT} (API proxy: ${apiTarget})`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
