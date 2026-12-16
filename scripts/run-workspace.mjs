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

  let cmd = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  let baseArgs = [];

  try {
    const probe = spawnSync(cmd, ["--version"], { stdio: "ignore" });
    if (probe.error || probe.status !== 0) {
      spawnSync("corepack", ["enable"], { stdio: "ignore" });
      const probe2 = spawnSync(cmd, ["--version"], { stdio: "ignore" });
      if (probe2.error || probe2.status !== 0) {
        cmd = "corepack";
        baseArgs = ["pnpm"];
      }
    }
  } catch {
    cmd = "corepack";
    baseArgs = ["pnpm"];
  }

  const cmdArgs = [
    ...baseArgs,
    "--filter",
    pkgName,
    "run",
    scriptName,
    ...(extraArgs.length ? ["--", ...extraArgs] : []),
  ];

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

if (args[0] === "--seq") {
  for (const token of args.slice(1)) {
    const colonIdx = token.indexOf(":");
    if (colonIdx <= 0) {
      console.error(`[run-workspace] Invalid --seq entry "${token}". Expected <pkg>:<script>.`);
      process.exit(1);
    }
    const pkgName = token.slice(0, colonIdx);
    const scriptName = token.slice(colonIdx + 1);
    runWorkspaceScript(pkgName, scriptName, [], ifMissing);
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
  runWorkspaceScript(pkgName, scriptName, extraArgs, ifMissing);
}
