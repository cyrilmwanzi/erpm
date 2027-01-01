import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");
const publicDir = path.resolve(__dirname, "public");

const DOCS_WELL_KNOWN_FILES = new Set([
  "/.well-known/agent.json",
  "/.well-known/mcp.json",
]);

function isAgentAssetPath(pathname: string): boolean {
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

function resolveMarkdownRelativePath(pathname: string): string | null {
  const clean = pathname === "/" ? "/" : `/${pathname.replace(/^\/+|\/+$/g, "")}`;
  if (clean === "/") return "index.md";
  if (clean === "/api") return "api.md";
  if (clean.startsWith("/docs/") || clean.startsWith("/api/")) {
    return `${clean.replace(/^\/+/, "")}.md`;
  }
  return null;
}

function createAgentDocsPlugin(): Plugin {
  const attachMiddleware = (server: {
    middlewares: {
      use: (
        fn: (
          req: { method?: string; url?: string; headers: Record<string, string | string[] | undefined> },
          res: {
            statusCode: number;
            setHeader: (name: string, value: string) => void;
            end: (body?: string) => void;
          },
          next: () => void,
        ) => void,
      ) => void;
    };
  }) => {
    server.middlewares.use((req, res, next) => {
      const method = req.method || "GET";
      const parsed = new URL(req.url || "/", "http://127.0.0.1");
      const pathname = parsed.pathname;

      if (method === "OPTIONS" && isAgentAssetPath(pathname)) {
        res.statusCode = 204;
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Accept, Content-Type");
        res.end();
        return;
      }

      if (method === "GET" || method === "HEAD") {
        const format = (parsed.searchParams.get("format") || "").toLowerCase();
        const accept = String(req.headers.accept || "").toLowerCase();
        const wantsMd =
          format === "md" ||
          format === "markdown" ||
          accept.includes("text/markdown") ||
          accept.includes("text/x-markdown");

        if (wantsMd) {
          const mdRel = resolveMarkdownRelativePath(pathname);
          if (mdRel) {
            const candidate = path.resolve(publicDir, mdRel);
            if (
              candidate.startsWith(publicDir + path.sep) &&
              existsSync(candidate) &&
              statSync(candidate).isFile()
            ) {
              res.statusCode = 200;
              res.setHeader("Content-Type", "text/markdown; charset=utf-8");
              res.setHeader("Vary", "Accept");
              res.setHeader("Access-Control-Allow-Origin", "*");
              res.setHeader(
                "Link",
                `</llms.txt>; rel="describedby"; type="text/plain", </openapi.json>; rel="service-desc"; type="application/openapi+json"`,
              );
              if (method === "HEAD") {
                res.end();
                return;
              }
              createReadStream(candidate).pipe(res as unknown as NodeJS.WritableStream);
              return;
            }
          }
        }

        if (isAgentAssetPath(pathname)) {
          const cleanPath = decodeURIComponent(pathname).replace(/^\/+/, "");
          const candidate = path.resolve(publicDir, cleanPath);
          if (
            candidate.startsWith(publicDir + path.sep) &&
            existsSync(candidate) &&
            statSync(candidate).isFile()
          ) {
            const contentType =
              pathname === "/openapi.json"
                ? "application/openapi+json; charset=utf-8"
                : pathname.endsWith(".json")
                  ? "application/json; charset=utf-8"
                  : pathname.endsWith(".md")
                    ? "text/markdown; charset=utf-8"
                    : pathname.endsWith(".xml")
                      ? "application/xml; charset=utf-8"
                      : "text/plain; charset=utf-8";
            res.statusCode = 200;
            res.setHeader("Content-Type", contentType);
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.setHeader("X-Robots-Tag", "all");
            if (method === "HEAD") {
              res.end();
              return;
            }
            createReadStream(candidate).pipe(res as unknown as NodeJS.WritableStream);
            return;
          }
        }

        const mdRelForLink = resolveMarkdownRelativePath(pathname);
        if (mdRelForLink) {
          res.setHeader("Vary", "Accept");
          res.setHeader(
            "Link",
            `</${mdRelForLink}>; rel="alternate"; type="text/markdown", </llms.txt>; rel="describedby"; type="text/plain", </openapi.json>; rel="service-desc"; type="application/openapi+json"`,
          );
        }
      }

      next();
    });
  };

  return {
    name: "scace-docs-agent-artifacts",
    configureServer: attachMiddleware,
    configurePreviewServer: attachMiddleware,
  };
}

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, rootDir, "");
  const env = { ...rootEnv, ...process.env };

  const apiTarget =
    env.SCACE_API_URL || env.API_URL || "http://127.0.0.1:3002";
  const devPort = Number(env.DOCS_PORT || "3000");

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
    plugins: [createAgentDocsPlugin(), tailwindcss(), tanstackStart(), viteReact()],
  };
});
