#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

export function ensurePnpm() {
  const pnpmBin = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const check = spawnSync(pnpmBin, ["--version"], { stdio: "ignore" });
  if (!check.error && check.status === 0) {
    return true;
  }

  const corepackBin = process.platform === "win32" ? "corepack.cmd" : "corepack";
  const enableRes = spawnSync(corepackBin, ["enable", "pnpm"], {
    stdio: "inherit",
  });

  const localBinDir = path.join(rootDir, "node_modules/.bin");
  try {
    fs.mkdirSync(localBinDir, { recursive: true });
    const localPnpm = path.join(
      localBinDir,
      process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    );
    if (!fs.existsSync(localPnpm)) {
      if (process.platform === "win32") {
        fs.writeFileSync(localPnpm, "@echo off\r\ncorepack pnpm %*\r\n", "utf8");
      } else {
        fs.writeFileSync(localPnpm, '#!/bin/sh\nexec corepack pnpm "$@"\n', {
          mode: 0o755,
        });
      }
    }
    const pathSep = process.platform === "win32" ? ";" : ":";
    const currentPath = process.env.PATH || "";
    if (!currentPath.split(pathSep).includes(localBinDir)) {
      process.env.PATH = `${localBinDir}${pathSep}${currentPath}`;
    }
  } catch {
    // Ignore read-only node_modules errors
  }

  const recheck = spawnSync(pnpmBin, ["--version"], { stdio: "ignore" });
  if (!recheck.error && recheck.status === 0) {
    return true;
  }

  const corepackCheck = spawnSync(corepackBin, ["pnpm", "--version"], {
    stdio: "ignore",
  });
  if (!corepackCheck.error && corepackCheck.status === 0) {
    return true;
  }

  return !enableRes.error && enableRes.status === 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ok = ensurePnpm();
  if (!ok) {
    console.error("[ensure-pnpm] Unable to enable pnpm via corepack.");
    process.exit(1);
  }
}
