import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");

function normalizeApiTarget(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return "https://auth.scace.io";
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, rootDir, "");
  const env = { ...rootEnv, ...process.env };

  const apiTarget = normalizeApiTarget(
    env.SCACE_API_URL || env.API_URL || env.VITE_API_URL,
  );
  const devPort = Number(env.SCACE_AUTH_PORT || env.AUTH_PORT || "3001");

  return {
    envDir: rootDir,
    server: {
      host: "0.0.0.0",
      port: devPort,
      allowedHosts: true,
      hmr: false,
      proxy: {
        "/api/v1": {
          target: apiTarget,
          changeOrigin: true,
        },
        "/api/auth": {
          target: apiTarget,
          changeOrigin: true,
        },
        "/.well-known": {
          target: apiTarget,
          changeOrigin: true,
        },
        "/mcp": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: "0.0.0.0",
      port: devPort,
      allowedHosts: true,
      proxy: {
        "/api/v1": {
          target: apiTarget,
          changeOrigin: true,
        },
        "/api/auth": {
          target: apiTarget,
          changeOrigin: true,
        },
        "/.well-known": {
          target: apiTarget,
          changeOrigin: true,
        },
        "/mcp": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    plugins: [tailwindcss(), tanstackStart(), viteReact()],
  };
});
