#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(__dirname, "..");
const distDir = resolve(apiRoot, "dist");

if (!existsSync(distDir)) {
  console.error(`[api-tests] Compiled output directory not found: ${distDir}`);
  process.exit(1);
}

function collectSpecs(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absPath = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSpecs(absPath));
    } else if (entry.isFile() && entry.name.endsWith(".spec.js")) {
      results.push(relative(apiRoot, absPath).replace(/\\/g, "/"));
    }
  }
  return results;
}

const specs = collectSpecs(distDir).sort((a, b) => {
  if (a === "dist/config/env.spec.js") return -1;
  if (b === "dist/config/env.spec.js") return 1;
  return a.localeCompare(b);
});

if (specs.length === 0) {
  console.error("[api-tests] No compiled *.spec.js files were found under apps/api/dist.");
  process.exit(1);
}

console.log(`[api-tests] Running ${specs.length} compiled spec files...`);
const result = spawnSync(process.execPath, ["--test", ...specs], {
  cwd: apiRoot,
  stdio: "inherit",
});

if (result.error) {
  console.error(`[api-tests] Failed to run node --test: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
