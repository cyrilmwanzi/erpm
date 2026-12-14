import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { ensurePnpm } from "./ensure-pnpm.mjs";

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

function resolvePnpmCommand() {
  const pnpmBin = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  let check = spawnSync(pnpmBin, ["--version"], { stdio: "ignore" });
  if (check.error || check.status !== 0) {
    ensurePnpm();
    check = spawnSync(pnpmBin, ["--version"], { stdio: "ignore" });
  }
  if (!check.error && check.status === 0) {
    return { bin: pnpmBin, prefixArgs: [] };
  }
  const corepackBin = process.platform === "win32" ? "corepack.cmd" : "corepack";
  return { bin: corepackBin, prefixArgs: ["pnpm"] };
}

const pnpmCmd = resolvePnpmCommand();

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
    return Number(rawPort);
  }
  return Number(process.env.DOCS_PORT || process.env.DEFAULT_APP_PORT || "3000");
}

function isPortAvailable(port, host = "0.0.0.0") {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.unref();
    tester.once("error", () => resolve(false));
    tester.once("listening", () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, host);
  });
}

async function waitForPortAvailable(port, host, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isPortAvailable(port, host)) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return isPortAvailable(port, host);
}

async function allocateFreePort(preferredPort, excludedPorts, host = "0.0.0.0") {
  if (!excludedPorts.has(preferredPort) && (await waitForPortAvailable(preferredPort, host, 1500))) {
    return preferredPort;
  }
  for (let offset = 1; offset <= 25; offset += 1) {
    const candidate = preferredPort + offset;
    if (excludedPorts.has(candidate)) continue;
    if (await isPortAvailable(candidate, host)) {
      return candidate;
    }
  }
  return preferredPort;
}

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

function hasWorkspaceDepsReady() {
  return (
    fs.existsSync(path.join(rootDir, "apps/api/node_modules/.bin/tsx")) &&
    fs.existsSync(path.join(rootDir, "apps/api/node_modules/@scace/db/package.json")) &&
    fs.existsSync(path.join(rootDir, "apps/auth/node_modules/.bin/vite")) &&
    fs.existsSync(path.join(rootDir, "apps/auth/node_modules/@scace/sdk/package.json")) &&
    fs.existsSync(path.join(rootDir, "apps/docs/node_modules/.bin/vite"))
  );
}

if (!hasWorkspaceDepsReady()) {
  try {
    await runSyncCommand(
      pnpmCmd.bin,
      [...pnpmCmd.prefixArgs, "install", "--prefer-offline"],
      rootDir,
      "pnpm install",
    );
  } catch {
    await runSyncCommand(
      pnpmCmd.bin,
      [...pnpmCmd.prefixArgs, "install"],
      rootDir,
      "pnpm install",
    );
  }
}

const needsDbBuild =
  !fs.existsSync(path.join(rootDir, "packages/db/dist/index.js")) ||
  !fs.existsSync(path.join(rootDir, "packages/db/dist/generated/prisma/client.js")) ||
  !fs.existsSync(path.join(rootDir, "packages/db/src/generated/prisma/client.ts"));

const needsSdkBuild =
  !fs.existsSync(path.join(rootDir, "packages/sdk/dist/esm/index.js")) ||
  !fs.existsSync(path.join(rootDir, "packages/sdk/dist/cjs/index.js"));

const needsDocsGenerate = !fs.existsSync(
  path.join(rootDir, "apps/docs/src/generated/api-catalog.json"),
);

async function ensureBackendPackagesBuilt() {
  if (needsDbBuild) {
    removeStaleTsBuildInfo("packages/db");
    await runSyncCommand(
      pnpmCmd.bin,
      [...pnpmCmd.prefixArgs, "--filter", "@scace/db", "build"],
      rootDir,
      "@scace/db build",
    );
  }
  if (needsSdkBuild) {
    removeStaleTsBuildInfo("packages/sdk");
    await runSyncCommand(
      pnpmCmd.bin,
      [...pnpmCmd.prefixArgs, "--filter", "@scace/sdk", "build"],
      rootDir,
      "@scace/sdk build",
    );
  }
}

async function ensureDocsCatalogGenerated() {
  if (needsDocsGenerate) {
    await runSyncCommand(
      process.execPath,
      ["scripts/generate-docs.mjs"],
      path.join(rootDir, "apps/docs"),
      "docs:generate",
    );
  }
}

const apiHost = process.env.SCACE_API_HOST || "127.0.0.1";
const docsPortNum = resolveDocsPort();
const docsPortFree = await waitForPortAvailable(docsPortNum, "0.0.0.0", 10000);
if (!docsPortFree) {
  console.error(`[dev-preview] Port ${docsPortNum} is still in use after waiting 10s.`);
  process.exit(1);
}

const preferredAuthPort = Number(process.env.SCACE_AUTH_PORT || process.env.AUTH_PORT || "3001");
const preferredApiPort = Number(process.env.SCACE_API_PORT || process.env.API_PORT || "3002");

