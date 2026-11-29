import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const pnpmBin = path.join(rootDir, "node_modules/.bin/pnpm");

function resolveDocsPort() {
  const rawPort = process.env.PORT;
  if (rawPort && (!process.env.NGINX_PORT || rawPort !== process.env.NGINX_PORT)) {
    return rawPort;
  }
  return process.env.DEFAULT_APP_PORT || "3000";
}

const apiPort = process.env.SCACE_API_PORT || "3002";
const authPort = process.env.SCACE_AUTH_PORT || "3001";
const docsPort = resolveDocsPort();
const apiHost = process.env.SCACE_API_HOST || "127.0.0.1";
const apiUrl = `http://${apiHost}:${apiPort}`;
const authPortalUrl = `http://127.0.0.1:${authPort}`;

const defaultCorsOrigins = [
  `http://localhost:${docsPort}`,
  `http://127.0.0.1:${docsPort}`,
  `http://localhost:${authPort}`,
  `http://127.0.0.1:${authPort}`,
  "https://auth.scace.io",
].join(",");

const corsAllowedOrigins = process.env.CORS_ALLOWED_ORIGINS
  ? `${process.env.CORS_ALLOWED_ORIGINS},${authPortalUrl},http://localhost:${authPort}`
  : defaultCorsOrigins;

if (!fs.existsSync(path.join(rootDir, "apps/docs/src/generated/api-catalog.json"))) {
  const gen = spawn(pnpmBin, ["--filter", "@scace/docs", "docs:generate"], {
    cwd: rootDir,
    stdio: "inherit",
    env: process.env,
  });
  await new Promise((resolve, reject) => {
    gen.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`docs:generate exited with code ${code}`));
    });
  });
}

const apiProc = spawn(pnpmBin, ["--filter", "@scace/api", "dev"], {
  cwd: rootDir,
  stdio: "inherit",
  env: {
    ...process.env,
    PORT: apiPort,
    HOST: apiHost,
    AUTH_PORTAL_URL: process.env.AUTH_PORTAL_URL || authPortalUrl,
    CORS_ALLOWED_ORIGINS: corsAllowedOrigins,
  },
});

const authProc = spawn(
  pnpmBin,
  ["--filter", "@scace/auth", "exec", "vite", "dev", "--port", authPort, "--host", "0.0.0.0"],
  {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: authPort,
      SCACE_AUTH_PORT: authPort,
      SCACE_API_URL: process.env.SCACE_API_URL || apiUrl,
      VITE_API_URL: process.env.VITE_API_URL || apiUrl,
    },
  },
);

const docsProc = spawn(
  pnpmBin,
  ["--filter", "@scace/docs", "exec", "vite", "dev", "--port", docsPort, "--host", "0.0.0.0"],
  {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: docsPort,
      SCACE_API_URL: apiUrl,
    },
  },
);

let shuttingDown = false;
function shutdown(signal = "SIGTERM") {
  if (shuttingDown) return;
  shuttingDown = true;
  if (!apiProc.killed) apiProc.kill(signal);
  if (!authProc.killed) authProc.kill(signal);
  if (!docsProc.killed) docsProc.kill(signal);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

apiProc.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`[dev-preview] @scace/api exited with code ${code}`);
    shutdown("SIGTERM");
    process.exit(code ?? 1);
  }
});

authProc.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`[dev-preview] @scace/auth exited with code ${code}`);
    shutdown("SIGTERM");
    process.exit(code ?? 1);
  }
});

docsProc.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`[dev-preview] @scace/docs exited with code ${code}`);
    shutdown("SIGTERM");
    process.exit(code ?? 1);
  }
});
