#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildReleaseNotes,
  compareSemver,
  computeAndroidVersionCode,
  computeMajorMinor,
  detectConsumedChangesets,
  getUnifiedVersion as getUnifiedVersionFromRoot,
  parseCliArgs,
  parseSemver,
  UNIFIED_PACKAGE_PATHS,
} from "./release-utils.mjs";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = resolve(__dirname, "..");
const changesetDir = resolve(repoRoot, ".changeset");
const sdkDir = resolve(repoRoot, "packages/sdk");
const sdkPkgPath = resolve(sdkDir, "package.json");
const androidGradlePropsPath = resolve(repoRoot, "apps/android/gradle.properties");
const NPM_REGISTRY_URL = "https://registry.npmjs.org/";

function findChangesetFiles() {
  if (!existsSync(changesetDir)) {
    return [];
  }
  return readdirSync(changesetDir, { withFileTypes: true })
    .filter((entry) => {
      if (!entry.isFile()) return false;
      const lower = entry.name.toLowerCase();
      return lower.endsWith(".md") && lower !== "readme.md";
    })
    .map((entry) => entry.name)
    .sort();
}

function writeGithubOutputs(outputs) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = Object.entries(outputs).map(([k, v]) => `${k}=${v}`);
  appendFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
}

function runCommand(cmd, args, extraEnv = {}, cwd = repoRoot) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function runCommandOrThrow(cmd, args, extraEnv = {}, cwd = repoRoot) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  if (res.error) {
    const err = new Error(`${cmd} ${args.join(" ")} failed to start: ${res.error.message}`);
    err.exitCode = 1;
    throw err;
  }
  if (res.status !== 0) {
    const err = new Error(`${cmd} ${args.join(" ")} exited with code ${res.status ?? 1}`);
    err.exitCode = res.status ?? 1;
    throw err;
  }
}

function runCapture(cmd, args, env = process.env, cwd = repoRoot) {
  return spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env,
  });
}

function runNpm(args, extraEnv = {}, cwd = repoRoot) {
  runCommand("npm", args, extraEnv, cwd);
}

function runBun(args, extraEnv = {}, cwd = repoRoot) {
  runCommand("bun", args, extraEnv, cwd);
}

function isVersionAtLeast(current, minimum) {
  return compareSemver(current, minimum) >= 0;
}

function resolveVersionFromGitRef(fallbackVersion) {
  const ref = (process.env.GITHUB_REF || "").trim();
  const refName = (process.env.GITHUB_REF_NAME || "").trim();
  if (!ref.startsWith("refs/tags/") || !refName) {
    return { version: fallbackVersion, isTagRef: false };
  }
  const semverMatch = refName.match(/v?(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)$/);
  if (semverMatch?.[1]) {
    return { version: semverMatch[1], isTagRef: true };
  }
  return { version: fallbackVersion, isTagRef: true };
}

function getUnifiedVersion() {
  return getUnifiedVersionFromRoot(repoRoot);
}