const usedPorts = new Set([docsPortNum]);
const authPortNum = await allocateFreePort(preferredAuthPort, usedPorts, "0.0.0.0");
usedPorts.add(authPortNum);
const apiPortNum = await allocateFreePort(preferredApiPort, usedPorts, apiHost);
usedPorts.add(apiPortNum);

const docsPort = String(docsPortNum);
const authPort = String(authPortNum);
const apiPort = String(apiPortNum);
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

const tsxBin = resolveBin("apps/api", "tsx");
const authViteBin = resolveBin("apps/auth", "vite");
const docsViteBin = resolveBin("apps/docs", "vite");

const spawnOptionsBase = {
  stdio: "inherit",
  detached: process.platform !== "win32",
};

const children = [];
let shuttingDown = false;

function killChildTree(child, signal) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  try {
    if (process.platform !== "win32") {
      process.kill(-child.pid, signal);
    } else {
      child.kill(signal);
    }
  } catch {
    try {
      child.kill(signal);
    } catch {
      // Ignore already-exited processes
    }
  }
}

function shutdown(signal = "SIGTERM", exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    killChildTree(child, signal);
  }

  const forceKillTimer = setTimeout(() => {
    for (const child of children) {
      killChildTree(child, "SIGKILL");
    }
    process.exit(exitCode);
  }, 2000);
  forceKillTimer.unref();

  Promise.all(
    children.map(
      (child) =>
        new Promise((resolve) => {
          if (child.exitCode !== null || child.signalCode !== null) {
            resolve();
            return;
          }
          child.once("exit", resolve);
        }),
    ),
  ).then(() => {
    clearTimeout(forceKillTimer);
    process.exit(exitCode);
  });
}

process.on("SIGINT", () => shutdown("SIGINT", 0));
process.on("SIGTERM", () => shutdown("SIGTERM", 0));
process.on("SIGHUP", () => shutdown("SIGTERM", 0));

function registerChild(proc, label) {
  children.push(proc);
  proc.on("error", (err) => {
    if (!shuttingDown) {
      console.error(`[dev-preview] ${label} failed to start:`, err);
      shutdown("SIGTERM", 1);
    }
  });
  proc.on("exit", (code) => {
    if (!shuttingDown) {
      console.error(`[dev-preview] ${label} exited with code ${code}`);
      shutdown("SIGTERM", code ?? 1);
    }
  });
  return proc;
}

const docsReadyPromise = ensureDocsCatalogGenerated().then(() => {
  if (shuttingDown) return;
  const docsProc = spawn(
    docsViteBin ?? pnpmCmd.bin,
    docsViteBin
      ? ["dev", "--port", docsPort, "--strictPort", "--host", "0.0.0.0"]
      : [
          ...pnpmCmd.prefixArgs,
          "run",
          "dev",
          "--",
          "--port",
          docsPort,
          "--strictPort",
          "--host",
          "0.0.0.0",
        ],
    {
      ...spawnOptionsBase,
      cwd: path.join(rootDir, "apps/docs"),
      env: {
        ...process.env,
        PORT: docsPort,
        DOCS_PORT: docsPort,
        SCACE_API_URL: apiUrl,
      },
    },
  );
  registerChild(docsProc, "@scace/docs");
});

const backendReadyPromise = ensureBackendPackagesBuilt().then(() => {
  if (shuttingDown) return;
  const apiProc = spawn(
    tsxBin ?? pnpmCmd.bin,
    tsxBin ? ["watch", "src/main.ts"] : [...pnpmCmd.prefixArgs, "run", "dev"],
    {
      ...spawnOptionsBase,
      cwd: path.join(rootDir, "apps/api"),
      env: {
        ...process.env,
        PORT: apiPort,
        HOST: apiHost,
        AUTH_PORTAL_URL: process.env.AUTH_PORTAL_URL || authPortalUrl,
        CORS_ALLOWED_ORIGINS: corsAllowedOrigins,
      },
    },
  );
  registerChild(apiProc, "@scace/api");

  const authProc = spawn(
    authViteBin ?? pnpmCmd.bin,
    authViteBin
      ? ["dev", "--port", authPort, "--strictPort", "--host", "0.0.0.0"]
      : [
          ...pnpmCmd.prefixArgs,
          "run",
          "dev",
          "--",
          "--port",
          authPort,
          "--strictPort",
          "--host",
          "0.0.0.0",
        ],
    {
      ...spawnOptionsBase,
      cwd: path.join(rootDir, "apps/auth"),
      env: {
        ...process.env,
        PORT: authPort,
        SCACE_AUTH_PORT: authPort,
        SCACE_API_URL: process.env.SCACE_API_URL || apiUrl,
        VITE_API_URL: process.env.VITE_API_URL || apiUrl,
      },
    },
  );
  registerChild(authProc, "@scace/auth");
});

try {
  await Promise.all([docsReadyPromise, backendReadyPromise]);
} catch (err) {
  if (!shuttingDown) {
    console.error("[dev-preview] Startup failed:", err);
    shutdown("SIGTERM", 1);
  }
}

