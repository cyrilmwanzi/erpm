import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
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

function isRequestHttps(req: {
  headers: Record<string, string | string[] | undefined>;
  socket?: { encrypted?: boolean };
}): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const protoValue = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  if (protoValue) {
    return protoValue.split(',')[0].trim().toLowerCase() === 'https';
  }
  return Boolean(req.socket?.encrypted);
}

function createApiProxyEntry(apiTarget: string) {
  return {
    target: apiTarget,
    changeOrigin: true,
    configure(proxy: {
      on: (
        event: string,
        listener: (...args: never[]) => void,
      ) => void;
    }) {
      proxy.on(
        'proxyReq',
        (
          proxyReq: { setHeader: (name: string, value: string) => void },
          req: {
            headers: Record<string, string | string[] | undefined>;
            socket?: { encrypted?: boolean };
          },
        ) => {
          const hostHeader = req.headers.host;
          const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
          if (host && !req.headers['x-forwarded-host']) {
            proxyReq.setHeader('x-forwarded-host', host);
          }
          if (!req.headers['x-forwarded-proto']) {
            proxyReq.setHeader('x-forwarded-proto', isRequestHttps(req) ? 'https' : 'http');
          }
        },
      );

      proxy.on(
        'proxyRes',
        (
          proxyRes: { headers: Record<string, string | string[] | undefined> },
          req: {
            headers: Record<string, string | string[] | undefined>;
            socket?: { encrypted?: boolean };
          },
        ) => {
          const rawCookies = proxyRes.headers['set-cookie'];
          if (!rawCookies) {
            return;
          }
          const https = isRequestHttps(req);
          if (https) {
            return;
          }
          proxyRes.headers['set-cookie'] = Array.isArray(rawCookies)
            ? rawCookies.map((cookie) => sanitizeSetCookieForLocalProxy(cookie, false))
            : [sanitizeSetCookieForLocalProxy(rawCookies, false)];
        },
      );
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
