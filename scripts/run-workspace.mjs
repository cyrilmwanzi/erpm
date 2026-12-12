#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const WORKSPACES = {
  "@scace/db": {
    dir: "packages/db",
    distMarkers: ["dist/index.js", "src/generated/prisma/client.ts"],
  },
  "@scace/sdk": {
    dir: "packages/sdk",
    distMarkers: ["dist/esm/index.js", "dist/cjs/index.js"],
  },
  "@scace/api": {
    dir: "apps/api",
    distMarkers: ["dist/main.js"],
  },
  "@scace/docs": {
    dir: "apps/docs",
    distMarkers: ["dist"],
  },
  "@scace/auth": {
    dir: "apps/auth",
    distMarkers: ["dist"],
  },
};

function hasPnpmOnPath() {
  const res = spawnSync(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    ["--version"],
    { stdio: "ignore" },
  );
  return !res.error && res.status === 0;
}

function removeStaleTsBuildInfo(wsMeta) {
  const pkgDir = path.join(rootDir, wsMeta.dir);
  if (!fs.existsSync(pkgDir)) return;
  const missingDist = wsMeta.distMarkers.some(
    (marker) => !fs.existsSync(path.join(pkgDir, marker)),
  );
  if (!missingDist) return;

  for (const entry of fs.readdirSync(pkgDir)) {
    if (entry.endsWith(".tsbuildinfo")) {
      fs.rmSync(path.join(pkgDir, entry), { force: true });
    }
  }
}

function hasBuiltMarkers(wsMeta) {
  const pkgDir = path.join(rootDir, wsMeta.dir);
  return wsMeta.distMarkers.every((marker) => fs.existsSync(path.join(pkgDir, marker)));
}

function runWorkspaceScript(
  pkgName,
  scriptName,
  extraArgs = [],
  usePnpm = false,
  ifMissing = false,
) {
  const wsMeta = WORKSPACES[pkgName];
  if (!wsMeta) {
    console.error(`[run-workspace] Unknown workspace package: ${pkgName}`);
    process.exit(1);
  }

  if (ifMissing && hasBuiltMarkers(wsMeta)) {
    return;
  }

  if (scriptName === "build" || scriptName === "test") {
    removeStaleTsBuildInfo(wsMeta);
  }

  const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
  const pnpmBin = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

  const cmd = usePnpm ? pnpmBin : npmBin;
  const cmdArgs = usePnpm
    ? ["--filter", pkgName, scriptName, ...(extraArgs.length ? ["--", ...extraArgs] : [])]
    : ["--prefix", wsMeta.dir, "run", scriptName, ...(extraArgs.length ? ["--", ...extraArgs] : [])];

  const res = spawnSync(cmd, cmdArgs, {
    cwd: rootDir,
    stdio: "inherit",
    env: process.env,
  });

  if (res.error) {
    console.error(`[run-workspace] Failed to run ${cmd} for ${pkgName} (${scriptName}):`, res.error);
    process.exit(1);
  }
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

const rawArgs = process.argv.slice(2);
const ifMissing = rawArgs.includes("--if-missing");
const args = rawArgs.filter((a) => a !== "--if-missing");

if (args.length === 0) {
  console.error(
    "Usage: node scripts/run-workspace.mjs [--if-missing] <pkg> <script> | --seq <pkg:script> ...",
  );
  process.exit(1);
}

const usePnpm = hasPnpmOnPath();

if (args[0] === "--seq") {
  for (const token of args.slice(1)) {
    const colonIdx = token.indexOf(":");
    if (colonIdx <= 0) {
      console.error(`[run-workspace] Invalid --seq entry "${token}". Expected <pkg>:<script>.`);
      process.exit(1);
    }
    const pkgName = token.slice(0, colonIdx);
    const scriptName = token.slice(colonIdx + 1);
    runWorkspaceScript(pkgName, scriptName, [], usePnpm, ifMissing);
  }
} else {
  const [pkgName, scriptName, ...rest] = args;
  if (!pkgName || !scriptName) {
    console.error(
      "Usage: node scripts/run-workspace.mjs [--if-missing] <pkg> <script> [-- ...args]",
    );
    process.exit(1);
  }
  const ddIdx = rest.indexOf("--");
  const extraArgs = ddIdx >= 0 ? rest.slice(ddIdx + 1) : rest;
  runWorkspaceScript(pkgName, scriptName, extraArgs, usePnpm, ifMissing);
}
