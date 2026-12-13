#!/usr/bin/env node
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const docsRoot = resolve(__dirname, "..");
const outDir = resolve(process.argv[2] || "/app/docs-runtime");
const serverDistDir = join(docsRoot, "dist/server");

function packageNameFromSpecifier(specifier) {
  if (specifier.startsWith("@")) {
    return specifier.split("/").slice(0, 2).join("/");
  }
  return specifier.split("/")[0];
}

function resolvePackageDir(pkgName, fromDir) {
  let current = resolve(fromDir);
  while (true) {
    const candidate = join(current, "node_modules", pkgName);
    if (existsSync(join(candidate, "package.json"))) {
      return realpathSync(candidate);
    }
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

function walkJsFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsFiles(fullPath));
    } else if (entry.name.endsWith(".js") || entry.name.endsWith(".mjs")) {
      results.push(fullPath);
    }
  }
  return results;
}

function collectSeedPackages() {
  const seeds = new Set(["react", "react-dom"]);
  const importRegex =
    /(?:^|[;\n])\s*import\s+(?:[^"';\n]*?\s+from\s+)?["']([^"'./][^"']*)["']/g;

  for (const filePath of [join(docsRoot, "server.mjs"), ...walkJsFiles(serverDistDir)]) {
    const content = readFileSync(filePath, "utf8");
    const preamble = filePath.endsWith("server.mjs")
      ? content.slice(0, 4096)
      : content.slice(0, 16384);
    for (const match of preamble.matchAll(importRegex)) {
      const specifier = match[1];
      if (!specifier.startsWith("node:") && !specifier.startsWith("http")) {
        seeds.add(packageNameFromSpecifier(specifier));
      }
    }
  }

  return seeds;
}

function collectTransitiveClosure(seeds) {
  const resolved = new Map();
  const queue = [...seeds].map((name) => ({ name, fromDir: docsRoot }));

  while (queue.length > 0) {
    const { name, fromDir } = queue.shift();
    if (resolved.has(name)) continue;

    const pkgDir = resolvePackageDir(name, fromDir);
    if (!pkgDir) continue;
    resolved.set(name, pkgDir);

    const pkgJson = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
    const deps = {
      ...(pkgJson.dependencies ?? {}),
      ...(pkgJson.optionalDependencies ?? {}),
    };

    for (const [peer, version] of Object.entries(pkgJson.peerDependencies ?? {})) {
      if (
        !peer.startsWith("@types/") &&
        peer !== "typescript" &&
        !pkgJson.peerDependenciesMeta?.[peer]?.optional
      ) {
        deps[peer] = version;
      }
    }

    for (const depName of Object.keys(deps)) {
      queue.push({ name: depName, fromDir: pkgDir });
    }
  }

  return resolved;
}

function main() {
  if (!existsSync(join(serverDistDir, "server.js"))) {
    throw new Error(`Missing built docs server bundle at ${serverDistDir}/server.js`);
  }

  const seeds = collectSeedPackages();
  const runtimePackages = collectTransitiveClosure(seeds);

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, "node_modules"), { recursive: true });

  cpSync(join(docsRoot, "dist"), join(outDir, "dist"), { recursive: true });
  copyFileSync(join(docsRoot, "package.json"), join(outDir, "package.json"));
  copyFileSync(join(docsRoot, "server.mjs"), join(outDir, "server.mjs"));

  for (const [pkgName, pkgDir] of runtimePackages) {
    const destDir = join(outDir, "node_modules", pkgName);
    mkdirSync(dirname(destDir), { recursive: true });
    cpSync(pkgDir, destDir, { recursive: true, dereference: true });
  }

  console.log(
    `[scace-docs] Staged lean runtime (${runtimePackages.size} packages: ${[...runtimePackages.keys()].sort().join(", ")}) -> ${outDir}`,
  );
}

main();
