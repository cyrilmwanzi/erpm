#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const isWin = process.platform === "win32";

function tryRun(cmd, cmdArgs) {
  try {
    const res = spawnSync(cmd, cmdArgs, {
      stdio: "inherit",
      env: process.env,
    });
    if (res.error) {
      return null;
    }
    return res.status ?? 0;
  } catch {
    return null;
  }
}

// 1. Direct pnpm executable
const pnpmBin = isWin ? "pnpm.cmd" : "pnpm";
let status = tryRun(pnpmBin, args);
if (status !== null) {
  process.exit(status);
}

// 2. Try enabling corepack
tryRun("corepack", ["enable"]);
status = tryRun(pnpmBin, args);
if (status !== null) {
  process.exit(status);
}

// 3. Direct corepack pnpm invocation
status = tryRun("corepack", ["pnpm", ...args]);
if (status !== null) {
  process.exit(status);
}

// 4. npx fallback
const npxBin = isWin ? "npx.cmd" : "npx";
status = tryRun(npxBin, ["--yes", "pnpm@12.26.0", ...args]);
if (status !== null) {
  process.exit(status);
}

console.error("[pnpm-wrapper] Could not execute pnpm via pnpm, corepack, or npx.");
process.exit(1);
