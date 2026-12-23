import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const UNIFIED_PACKAGE_PATHS = [
  "packages/db/package.json",
  "packages/sdk/package.json",
  "apps/api/package.json",
  "apps/auth/package.json",
  "apps/docs/package.json",
  "apps/pos/package.json",
];

export const CHANGELOG_PACKAGES = [
  { name: "@scace/api", relPath: "apps/api/CHANGELOG.md", label: "API (`@scace/api`)" },
  { name: "@scace/auth", relPath: "apps/auth/CHANGELOG.md", label: "Auth Portal (`@scace/auth`)" },
  { name: "@scace/docs", relPath: "apps/docs/CHANGELOG.md", label: "Docs (`@scace/docs`)" },
  { name: "pos", relPath: "apps/pos/CHANGELOG.md", label: "POS app (`pos`)" },
  { name: "@scace/db", relPath: "packages/db/CHANGELOG.md", label: "Database (`@scace/db`)" },
  { name: "@scace/sdk", relPath: "packages/sdk/CHANGELOG.md", label: "TypeScript SDK (`@scace/sdk`)" },
];

export function parseCliArgs(argv) {
  const positionals = [];
  const flags = new Set();
  const options = new Map();

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg || arg === "--") continue;
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        const key = arg.slice(0, eqIdx);
        const val = arg.slice(eqIdx + 1);
        flags.add(key);
        options.set(key, val);
      } else {
        flags.add(arg);
        const next = argv[i + 1];
        if (
          next &&
          !next.startsWith("-") &&
          ["--before", "--head", "--version", "--out", "--notes-file"].includes(arg)
        ) {
          options.set(arg, next);
          i += 1;
        }
      }
    } else if (arg.startsWith("-")) {
      flags.add(arg);
    } else {
      positionals.push(arg);
    }
  }

  return {
    command: positionals[0] || "check",
    positionals,
    flags,
    options,
  };
}

export function parseSemver(versionStr) {
  const match = String(versionStr || "").trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareSemver(aStr, bStr) {
  const a = parseSemver(aStr);
  const b = parseSemver(bStr);
  if (!a || !b) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return 1;
    if (a[i] < b[i]) return -1;
  }
  return 0;
}

export function computeAndroidVersionCode(versionStr) {
  const parsed = parseSemver(versionStr);
  if (!parsed) return 1;
  const [major, minor, patch] = parsed;
  return major * 10000 + minor * 100 + patch;
}

export function computeMajorMinor(versionStr) {
  const parsed = parseSemver(versionStr);
  if (!parsed) return "1.0";
  return `${parsed[0]}.${parsed[1]}`;
}

export function getUnifiedVersion(repoRoot) {
  let highest = "1.0.0";
  for (const relPath of UNIFIED_PACKAGE_PATHS) {
    const absPath = resolve(repoRoot, relPath);
    if (!existsSync(absPath)) continue;
    const pkg = JSON.parse(readFileSync(absPath, "utf8"));
    if (pkg.version && compareSemver(pkg.version, highest) > 0) {
      highest = pkg.version;
    }
  }
  return highest;
}

function isNonZeroGitRef(ref) {
  const trimmed = String(ref || "").trim();
  return Boolean(trimmed) && !/^0+$/.test(trimmed);
}

function runGit(repoRoot, args) {
  return spawnSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
  });
}

function gitCommitExists(repoRoot, ref) {
  if (!isNonZeroGitRef(ref)) return false;
  const res = runGit(repoRoot, ["cat-file", "-e", `${ref}^{commit}`]);
  return res.status === 0;
}

function gitTagExistsLocally(repoRoot, tagName) {
  const res = runGit(repoRoot, ["rev-parse", "--verify", `refs/tags/${tagName}`]);
  return res.status === 0;
}

function readPackageVersionAtRef(repoRoot, ref, relPath = "package.json") {
  const res = runGit(repoRoot, ["show", `${ref}:${relPath}`]);
  if (res.status !== 0 || !res.stdout) return null;
  try {
    const parsed = JSON.parse(res.stdout);
    return typeof parsed.version === "string" ? parsed.version : null;
  } catch {
    return null;
  }
}

