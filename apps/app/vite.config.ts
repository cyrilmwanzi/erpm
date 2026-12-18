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

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, rootDir, '');
  const env = { ...rootEnv, ...process.env };
  const apiTarget = normalizeApiTarget(env.SCACE_API_URL || env.API_URL || env.VITE_API_URL);
  const devPort = Number(env.SCACE_APP_PORT || env.APP_PORT || '3000');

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
      proxy: {
        '/api/v1': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/api/auth': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/.well-known': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/mcp': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: '0.0.0.0',
      port: devPort,
      allowedHosts: true,
      proxy: {
        '/api/v1': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/api/auth': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/.well-known': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/mcp': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