function syncUnifiedVersions(targetVersion) {
  const versionCode = computeAndroidVersionCode(targetVersion);

  for (const relPath of ["package.json", ...UNIFIED_PACKAGE_PATHS]) {
    const absPath = resolve(repoRoot, relPath);
    if (!existsSync(absPath)) continue;
    const pkg = JSON.parse(readFileSync(absPath, "utf8"));
    if (pkg.version !== targetVersion) {
      pkg.version = targetVersion;
      writeFileSync(absPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
      console.log(`[release] Synced ${relPath} -> ${targetVersion}`);
    }
  }

  if (existsSync(androidGradlePropsPath)) {
    let props = readFileSync(androidGradlePropsPath, "utf8");
    if (/^versionName=.*$/m.test(props)) {
      props = props.replace(/^versionName=.*$/m, `versionName=${targetVersion}`);
    } else {
      props = `${props.trimEnd()}\nversionName=${targetVersion}\n`;
    }
    if (/^versionCode=.*$/m.test(props)) {
      props = props.replace(/^versionCode=.*$/m, `versionCode=${versionCode}`);
    } else {
      props = `${props.trimEnd()}\nversionCode=${versionCode}\n`;
    }
    writeFileSync(androidGradlePropsPath, props, "utf8");
    console.log(
      `[release] Synced apps/android/gradle.properties -> versionName=${targetVersion}, versionCode=${versionCode}`,
    );
  }

  return { version: targetVersion, versionCode };
}

function ensureUnifiedGitTag(version) {
  const tagName = `v${version}`;
  const existsRes = runCapture("git", ["rev-parse", "--verify", `refs/tags/${tagName}`]);
  if (existsRes.status === 0) {
    return { tagName, created: false };
  }
  const tagRes = runCapture("git", ["tag", tagName]);
  if (tagRes.status === 0) {
    console.log(`New tag: ${tagName}`);
    return { tagName, created: true };
  }
  return { tagName, created: false };
}

function listLocalGitTags(cwd = repoRoot) {
  const res = runCapture("git", ["tag", "--list"], process.env, cwd);
  if (res.status !== 0 || !res.stdout) return new Set();
  return new Set(
    res.stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  );
}

export function runChangesetWithTagOutput(
  changesetArgs = ["git-tag"],
  { cwd = repoRoot, runCmd = runBun } = {},
) {
  const normalizedArgs = changesetArgs.map((arg) => (arg === "tag" ? "git-tag" : arg));
  const beforeTags = listLocalGitTags(cwd);

  runCmd(["x", "changeset", ...normalizedArgs], {}, cwd);

  const afterTags = listLocalGitTags(cwd);
  const createdTags = [];
  for (const tag of afterTags) {
    if (!beforeTags.has(tag)) {
      // Standard format expected by changesets tooling
      console.log(`New tag: ${tag}`);
      createdTags.push(tag);
    }
  }

  return createdTags;
}

function collectVersionTags(version, extraTags = []) {
  const tags = new Set([`v${version}`, ...extraTags]);
  for (const relPath of UNIFIED_PACKAGE_PATHS) {
    const absPath = resolve(repoRoot, relPath);
    if (!existsSync(absPath)) continue;
    try {
      const pkg = JSON.parse(readFileSync(absPath, "utf8"));
      if (pkg?.name && pkg?.version) {
        const candidate = `${pkg.name}@${pkg.version}`;
        const exists = runCapture("git", ["rev-parse", "--verify", `refs/tags/${candidate}`]);
        if (exists.status === 0) {
          tags.add(candidate);
        }
      }
    } catch {
      // Ignore malformed package.json
    }
  }
  return [...tags];
}

function isWorkflowPermissionRejection(text) {
  const value = String(text || "");
  return (
    /without ['"]?workflows['"]? permission/i.test(value) ||
    /refusing to allow .* create or update workflow/i.test(value)
  );
}

function pushTagsWithToken(tagsToPush, { token, serverUrl, repo }) {
  const askpassDir = mkdtempSync(join(tmpdir(), "scace-git-askpass-"));
  const askpassPath = join(askpassDir, "askpass.sh");
  writeFileSync(
    askpassPath,
    '#!/bin/sh\ncase "$1" in\n  *Username*|*username*) printf "%s\\n" "$SCACE_GIT_USERNAME" ;;\n  *) printf "%s\\n" "$SCACE_GIT_PASSWORD" ;;\nesac\n',
    { mode: 0o700, encoding: "utf8" },
  );

  try {
    const cleanServer = serverUrl.replace(/\/+$/, "");
    const remoteUrl = `${cleanServer}/${repo}.git`;
    const refspecs = tagsToPush.map((tag) => `refs/tags/${tag}`);
    return spawnSync(
      "git",
      ["-c", `http.${cleanServer}/.extraheader=`, "push", remoteUrl, ...refspecs],
      {
        cwd: repoRoot,
        encoding: "utf8",
        env: {
          ...process.env,
          GIT_ASKPASS: askpassPath,
          GIT_TERMINAL_PROMPT: "0",
          SCACE_GIT_USERNAME: "x-access-token",
          SCACE_GIT_PASSWORD: token,
        },
      },
    );
  } finally {
    rmSync(askpassDir, { recursive: true, force: true });
  }
}

export function createTagRefViaGithubApiSync({
  tag,
  commitSha,
  token,
  repo,
  apiUrl = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, ""),
}) {
  if (!token || !repo || !commitSha) {
    return {
      ok: false,
      workflowBlocked: false,
      message: "Missing GitHub token, repository, or commit SHA for git/refs API fallback.",
    };
  }

  const script = `
    const apiUrl = process.env.SCACE_GH_API_URL;
    const repo = process.env.SCACE_GH_REPO;
    const token = process.env.SCACE_GH_TOKEN;
    const tag = process.env.SCACE_TAG_NAME;
    const sha = process.env.SCACE_TAG_SHA;
    const res = await fetch(\`\${apiUrl}/repos/\${repo}/git/refs\`, {
      method: "POST",
      headers: {
        Authorization: \`Bearer \${token}\`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "scace-release-script",
      },
      body: JSON.stringify({ ref: \`refs/tags/\${tag}\`, sha }),
    });
    const text = await res.text();
    process.stdout.write(JSON.stringify({ status: res.status, ok: res.ok, body: text }));
  `;

  const res = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      SCACE_GH_API_URL: apiUrl.replace(/\/+$/, ""),
      SCACE_GH_REPO: repo,
      SCACE_GH_TOKEN: token,
      SCACE_TAG_NAME: tag,
      SCACE_TAG_SHA: commitSha,
    },
  });

  if (res.status !== 0 || !res.stdout) {
    return {
      ok: false,
      workflowBlocked: false,
      message: (res.stderr || `Failed to invoke GitHub API for ${tag}`).trim(),
    };
  }

  try {
    const parsed = JSON.parse(res.stdout);
    const body = String(parsed.body || "");
    if (parsed.ok || (parsed.status === 422 && /Reference already exists/i.test(body))) {
      return { ok: true, workflowBlocked: false };
    }
    return {
      ok: false,
      workflowBlocked: isWorkflowPermissionRejection(body),
      message: `GitHub API HTTP ${parsed.status}: ${body.slice(0, 300)}`,
    };
  } catch {
    return {
      ok: false,
      workflowBlocked: false,
      message: `Invalid GitHub API response: ${res.stdout.slice(0, 300)}`,
    };
  }
}

