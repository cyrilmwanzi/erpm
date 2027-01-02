import fs from 'node:fs';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import tsConfigPaths from 'vite-tsconfig-paths';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(currentDir, '../..');

function normalizeApiTarget(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return 'https://api.scace.io';
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

function sanitizeSetCookieForLocalProxy(cookieHeader: string, isHttpsRequest: boolean): string {
  if (isHttpsRequest) {
    return cookieHeader;
  }
  return cookieHeader
    .replace(/;\s*Domain=[^;]+/gi, '')
    .replace(/;\s*Secure/gi, '')
    .replace(/;\s*Partitioned/gi, '')
    .replace(/;\s*SameSite=None/gi, '; SameSite=Lax');
}

function isRequestHttps(req: IncomingMessage): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const protoValue = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  if (protoValue) {
    return protoValue.split(',')[0].trim().toLowerCase() === 'https';
  }
  return Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
}

function createApiProxyEntry(apiTarget: string): ProxyOptions {
  return {
    target: apiTarget,
    changeOrigin: true,
    configure(proxy) {
      proxy.on('proxyReq', (proxyReq, req) => {
        const hostHeader = req.headers.host;
        const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
        if (host && !req.headers['x-forwarded-host']) {
          proxyReq.setHeader('x-forwarded-host', host);
        }
        if (!req.headers['x-forwarded-proto']) {
          proxyReq.setHeader('x-forwarded-proto', isRequestHttps(req) ? 'https' : 'http');
        }
      });

      proxy.on('proxyRes', (proxyRes, req) => {
        const rawCookies = proxyRes.headers['set-cookie'];
        if (!rawCookies || isRequestHttps(req)) {
          return;
        }
        proxyRes.headers['set-cookie'] = Array.isArray(rawCookies)
          ? rawCookies.map((cookie) => sanitizeSetCookieForLocalProxy(cookie, false))
          : [sanitizeSetCookieForLocalProxy(rawCookies, false)];
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, rootDir, '');
  const env = { ...rootEnv, ...process.env };
  const apiTarget = normalizeApiTarget(env.SCACE_API_URL || env.API_URL || env.VITE_API_URL);
  const devPort = Number(env.SCACE_APP_PORT || env.APP_PORT || '3000');
  const proxyConfig = {
    '/api/v1': createApiProxyEntry(apiTarget),
    '/api/auth': createApiProxyEntry(apiTarget),
    '/.well-known': createApiProxyEntry(apiTarget),
    '/mcp': createApiProxyEntry(apiTarget),
  };

  return {
    envDir: rootDir,
    plugins: [
      tsConfigPaths(),
      tailwindcss(),
      tanstackStart(),
      react(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(currentDir, 'dist');
          const srcAssets = path.resolve(currentDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
      {
        name: 'serve-pos-dist',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const rawUrl = req.url || '';
            const [pathname] = rawUrl.split('?');
            if (pathname === '/pos' || pathname === '/pos/') {
              const htmlPath = path.resolve(currentDir, 'public/pos/index.html');
              if (fs.existsSync(htmlPath)) {
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.setHeader('Cache-Control', 'no-cache');
                res.end(fs.readFileSync(htmlPath, 'utf8'));
                return;
              }
            }
            if (pathname.startsWith('/pos/')) {
              const rel = pathname.slice('/pos/'.length);
              const filePath = path.resolve(currentDir, 'public/pos', rel);
              if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
                const ext = path.extname(filePath).toLowerCase();
                const mimeTypes: Record<string, string> = {
                  '.js': 'application/javascript; charset=utf-8',
                  '.css': 'text/css; charset=utf-8',
                  '.html': 'text/html; charset=utf-8',
                  '.png': 'image/png',
                  '.svg': 'image/svg+xml',
                  '.ico': 'image/x-icon',
                  '.json': 'application/json; charset=utf-8',
                  '.woff': 'font/woff',
                  '.woff2': 'font/woff2',
                };
                res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
                res.setHeader('Cache-Control', 'public, max-age=3600');
                res.end(fs.readFileSync(filePath));
                return;
              }
            }
            next();
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(currentDir, 'src'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: devPort,
      allowedHosts: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      proxy: proxyConfig,
    },
    preview: {
      host: '0.0.0.0',
      port: devPort,
      allowedHosts: true,
      proxy: proxyConfig,
    },
  };
});
