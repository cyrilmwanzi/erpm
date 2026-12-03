import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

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

const apiTarget = normalizeApiTarget(
  process.env.SCACE_API_URL || process.env.API_URL || process.env.VITE_API_URL,
);

const devPort = Number(process.env.SCACE_AUTH_PORT || "3001");

export default defineConfig({
  define: {
    "import.meta.env.VITE_API_URL": JSON.stringify(apiTarget),
  },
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
    },
  },
  plugins: [tailwindcss(), tanstackStart(), viteReact()],
});