export function pushTagsIdempotently(
  tags,
  {
    unifiedVersion = "",
    allowWorkflowTagFallback = false,
    releaseToken = process.env.RELEASE_PR_TOKEN?.trim() || "",
    githubToken = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim() || "",
    githubRepository = process.env.GITHUB_REPOSITORY?.trim() || "",
    githubServerUrl = (process.env.GITHUB_SERVER_URL || "https://github.com").replace(/\/+$/, ""),
    githubApiUrl = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, ""),
    runGit = (args) => runCapture("git", args),
    pushWithToken = (tagsToPush, token) =>
      pushTagsWithToken(tagsToPush, {
        token,
        serverUrl: githubServerUrl,
        repo: githubRepository,
      }),
    createTagViaApi = createTagRefViaGithubApiSync,
    fail = (code) => process.exit(code),
  } = {},
) {
  if (!tags || tags.length === 0) {
    return {
      status: "up-to-date",
      pushedTags: [],
      apiCreatedTags: [],
      workflowBlockedTags: [],
    };
  }

  const remoteTagsRes = runGit(["ls-remote", "--tags", "origin"]);
  const existingRemoteTags = new Set();
  if (remoteTagsRes.status === 0 && remoteTagsRes.stdout) {
    for (const line of remoteTagsRes.stdout.split(/\r?\n/)) {
      const match = line.trim().match(/refs\/tags\/([^\^]+)$/);
      if (match?.[1]) {
        existingRemoteTags.add(match[1]);
      }
    }
  }

  const tagsToPush = [];
  for (const tag of tags) {
    const localExists = runGit(["rev-parse", "--verify", `refs/tags/${tag}`]);
    if (localExists.status !== 0) continue;
    if (existingRemoteTags.has(tag)) {
      console.log(`[release] Tag ${tag} already exists on origin; skipping push.`);
      continue;
    }
    tagsToPush.push(tag);
  }

  if (tagsToPush.length === 0) {
    console.log("[release] All release tags are already present on origin.");
    return {
      status: "up-to-date",
      pushedTags: [],
      apiCreatedTags: [],
      workflowBlockedTags: [],
    };
  }

  console.log(`[release] Pushing ${tagsToPush.length} release tag(s) to origin...`);
  const pushRes =
    releaseToken && githubRepository
      ? pushWithToken(tagsToPush, releaseToken)
      : runGit(["push", "origin", ...tagsToPush.map((tag) => `refs/tags/${tag}`)]);

  if (pushRes.stdout) process.stdout.write(pushRes.stdout);
  if (pushRes.stderr) process.stderr.write(pushRes.stderr);

  if (pushRes.status === 0) {
    return {
      status: "pushed",
      pushedTags: tagsToPush,
      apiCreatedTags: [],
      workflowBlockedTags: [],
    };
  }

  const combinedOutput = `${pushRes.stdout || ""}\n${pushRes.stderr || ""}`;
  if (!isWorkflowPermissionRejection(combinedOutput)) {
    fail(pushRes.status ?? 1);
    return {
      status: "failed",
      pushedTags: [],
      apiCreatedTags: [],
      workflowBlockedTags: [],
    };
  }

  const apiToken = releaseToken || githubToken;
  const apiCreatedTags = [];
  const workflowBlockedTags = [];
  const hardErrors = [];

  if (apiToken && githubRepository) {
    console.warn(
      "[release] git push was rejected due to GitHub App 'workflows' permission restrictions; trying GitHub Git Refs API fallback...",
    );
    for (const tag of tagsToPush) {
      const shaRes = runGit(["rev-parse", `refs/tags/${tag}^{commit}`]);
      const commitSha = shaRes.status === 0 ? shaRes.stdout.trim() : "";
      if (!commitSha) {
        hardErrors.push(`Unable to resolve commit SHA for local tag ${tag}.`);
        continue;
      }
      const apiRes = createTagViaApi({
        tag,
        commitSha,
        token: apiToken,
        repo: githubRepository,
        apiUrl: githubApiUrl,
      });
      if (apiRes.ok) {
        console.log(`[release] Created remote tag ${tag} via GitHub API.`);
        apiCreatedTags.push(tag);
      } else if (apiRes.workflowBlocked) {
        workflowBlockedTags.push(tag);
      } else {
        hardErrors.push(`${tag}: ${apiRes.message || "unknown error"}`);
      }
    }
  } else {
    workflowBlockedTags.push(...tagsToPush);
  }

  if (hardErrors.length > 0) {
    console.error(`[release] Failed to create tag(s) via GitHub API: ${hardErrors.join("; ")}`);
    fail(1);
    return {
      status: "failed",
      pushedTags: [],
      apiCreatedTags,
      workflowBlockedTags,
    };
  }

  if (workflowBlockedTags.length === 0) {
    return {
      status: "api-created",
      pushedTags: [],
      apiCreatedTags,
      workflowBlockedTags: [],
    };
  }

  if (allowWorkflowTagFallback) {
    const unifiedNote = unifiedVersion
      ? ` Unified tag v${unifiedVersion} will be created by the GitHub Release step.`
      : "";
    console.warn(
      `::warning::[release] GitHub rejected pushing git tag(s) (${workflowBlockedTags.join(", ")}) because commits modified .github/workflows/* and the active token lacks 'workflows' permission.${unifiedNote} Configure RELEASE_PR_TOKEN (PAT with 'workflow' scope) to push all package tags automatically.`,
    );
    return {
      status: "partial-workflows-permission",
      pushedTags: [],
      apiCreatedTags,
      workflowBlockedTags,
    };
  }

  fail(pushRes.status ?? 1);
  return {
    status: "failed",
    pushedTags: [],
    apiCreatedTags,
    workflowBlockedTags,
  };
}