export function parseChangedFilesOutput(stdout) {
  let touchedPackageJson = false;
  let touchedChangelog = false;
  const deletedChangesets = [];

  for (const rawLine of String(stdout || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\t|\s+/);
    const status = parts[0] || "";
    const filePath = parts[parts.length - 1] || "";

    if (
      status.startsWith("D") &&
      filePath.startsWith(".changeset/") &&
      filePath.toLowerCase().endsWith(".md") &&
      filePath.toLowerCase() !== ".changeset/readme.md"
    ) {
      deletedChangesets.push(filePath.replace(/^\.changeset\//, ""));
    }

    if (
      (status.startsWith("M") || status.startsWith("A")) &&
      (filePath === "package.json" || filePath.endsWith("/package.json"))
    ) {
      touchedPackageJson = true;
    }

    if (
      (status.startsWith("M") || status.startsWith("A")) &&
      filePath.endsWith("CHANGELOG.md")
    ) {
      touchedChangelog = true;
    }
  }

  return {
    deletedChangesets: [...new Set(deletedChangesets)].sort(),
    touchedPackageJson,
    touchedChangelog,
  };
}

/**
 * Detects whether the current push/commit consumed Changesets (e.g. a merged
 * "chore(release): version packages" PR via merge commit, squash merge, or rebase merge).
 */
export function detectConsumedChangesets({
  repoRoot,
  beforeSha = process.env.GITHUB_EVENT_BEFORE || "",
  headRef = "HEAD",
  hasPendingChangesets = false,
  targetVersion = getUnifiedVersion(repoRoot),
} = {}) {
  let diffStdout = "";
  let baseRefForVersionCheck = null;

  if (gitCommitExists(repoRoot, beforeSha)) {
    const diffRes = runGit(repoRoot, [
      "diff",
      "--name-status",
      beforeSha,
      headRef,
    ]);
    if (diffRes.status === 0 && diffRes.stdout) {
      diffStdout = diffRes.stdout;
      baseRefForVersionCheck = beforeSha;
    }
  }

  if (!diffStdout) {
    // `-m --first-parent` is essential so GitHub merge commits (`Merge pull request #...`)
    // emit changed/deleted files against the target branch instead of returning empty output.
    const treeRes = runGit(repoRoot, [
      "diff-tree",
      "--no-commit-id",
      "--name-status",
      "-r",
      "-m",
      "--first-parent",
      headRef,
    ]);
    if (treeRes.status === 0 && treeRes.stdout) {
      diffStdout = treeRes.stdout;
    }
    if (gitCommitExists(repoRoot, `${headRef}^1`)) {
      baseRefForVersionCheck = `${headRef}^1`;
    }
  }

  const parsed = parseChangedFilesOutput(diffStdout);
  const previousVersion = baseRefForVersionCheck
    ? readPackageVersionAtRef(repoRoot, baseRefForVersionCheck, "package.json") ||
      readPackageVersionAtRef(repoRoot, baseRefForVersionCheck, "packages/sdk/package.json")
    : null;

  const versionBumped =
    Boolean(previousVersion) && compareSemver(targetVersion, previousVersion) > 0;
  const unifiedTagExists = gitTagExistsLocally(repoRoot, `v${targetVersion}`);

  const consumedByDeletedChangesets =
    parsed.deletedChangesets.length > 0 && parsed.touchedPackageJson;
  const consumedByVersionBumpWithoutTag =
    versionBumped &&
    !hasPendingChangesets &&
    !unifiedTagExists &&
    (parsed.touchedPackageJson || parsed.touchedChangelog);

  return {
    consumed: consumedByDeletedChangesets || consumedByVersionBumpWithoutTag,
    deletedChangesets: parsed.deletedChangesets,
    touchedPackageJson: parsed.touchedPackageJson,
    touchedChangelog: parsed.touchedChangelog,
    previousVersion,
    versionBumped,
    unifiedTagExists,
    detectionReason: consumedByDeletedChangesets
      ? "deleted-changesets"
      : consumedByVersionBumpWithoutTag
        ? "version-bump-untagged"
        : "none",
  };
}

export function extractChangelogSection(markdown, version) {
  const normalizedVersion = String(version || "").replace(/^v/, "").trim();
  if (!markdown || !normalizedVersion) return "";

  const lines = markdown.split(/\r?\n/);
  const escaped = normalizedVersion.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const headerRegex = new RegExp(`^##\\s+v?${escaped}(?:\\s|$)`);

  let inSection = false;
  const collected = [];

  for (const line of lines) {
    if (headerRegex.test(line.trim())) {
      inSection = true;
      continue;
    }
    if (inSection && /^##\s+/.test(line.trim())) {
      break;
    }
    if (inSection) {
      collected.push(line);
    }
  }

  return collected.join("\n").trim();
}

function extractMeaningfulBullets(sectionMarkdown) {
  const bullets = [];
  let currentSubheading = null;
  const lines = String(sectionMarkdown || "").split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("### ")) {
      currentSubheading = trimmed.replace(/^###\s+/, "").trim();
      continue;
    }

    if (trimmed.startsWith("- ")) {
      const content = trimmed.slice(2).trim();
      // Skip noise lines produced by Changesets fixed-dependency bumps
      if (/^Updated dependencies(?:\s+\[.*\])?$/i.test(content)) {
        continue;
      }
      if (/^@scace\/[a-z0-9-]+@\d+\.\d+\.\d+/i.test(content)) {
        continue;
      }
      bullets.push({
        type: currentSubheading || "Changes",
        text: content,
      });
    }
  }

  return bullets;
}

export function buildReleaseNotes({
  repoRoot,
  version,
  githubRepository = process.env.GITHUB_REPOSITORY || "owner/scace",
  repositoryOwner = process.env.GITHUB_REPOSITORY_OWNER ||
    (process.env.GITHUB_REPOSITORY || "owner/scace").split("/")[0] ||
    "owner",
} = {}) {
  const cleanVersion = String(version || getUnifiedVersion(repoRoot)).replace(/^v/, "");
  const [major, minor] = parseSemver(cleanVersion) || [1, 0];
  const majorMinor = `${major}.${minor}`;
  const ownerLower = String(repositoryOwner).toLowerCase();

  const groupedByType = new Map();
  const packageFallbacks = [];

  for (const pkg of CHANGELOG_PACKAGES) {
    const absPath = resolve(repoRoot, pkg.relPath);
    if (!existsSync(absPath)) continue;
    const raw = readFileSync(absPath, "utf8");
    const section = extractChangelogSection(raw, cleanVersion);
    if (!section) continue;

    const bullets = extractMeaningfulBullets(section);
    if (bullets.length === 0) {
      packageFallbacks.push(pkg.label);
      continue;
    }

    for (const bullet of bullets) {
      const bucket = groupedByType.get(bullet.type) || new Map();
      const existing = bucket.get(bullet.text) || new Set();
      existing.add(pkg.name);
      bucket.set(bullet.text, existing);
      groupedByType.set(bullet.type, bucket);
    }
  }

  const lines = [`## Scace v${cleanVersion}`, ""];

  if (groupedByType.size > 0) {
    lines.push("### Changelog", "");
    for (const [changeType, entries] of groupedByType.entries()) {
      lines.push(`#### ${changeType}`, "");
      for (const [text, pkgs] of entries.entries()) {
        const pkgList = [...pkgs].sort().join(", ");
        lines.push(`- ${text} (${pkgList})`);
      }
      lines.push("");
    }
  } else if (packageFallbacks.length > 0) {
    lines.push(
      "### Changelog",
      "",
      `Synchronized unified monorepo release across ${packageFallbacks.join(", ")}.`,
      "",
    );
  } else {
    lines.push(
      "### Changelog",
      "",
      `Unified Scace monorepo release \`v${cleanVersion}\`.`,
      "",
    );
  }

  lines.push(
    "### Published Artifacts",
    "",
    `- **TypeScript SDK (npm)**: \`npm install @scace/sdk@${cleanVersion}\``,
    `- **API Image (GHCR)**: \`ghcr.io/${ownerLower}/scace-api:${cleanVersion}\` (also \`${majorMinor}\`, \`latest\`)`,
    `- **Auth Portal Image (GHCR)**: \`ghcr.io/${ownerLower}/scace-auth:${cleanVersion}\``,
    `- **Docs Image (GHCR)**: \`ghcr.io/${ownerLower}/scace-docs:${cleanVersion}\``,
    `- **POS Web Image (GHCR)**: \`ghcr.io/${ownerLower}/scace-pos:${cleanVersion}\``,
    `- **Production Web Image (GHCR)**: \`ghcr.io/${ownerLower}/scace-production:${cleanVersion}\``,
    `- **POS Web & Desktop**: \`scace-pos-web.tar.gz\` and cross-platform desktop installers (attached to this release)`,
    `- **Production Web & Desktop**: \`scace-production-web.tar.gz\` and cross-platform desktop installers (attached to this release)`,
    `- **Android APK**: \`scace-v${cleanVersion}.apk\` (attached to this release, \`versionCode ${computeAndroidVersionCode(cleanVersion)}\`)`,
    "",
    `Compare changes in [\`${githubRepository}\`](https://github.com/${githubRepository}/releases/tag/v${cleanVersion}).`,
    "",
  );

  return lines.join("\n");
}
