import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distClientDir = path.resolve(__dirname, 'dist/client');
const publicDir = path.resolve(__dirname, 'public');
const serverEntryPath = path.resolve(__dirname, 'dist/server/server.js');

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
const HOST = process.env.HOST ?? '0.0.0.0';

function normalizeServiceUrl(raw, fallback) {
  const trimmed = typeof raw === 'string' ? raw.trim().replace(/^["']+|["']+$/g, '').trim() : '';
  if (!trimmed) return fallback;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

function getRuntimeConfig() {
  return {
    apiBaseUrl: normalizeServiceUrl(
      process.env.SCACE_API_URL || process.env.API_URL || process.env.VITE_SCACE_API_URL,
      'https://api.scace.io',
    ),
    authPortalUrl: normalizeServiceUrl(
      process.env.SCACE_AUTH_URL ||
        process.env.SCACE_AUTH_PORTAL_URL ||
        process.env.AUTH_PORTAL_URL ||
        process.env.VITE_SCACE_AUTH_URL,
      'https://auth.scace.io',
    ),
    oauthClientId:
      (
        process.env.SCACE_OAUTH_CLIENT_ID ||
        process.env.VITE_SCACE_OAUTH_CLIENT_ID ||
        'scace_erp'
      ).trim() || 'scace_erp',
  };
}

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
  console.error(`Missing server bundle at ${serverEntryPath}. Run "pnpm run build" first.`);
  process.exit(1);
}

const serverModule = await import(serverEntryPath);
const ssrEntry = serverModule.default;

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
    isHashedAsset ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'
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

function createWebRequest(req) {
  const protoHeader = req.headers['x-forwarded-proto'];
  const protocol = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'http';
  const host = req.headers.host ?? `127.0.0.1:${PORT}`;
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
    const requestUrl = req.url ?? '/';
    const pathname = requestUrl.split('?')[0] ?? '/';

    if (pathname === '/healthz' || pathname === '/health') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('OK');
      return;
    }

    if (pathname === '/runtime-config.json') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(getRuntimeConfig()));
      return;
    }

    if (pathname === '/runtime-config.js') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      const serialized = JSON.stringify(getRuntimeConfig()).replace(/</g, '\\u003c');
      res.end(`window.__SCACE_RUNTIME_CONFIG__=${serialized};\n`);
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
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

    res.statusCode = webResponse.status;
    if (webResponse.statusText) {
      res.statusMessage = webResponse.statusText;
    }

    const setCookies =
      typeof webResponse.headers.getSetCookie === 'function'
        ? webResponse.headers.getSetCookie()
        : [];

    for (const [key, value] of webResponse.headers.entries()) {
      if (key.toLowerCase() === 'set-cookie') continue;
      res.setHeader(key, value);
    }
    if (setCookies.length > 0) {
      res.setHeader('set-cookie', setCookies);
    }

    if (!webResponse.body || req.method === 'HEAD') {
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
  console.log(`Scace ERP server listening on http://${HOST}:${PORT}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