function hasGithubOidcEnvironment() {
  return Boolean(
    process.env.ACTIONS_ID_TOKEN_REQUEST_URL?.trim() &&
      process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN?.trim(),
  );
}

function resolveNpmToken() {
  const token =
    process.env.SCACE_NPM_TOKEN?.trim() ||
    process.env.NPM_TOKEN?.trim() ||
    process.env.NODE_AUTH_TOKEN?.trim() ||
    "";
  return token.length > 0 ? token : null;
}

function resolveSdkPublishAuthMode(flags) {
  const requested = flags.has("--oidc")
    ? "oidc"
    : flags.has("--token")
      ? "token"
      : (process.env.SDK_PUBLISH_AUTH_MODE || "auto").trim().toLowerCase();

  const oidcAvailable = hasGithubOidcEnvironment();
  const oidcPreference =
    (process.env.SDK_PUBLISH_OIDC ?? "true").trim().toLowerCase() !== "false";
  const token = resolveNpmToken();

  if (requested === "oidc") {
    return { mode: "oidc", oidcAvailable, token };
  }
  if (requested === "token") {
    return { mode: token ? "token" : "none", oidcAvailable, token };
  }

  if (oidcAvailable && (oidcPreference || !token)) {
    return { mode: "oidc", oidcAvailable, token };
  }
  if (token) {
    return { mode: "token", oidcAvailable, token };
  }
  return { mode: "none", oidcAvailable, token: null };
}

function assertNpmSupportsOidc() {
  const res = runCapture("npm", ["--version"]);
  if (res.status !== 0) {
    throw new Error("Unable to determine npm CLI version.");
  }
  const npmVersion = res.stdout.trim();
  if (!isVersionAtLeast(npmVersion, "11.5.1")) {
    throw new Error(
      `GitHub OIDC Trusted Publishing requires npm >= 11.5.1 (detected ${npmVersion}). Upgrade via "npm install -g npm@^11.5.1".`,
    );
  }
  return npmVersion;
}

