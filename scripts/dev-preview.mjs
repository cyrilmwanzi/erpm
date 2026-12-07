import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const rootEnvPath = path.join(rootDir, ".env");
if (fs.existsSync(rootEnvPath)) {
  for (const rawLine of fs.readFileSync(rootEnvPath, "utf8").split(/\r?\n/)) {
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

const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";

function resolveBin(workspaceRelDir, binName) {
  const localBin = path.join(rootDir, workspaceRelDir, "node_modules/.bin", binName);
  if (fs.existsSync(localBin)) return localBin;
  const hoistedBin = path.join(rootDir, "node_modules/.bin", binName);
  if (fs.existsSync(hoistedBin)) return hoistedBin;
  return null;
}

function resolveDocsPort() {
  const rawPort = process.env.PORT;
  if (rawPort && (!process.env.NGINX_PORT || rawPort !== process.env.NGINX_PORT)) {
    return rawPort;
  }
  return process.env.DOCS_PORT || process.env.DEFAULT_APP_PORT || "3000";
}

const apiPort = process.env.SCACE_API_PORT || process.env.API_PORT || "3002";
const authPort = process.env.SCACE_AUTH_PORT || process.env.AUTH_PORT || "3001";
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

function runSyncCommand(bin, args, cwd, label) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      stdio: "inherit",
      env: process.env,
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} exited with code ${code}`));
    });
  });
}

function removeStaleTsBuildInfo(pkgRelDir) {
  const pkgDir = path.join(rootDir, pkgRelDir);
  if (!fs.existsSync(pkgDir)) return;
  for (const entry of fs.readdirSync(pkgDir)) {
    if (entry.endsWith(".tsbuildinfo")) {
      fs.rmSync(path.join(pkgDir, entry), { force: true });
    }
  }
}

if (
  !fs.existsSync(path.join(rootDir, "packages/db/dist/index.js")) ||
  !fs.existsSync(path.join(rootDir, "packages/db/src/generated/prisma/client.ts"))
) {
  removeStaleTsBuildInfo("packages/db");
  await runSyncCommand(
    npmBin,
    ["run", "build"],
    path.join(rootDir, "packages/db"),
    "@scace/db build",
  );
}

if (
  !fs.existsSync(path.join(rootDir, "packages/sdk/dist/esm/index.js")) ||
  !fs.existsSync(path.join(rootDir, "packages/sdk/dist/cjs/index.js"))
) {
  removeStaleTsBuildInfo("packages/sdk");
  await runSyncCommand(
    npmBin,
    ["run", "build"],
    path.join(rootDir, "packages/sdk"),
    "@scace/sdk build",
  );
}

if (!fs.existsSync(path.join(rootDir, "apps/docs/src/generated/api-catalog.json"))) {
  await runSyncCommand(
    process.execPath,
    ["scripts/generate-docs.mjs"],
    path.join(rootDir, "apps/docs"),
    "docs:generate",
  );
}

const tsxBin = resolveBin("apps/api", "tsx");
const authViteBin = resolveBin("apps/auth", "vite");
const docsViteBin = resolveBin("apps/docs", "vite");

const apiProc = spawn(
  tsxBin ?? npmBin,
  tsxBin ? ["watch", "src/main.ts"] : ["run", "dev"],
  {
    cwd: path.join(rootDir, "apps/api"),
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: apiPort,
      HOST: apiHost,
      AUTH_PORTAL_URL: process.env.AUTH_PORTAL_URL || authPortalUrl,
      CORS_ALLOWED_ORIGINS: corsAllowedOrigins,
    },
  },
);

const authProc = spawn(
  authViteBin ?? npmBin,
  authViteBin
    ? ["dev", "--port", authPort, "--host", "0.0.0.0"]
    : ["run", "dev", "--", "--port", authPort, "--host", "0.0.0.0"],
  {
    cwd: path.join(rootDir, "apps/auth"),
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
  docsViteBin ?? npmBin,
  docsViteBin
    ? ["dev", "--port", docsPort, "--host", "0.0.0.0"]
    : ["run", "dev", "--", "--port", docsPort, "--host", "0.0.0.0"],
  {
    cwd: path.join(rootDir, "apps/docs"),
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