function isSdkVersionAlreadyPublished(pkgName, pkgVersion, npmConfigPath) {
  const env = {
    ...process.env,
    NPM_CONFIG_USERCONFIG: npmConfigPath,
  };
  delete env.NODE_AUTH_TOKEN;
  delete env.NPM_TOKEN;

  const res = runCapture(
    "npm",
    ["view", `${pkgName}@${pkgVersion}`, "version", "--registry", NPM_REGISTRY_URL],
    env,
    sdkDir,
  );
  if (res.status === 0 && res.stdout.trim() === pkgVersion) {
    return true;
  }
  return false;
}

function isPackageRegisteredOnNpm(pkgName, npmConfigPath) {
  const env = {
    ...process.env,
    NPM_CONFIG_USERCONFIG: npmConfigPath,
  };
  delete env.NODE_AUTH_TOKEN;
  delete env.NPM_TOKEN;

  const res = runCapture(
    "npm",
    ["view", pkgName, "name", "--registry", NPM_REGISTRY_URL],
    env,
    sdkDir,
  );
  return res.status === 0 && res.stdout.trim() === pkgName;
}

function sanitizeOutputValue(value) {
  return String(value ?? "")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 500);
}

export function publishSdkPackage({
  flags = new Set(),
  allowFailure = false,
  runCmd = runCommandOrThrow,
  spawnNpm = (npmArgs, publishEnv, cwd = sdkDir) =>
    spawnSync("npm", npmArgs, {
      cwd,
      encoding: "utf8",
      env: publishEnv,
    }),
  checkAlreadyPublished = isSdkVersionAlreadyPublished,
  checkPackageExists = isPackageRegisteredOnNpm,
  checkNpmOidcVersion = assertNpmSupportsOidc,
  resolveAuthMode = resolveSdkPublishAuthMode,
} = {}) {
  const dryRun = flags.has("--dry-run");
  const { mode, oidcAvailable, token } = resolveAuthMode(flags);

  let pkgName = "@scace/sdk";
  let pkgVersion = "";

  try {
    if (!dryRun && mode === "oidc" && !oidcAvailable) {
      throw new Error(
        "GitHub OIDC auth mode was selected, but ACTIONS_ID_TOKEN_REQUEST_URL / ACTIONS_ID_TOKEN_REQUEST_TOKEN are not present. Ensure the GitHub Actions job sets `permissions: id-token: write`.",
      );
    }

    if (!dryRun && mode === "none") {
      console.log(
        "[release] Neither GitHub OIDC credentials nor NPM_TOKEN were detected; skipping @scace/sdk npm publish.",
      );
      return { published: false, skipped: true, failed: false, reason: "no-auth" };
    }

    const originalPkgRaw = readFileSync(sdkPkgPath, "utf8");
    const pkg = JSON.parse(originalPkgRaw);
    pkgName = pkg.name;
    pkgVersion = pkg.version;

    const tmpDir = mkdtempSync(join(tmpdir(), "scace-sdk-publish-"));
    const emptyNpmrcPath = join(tmpDir, ".npmrc");
    writeFileSync(emptyNpmrcPath, "", "utf8");

    try {
      if (!dryRun && checkAlreadyPublished(pkgName, pkgVersion, emptyNpmrcPath)) {
        console.log(
          `[release] ${pkgName}@${pkgVersion} is already published on ${NPM_REGISTRY_URL}; skipping duplicate publish.`,
        );
        return {
          published: false,
          skipped: true,
          failed: false,
          version: pkgVersion,
          mode,
          reason: "already-published",
        };
      }

      if (!dryRun && mode === "oidc") {
        const npmVer = checkNpmOidcVersion();
        console.log(
          `[release] Publishing ${pkgName}@${pkgVersion} via GitHub OIDC Trusted Publishing (npm v${npmVer}, provenance enabled)...`,
        );
      } else if (!dryRun && mode === "token") {
        console.log(
          `[release] Publishing ${pkgName}@${pkgVersion} via NPM_TOKEN${oidcAvailable ? " with provenance" : ""}...`,
        );
      } else {
        console.log(
          `[release] Running dry-run pack/publish verification for ${pkgName}@${pkgVersion} (authMode=${mode})...`,
        );
      }

      runCmd("bun", ["--filter", "@scace/sdk", "build"], {}, repoRoot);
      runCmd("node", ["scripts/verify-sdk.mjs"], {}, sdkDir);

      const ghRepo = process.env.GITHUB_REPOSITORY?.trim();
      if (ghRepo) {
        const ghServer = (process.env.GITHUB_SERVER_URL || "https://github.com").replace(/\/+$/, "");
        const updatedPkg = {
          ...pkg,
          repository: {
            type: "git",
            url: `git+${ghServer}/${ghRepo}.git`,
            directory: "packages/sdk",
          },
        };
        writeFileSync(sdkPkgPath, `${JSON.stringify(updatedPkg, null, 2)}\n`, "utf8");
      }

      const packDir = join(tmpDir, "tarballs");
      mkdirSync(packDir, { recursive: true });
      runCmd("npm", ["pack", "--pack-destination", packDir], {}, sdkDir);

      const tarballs = readdirSync(packDir).filter((f) => f.endsWith(".tgz"));
      if (tarballs.length !== 1) {
        throw new Error(`Expected 1 SDK tarball in ${packDir}, found ${tarballs.length}.`);
      }
      const tarballPath = join(packDir, tarballs[0]);

      const buildPublishAttempt = (attemptMode) => {
        const publishEnv = { ...process.env };
        delete publishEnv.NODE_AUTH_TOKEN;
        delete publishEnv.NPM_TOKEN;
        delete publishEnv.SCACE_NPM_TOKEN;
        delete publishEnv.npm_config__authToken;
        delete publishEnv.NPM_CONFIG__AUTHTOKEN;

        const npmArgs = [
          "publish",
          tarballPath,
          "--access",
          "public",
          "--registry",
          NPM_REGISTRY_URL,
        ];

        if (dryRun) {
          npmArgs.push("--dry-run");
        }

        if (attemptMode === "oidc") {
          publishEnv.NPM_CONFIG_USERCONFIG = emptyNpmrcPath;
          publishEnv.NPM_CONFIG_PROVENANCE = "true";
          npmArgs.push("--provenance");
        } else if (attemptMode === "token" && token) {
          const tokenNpmrcPath = join(tmpDir, ".npmrc-token");
          writeFileSync(
            tokenNpmrcPath,
            `//registry.npmjs.org/:_authToken=${token}\n`,
            "utf8",
          );
          publishEnv.NPM_CONFIG_USERCONFIG = tokenNpmrcPath;
          if (oidcAvailable) {
            publishEnv.NPM_CONFIG_PROVENANCE = "true";
            npmArgs.push("--provenance");
          }
        } else {
          publishEnv.NPM_CONFIG_USERCONFIG = emptyNpmrcPath;
        }

        const attemptRes = spawnNpm(npmArgs, publishEnv, tmpDir);
        if (attemptRes?.stdout) process.stdout.write(attemptRes.stdout);
        if (attemptRes?.stderr) process.stderr.write(attemptRes.stderr);
        return attemptRes;
      };

      const requestedMode = flags.has("--oidc")
        ? "oidc"
        : flags.has("--token")
          ? "token"
          : (process.env.SDK_PUBLISH_AUTH_MODE || "auto").trim().toLowerCase();

      let res = buildPublishAttempt(mode);
      if (res.status !== 0 && !dryRun && requestedMode === "auto" && mode === "oidc" && token) {
        console.warn(
          "[release] OIDC Trusted Publishing failed; retrying @scace/sdk publish with NPM_TOKEN...",
        );
        res = buildPublishAttempt("token");
      }

      if (res.status !== 0) {
        const output = `${res.stdout || ""}\n${res.stderr || ""}`;
        let diagnostic = `npm publish failed with exit code ${res.status ?? 1}.`;
        if (!dryRun && mode === "oidc" && !token && /ENEEDAUTH|need auth/i.test(output)) {
          const existsOnNpm = checkPackageExists(pkgName, emptyNpmrcPath);
          diagnostic = existsOnNpm
            ? `GitHub OIDC Trusted Publishing was rejected by npm (need auth); verify Trusted Publisher on npmjs.com matches "${ghRepo || "<owner>/<repo>"}" and workflow "release.yml", or configure NPM_TOKEN.`
            : `${pkgName} is not yet published on ${NPM_REGISTRY_URL}, so OIDC Trusted Publishing cannot be linked yet; add NPM_TOKEN for the initial publish.`;
        }
        const err = new Error(diagnostic);
        err.exitCode = res.status ?? 1;
        throw err;
      }

      return { published: !dryRun, skipped: false, failed: false, version: pkgVersion, mode };
    } finally {
      writeFileSync(sdkPkgPath, originalPkgRaw, "utf8");
      rmSync(tmpDir, { recursive: true, force: true });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (allowFailure) {
      console.warn(
        `::warning::[release] ${pkgName}${pkgVersion ? `@${pkgVersion}` : ""} npm publish failed (${message}); continuing with git tags and remaining release artifacts.`,
      );
      return {
        published: false,
        skipped: false,
        failed: true,
        version: pkgVersion || undefined,
        mode,
        reason: "publish-failed",
        error: message,
      };
    }
    throw err;
  }
}

export function executePublishCi({
  flags = new Set(),
  beforeSha = process.env.GITHUB_EVENT_BEFORE || "",
  headRef = "HEAD",
  hasChangesets = findChangesetFiles().length > 0,
  currentVersion = getUnifiedVersion(),
  sdkPublishEnabled = (process.env.SDK_PUBLISH_ENABLED ?? "true").trim().toLowerCase() !== "false",
  detectConsumed = detectConsumedChangesets,
  publishSdk = publishSdkPackage,
  createChangesetTags = () => runChangesetWithTagOutput(["git-tag"]),
  ensureUnifiedTag = ensureUnifiedGitTag,
  pushTags = pushTagsIdempotently,
  collectTags = collectVersionTags,
  writeOutputs = writeGithubOutputs,
} = {}) {
  const forcePublish = flags.has("--force");
  const dryRun = flags.has("--dry-run");
  const consumedInfo = detectConsumed({
    repoRoot,
    beforeSha,
    headRef,
    hasPendingChangesets: hasChangesets,
    targetVersion: currentVersion,
  });

  if (!hasChangesets && !consumedInfo.consumed && !forcePublish) {
    console.log(
      "[release] Neither pending nor consumed changeset files were detected. Skipping publish/tag.",
    );
    return { skipped: true, sdkResult: { published: false, skipped: true, failed: false, reason: "no-release" } };
  }

  let sdkResult;
  if (sdkPublishEnabled) {
    sdkResult = publishSdk({
      flags,
      allowFailure: !flags.has("--strict-sdk"),
    });
  } else {
    console.log("[release] SDK_PUBLISH_ENABLED=false; skipping npm publish.");
    sdkResult = { published: false, skipped: true, failed: false, reason: "disabled" };
  }

  const sdkPublishStatus = sdkResult.failed
    ? "failed"
    : sdkResult.published
      ? "published"
      : dryRun && !sdkResult.skipped
        ? "dry-run"
        : "skipped";

  writeOutputs({
    sdk_published: String(Boolean(sdkResult.published)),
    sdk_publish_status: sdkPublishStatus,
    sdk_publish_reason: sanitizeOutputValue(sdkResult.reason),
    sdk_publish_error: sanitizeOutputValue(sdkResult.error),
  });

  let tagResult;
  if (!flags.has("--no-tag")) {
    if (dryRun) {
      console.log(`[release] Dry-run enabled; skipping git tag creation for v${currentVersion}.`);
    } else {
      const createdTags = createChangesetTags();
      ensureUnifiedTag(currentVersion);
      if (flags.has("--push-tags")) {
        tagResult = pushTags(collectTags(currentVersion, createdTags), {
          unifiedVersion: currentVersion,
          allowWorkflowTagFallback: true,
        });
        if (tagResult?.status) {
          writeOutputs({
            tags_push_status: sanitizeOutputValue(tagResult.status),
            workflow_blocked_tags: sanitizeOutputValue(
              (tagResult.workflowBlockedTags || []).join(","),
            ),
          });
        }
      }
    }
  }

  return { skipped: false, sdkResult, sdkPublishStatus, tagResult };
}

function main() {
  const { command, flags, options } = parseCliArgs(process.argv.slice(2));
  const beforeSha = options.get("--before") || process.env.GITHUB_EVENT_BEFORE || "";
  const headRef = options.get("--head") || "HEAD";

  const pendingFiles = findChangesetFiles();
  const hasChangesets = pendingFiles.length > 0;

  switch (command) {
    case "check": {
      const githubCommitCheck = flags.has("--github-commit");
      const requireChangesets = flags.has("--require");
      const forceRelease = flags.has("--force");
      const baseVersion = getUnifiedVersion();
      const { version: currentVersion, isTagRef } = resolveVersionFromGitRef(baseVersion);
      const consumedInfo = githubCommitCheck
        ? detectConsumedChangesets({
            repoRoot,
            beforeSha,
            headRef,
            hasPendingChangesets: hasChangesets,
            targetVersion: currentVersion,
          })
        : { consumed: false, deletedChangesets: [], detectionReason: "none" };
      const shouldRelease = hasChangesets || consumedInfo.consumed || forceRelease;
      const majorMinor = computeMajorMinor(currentVersion);
      const androidVersionCode = computeAndroidVersionCode(currentVersion);
      const shouldTagDockerVersion = consumedInfo.consumed || isTagRef || forceRelease;

      if (hasChangesets) {
        console.log(
          `[release] Found ${pendingFiles.length} changeset file(s): ${pendingFiles.join(", ")}`,
        );
      } else if (consumedInfo.consumed) {
        console.log(
          `[release] Detected merged release PR (${consumedInfo.detectionReason}) for v${currentVersion}` +
            (consumedInfo.deletedChangesets.length > 0
              ? ` (consumed: ${consumedInfo.deletedChangesets.join(", ")})`
              : "") +
            ".",
        );
      } else if (isTagRef) {
        console.log(
          `[release] Tag ref ${process.env.GITHUB_REF_NAME} resolved release version v${currentVersion}.`,
        );
      } else if (forceRelease) {
        console.log(
          `[release] Force release requested for v${currentVersion}.`,
        );
      } else {
        console.log("[release] No pending or consumed changesets detected.");
      }

      writeGithubOutputs({
        has_changesets: String(hasChangesets),
        consumed_changesets: String(consumedInfo.consumed),
        should_release: String(shouldRelease),
        docker_tag_version: String(shouldTagDockerVersion),
        is_tag_ref: String(isTagRef),
        changeset_count: String(pendingFiles.length),
        changeset_files: pendingFiles.join(","),
        consumed_changeset_files: consumedInfo.deletedChangesets.join(","),
        detection_reason: consumedInfo.detectionReason || "none",
        current_version: currentVersion,
        major_minor: majorMinor,
        android_version_code: String(androidVersionCode),
      });

      if (requireChangesets && !hasChangesets) {
        console.error("[release] Aborting: at least one changeset file is required.");
        process.exit(1);
      }
      break;
    }

    case "version": {
      if (!hasChangesets) {
        console.log(
          "[release] No changeset files found in .changeset/. Skipping version bump.",
        );
        process.exit(0);
      }
      console.log(
        `[release] Versioning packages from ${pendingFiles.length} changeset file(s): ${pendingFiles.join(", ")}`,
      );
      runBun(["x", "changeset", "version"]);
      const nextVersion = getUnifiedVersion();
      syncUnifiedVersions(nextVersion);
      break;
    }

    case "notes": {
      const version = (options.get("--version") || getUnifiedVersion()).replace(/^v/, "");
      const outPath = options.get("--out") || options.get("--notes-file");
      const markdown = buildReleaseNotes({ repoRoot, version });
      if (outPath) {
        const absOut = resolve(repoRoot, outPath);
        writeFileSync(absOut, markdown, "utf8");
        console.log(`[release] Wrote release notes for v${version} to ${outPath}`);
      } else {
        process.stdout.write(markdown);
      }
      break;
    }

    case "run": {
      if (!hasChangesets) {
        console.log(
          "[release] No changeset files found in .changeset/. Skipping release.",
        );
        process.exit(0);
      }

      console.log(
        `[release] Starting release for ${pendingFiles.length} changeset file(s): ${pendingFiles.join(", ")}`,
      );

      if (!flags.has("--skip-verify")) {
        runBun(["run", "db:generate"]);
        runBun(["run", "lint"]);
        runBun(["run", "typecheck"]);
        runBun(["run", "test"]);
        runBun(["run", "build"]);
        runBun(["--filter", "@scace/sdk", "build"]);
        runBun(["--filter", "@scace/sdk", "test"]);
      }

      runBun(["x", "changeset", "version"]);
      const nextVersion = getUnifiedVersion();
      syncUnifiedVersions(nextVersion);

      if (flags.has("--publish")) {
        try {
          publishSdkPackage({ flags, allowFailure: flags.has("--allow-sdk-failure") });
        } catch (err) {
          console.error(`[release] ${err instanceof Error ? err.message : String(err)}`);
          process.exit(err?.exitCode ?? 1);
        }
      }
      if (!flags.has("--no-tag")) {
        const createdTags = runChangesetWithTagOutput(["git-tag"]);
        ensureUnifiedGitTag(nextVersion);
        if (flags.has("--push-tags")) {
          pushTagsIdempotently(collectVersionTags(nextVersion, createdTags));
        }
      }
      break;
    }

    case "publish-sdk": {
      try {
        publishSdkPackage({ flags });
      } catch (err) {
        console.error(`[release] ${err instanceof Error ? err.message : String(err)}`);
        process.exit(err?.exitCode ?? 1);
      }
      break;
    }

    case "publish-ci": {
      executePublishCi({
        flags,
        beforeSha,
        headRef,
        hasChangesets,
      });
      break;
    }

    default: {
      console.error(
        `Unknown release command "${command}". Expected one of: check, version, notes, run, publish-sdk, publish-ci`,
      );
      process.exit(1);
    }
  }
}

const isMainModule =
  Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  main();
}
