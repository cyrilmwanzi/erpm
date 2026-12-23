import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildReleaseNotes,
  detectConsumedChangesets,
  extractChangelogSection,
  getUnifiedVersion,
  parseCliArgs,
} from "./release-utils.mjs";
import {
  executePublishCi,
  publishSdkPackage,
  pushTagsIdempotently,
  runChangesetWithTagOutput,
} from "./release.mjs";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = resolve(__dirname, "..");

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test Bot",
      GIT_AUTHOR_EMAIL: "test@scace.io",
      GIT_COMMITTER_NAME: "Test Bot",
      GIT_COMMITTER_EMAIL: "test@scace.io",
    },
  }).trim();
}

function createTempRepo() {
  const dir = mkdtempSync(join(tmpdir(), "scace-release-test-"));
  git(dir, ["init", "-b", "main"]);
  mkdirSync(join(dir, ".changeset"), { recursive: true });
  mkdirSync(join(dir, "packages/sdk"), { recursive: true });
  mkdirSync(join(dir, "apps/api"), { recursive: true });
  mkdirSync(join(dir, "apps/pos"), { recursive: true });

  writeFileSync(join(dir, ".changeset/README.md"), "# Changesets\n", "utf8");
  writeFileSync(
    join(dir, ".changeset/fancy-owl.md"),
    '---\n"@scace/api": patch\n"@scace/sdk": patch\n---\n\nAdd release automation\n',
    "utf8",
  );
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name: "scace-monorepo", version: "1.1.0" }, null, 2) + "\n",
    "utf8",
  );
  writeFileSync(
    join(dir, "packages/sdk/package.json"),
    JSON.stringify({ name: "@scace/sdk", version: "1.1.0" }, null, 2) + "\n",
    "utf8",
  );
  writeFileSync(
    join(dir, "apps/api/package.json"),
    JSON.stringify({ name: "@scace/api", version: "1.1.0" }, null, 2) + "\n",
    "utf8",
  );
  writeFileSync(
    join(dir, "apps/pos/package.json"),
    JSON.stringify({ name: "pos", version: "1.1.0", private: true }, null, 2) + "\n",
    "utf8",
  );

  git(dir, ["add", "."]);
  git(dir, ["commit", "-m", "feat: initial release state"]);
  return dir;
}

test("parseCliArgs parses commands, flags, and option values cleanly", () => {
  const parsed = parseCliArgs([
    "check",
    "--github-commit",
    "--before",
    "abc1234",
    "--version=1.2.3",
    "--force",
  ]);

  assert.equal(parsed.command, "check");
  assert.equal(parsed.flags.has("--github-commit"), true);
  assert.equal(parsed.flags.has("--force"), true);
  assert.equal(parsed.options.get("--before"), "abc1234");
  assert.equal(parsed.options.get("--version"), "1.2.3");

  const emptyBefore = parseCliArgs(["publish-ci", "--before", "--push-tags"]);
  assert.equal(emptyBefore.command, "publish-ci");
  assert.equal(emptyBefore.flags.has("--push-tags"), true);
  assert.equal(emptyBefore.options.get("--before"), undefined);
});

test("getUnifiedVersion includes the POS package version", () => {
  const dir = createTempRepo();
  try {
    writeFileSync(
      join(dir, "apps/pos/package.json"),
      JSON.stringify({ name: "pos", version: "1.2.0", private: true }, null, 2) + "\n",
      "utf8",
    );
    assert.equal(getUnifiedVersion(dir), "1.2.0");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("detectConsumedChangesets detects GitHub merge commits (--no-ff)", () => {
  const dir = createTempRepo();
  try {
    const beforeSha = git(dir, ["rev-parse", "HEAD"]);
    git(dir, ["checkout", "-b", "changeset-release/main"]);

    rmSync(join(dir, ".changeset/fancy-owl.md"));
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ name: "scace-monorepo", version: "1.1.1" }, null, 2) + "\n",
      "utf8",
    );
    writeFileSync(
      join(dir, "packages/sdk/package.json"),
      JSON.stringify({ name: "@scace/sdk", version: "1.1.1" }, null, 2) + "\n",
      "utf8",
    );
    writeFileSync(
      join(dir, "apps/api/package.json"),
      JSON.stringify({ name: "@scace/api", version: "1.1.1" }, null, 2) + "\n",
      "utf8",
    );

    git(dir, ["add", "-A"]);
    git(dir, ["commit", "-m", "chore(release): version packages"]);

    git(dir, ["checkout", "main"]);
    git(dir, ["merge", "--no-ff", "changeset-release/main", "-m", "Merge pull request #42"]);

    // With explicit beforeSha
    const withBefore = detectConsumedChangesets({
      repoRoot: dir,
      beforeSha,
      headRef: "HEAD",
      hasPendingChangesets: false,
      targetVersion: "1.1.1",
    });
    assert.equal(withBefore.consumed, true);
    assert.deepEqual(withBefore.deletedChangesets, ["fancy-owl.md"]);

    // Without beforeSha (fallback to git diff-tree -m --first-parent HEAD)
    const withoutBefore = detectConsumedChangesets({
      repoRoot: dir,
      beforeSha: "",
      headRef: "HEAD",
      hasPendingChangesets: false,
      targetVersion: "1.1.1",
    });
    assert.equal(withoutBefore.consumed, true);
    assert.deepEqual(withoutBefore.deletedChangesets, ["fancy-owl.md"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("detectConsumedChangesets detects multi-commit rebase merges via beforeSha..HEAD", () => {
  const dir = createTempRepo();
  try {
    const beforeSha = git(dir, ["rev-parse", "HEAD"]);

    // Commit 1: consumes changeset and bumps versions
    rmSync(join(dir, ".changeset/fancy-owl.md"));
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ name: "scace-monorepo", version: "1.2.0" }, null, 2) + "\n",
      "utf8",
    );
    writeFileSync(
      join(dir, "packages/sdk/package.json"),
      JSON.stringify({ name: "@scace/sdk", version: "1.2.0" }, null, 2) + "\n",
      "utf8",
    );
    git(dir, ["add", "-A"]);
    git(dir, ["commit", "-m", "chore(release): version packages"]);

    // Commit 2: trailing docs tweak in the same PR before rebase-merge
    writeFileSync(join(dir, "apps/api/CHANGELOG.md"), "# @scace/api\n\n## 1.2.0\n", "utf8");
    git(dir, ["add", "-A"]);
    git(dir, ["commit", "-m", "docs: tidy changelog"]);

    const detected = detectConsumedChangesets({
      repoRoot: dir,
      beforeSha,
      headRef: "HEAD",
      hasPendingChangesets: false,
      targetVersion: "1.2.0",
    });
    assert.equal(detected.consumed, true);
    assert.deepEqual(detected.deletedChangesets, ["fancy-owl.md"]);
    assert.equal(detected.detectionReason, "deleted-changesets");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("detectConsumedChangesets does not trigger on ordinary commits or already-tagged versions", () => {
  const dir = createTempRepo();
  try {
    const beforeSha = git(dir, ["rev-parse", "HEAD"]);
    writeFileSync(join(dir, "README.md"), "# Updated readme\n", "utf8");
    git(dir, ["add", "README.md"]);
    git(dir, ["commit", "-m", "docs: update readme"]);

    const res = detectConsumedChangesets({
      repoRoot: dir,
      beforeSha,
      headRef: "HEAD",
      hasPendingChangesets: true,
      targetVersion: "1.1.0",
    });
    assert.equal(res.consumed, false);
    assert.equal(res.detectionReason, "none");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("extractChangelogSection and buildReleaseNotes produce unified deduplicated notes", () => {
  const sampleChangelog = `# @scace/api

## 1.1.1

### Patch Changes

- 441ddce: Update the release
- Updated dependencies [441ddce]
  - @scace/db@1.1.1

## 1.1.0

### Patch Changes

- @scace/db@1.1.0
`;

  const section = extractChangelogSection(sampleChangelog, "1.1.1");
  assert.match(section, /Update the release/);
  assert.doesNotMatch(section, /## 1\.1\.0/);

  const notes = buildReleaseNotes({
    repoRoot,
    version: "1.1.1",
    githubRepository: "acme/scace",
    repositoryOwner: "acme",
  });
  assert.match(notes, /^## Scace v1\.1\.1/m);
  assert.match(notes, /npm install @scace\/sdk@1\.1\.1/);
  assert.match(notes, /ghcr\.io\/acme\/scace-api:1\.1\.1/);
  assert.match(notes, /ghcr\.io\/acme\/scace-pos:1\.1\.1/);
  assert.match(notes, /ghcr\.io\/acme\/scace-production:1\.1\.1/);
  assert.match(notes, /scace-pos-web\.tar\.gz/);
  assert.match(notes, /scace-production-web\.tar\.gz/);
  assert.match(notes, /scace-v1\.1\.1\.apk/);
  assert.doesNotMatch(notes, /Updated dependencies/);
});

test("publishSdkPackage continues cleanly when allowFailure is true and throws when false", () => {
  const failed = publishSdkPackage({
    flags: new Set(["--oidc"]),
    allowFailure: true,
    resolveAuthMode: () => ({ mode: "oidc", oidcAvailable: false, token: null }),
  });

  assert.equal(failed.published, false);
  assert.equal(failed.failed, true);
  assert.equal(failed.reason, "publish-failed");
  assert.match(failed.error, /ACTIONS_ID_TOKEN_REQUEST_URL/);

  assert.throws(() => {
    publishSdkPackage({
      flags: new Set(["--oidc"]),
      allowFailure: false,
      resolveAuthMode: () => ({ mode: "oidc", oidcAvailable: false, token: null }),
    });
  }, /ACTIONS_ID_TOKEN_REQUEST_URL/);
});

test("executePublishCi creates and pushes release tags even when SDK publish fails", () => {
  const outputs = [];
  const pushedTags = [];
  let unifiedTagged = null;

  const res = executePublishCi({
    flags: new Set(["--push-tags"]),
    hasChangesets: false,
    currentVersion: "1.2.3",
    sdkPublishEnabled: true,
    detectConsumed: () => ({ consumed: true, deletedChangesets: ["a.md"] }),
    publishSdk: ({ allowFailure }) => {
      assert.equal(allowFailure, true);
      return {
        published: false,
        skipped: false,
        failed: true,
        reason: "publish-failed",
        error: "npm ERR! 403 Forbidden",
      };
    },
    createChangesetTags: () => ["@scace/api@1.2.3"],
    ensureUnifiedTag: (version) => {
      unifiedTagged = version;
      return { tagName: `v${version}`, created: true };
    },
    collectTags: (version, created) => [`v${version}`, ...created],
    pushTags: (tags) => {
      pushedTags.push(...tags);
    },
    writeOutputs: (obj) => {
      outputs.push(obj);
    },
  });

  assert.equal(res.skipped, false);
  assert.equal(res.sdkPublishStatus, "failed");
  assert.equal(unifiedTagged, "1.2.3");
  assert.deepEqual(pushedTags, ["v1.2.3", "@scace/api@1.2.3"]);
  assert.deepEqual(outputs, [
    {
      sdk_published: "false",
      sdk_publish_status: "failed",
      sdk_publish_reason: "publish-failed",
      sdk_publish_error: "npm ERR! 403 Forbidden",
    },
  ]);
});

test("runChangesetWithTagOutput tags workspace packages cleanly with @changesets/cli v3", () => {
  const dir = createTempRepo();
  try {
    git(dir, ["config", "user.name", "Test Bot"]);
    git(dir, ["config", "user.email", "test@scace.io"]);
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify(
        {
          name: "test-monorepo",
          private: true,
          workspaces: ["apps/*", "packages/*"],
        },
        null,
        2,
      ) + "\n",
      "utf8",
    );
    writeFileSync(
      join(dir, "bun.lock"),
      '{\n  "lockfileVersion": 1,\n  "workspaces": {}\n}\n',
      "utf8",
    );
    writeFileSync(
      join(dir, ".changeset/config.json"),
      JSON.stringify(
        {
          changelog: false,
          commit: false,
          access: "public",
          baseBranch: "main",
          privatePackages: { version: true, tag: true },
        },
        null,
        2,
      ) + "\n",
      "utf8",
    );
    git(dir, ["add", "package.json", "bun.lock", ".changeset/config.json"]);
    git(dir, ["commit", "-m", "chore: add workspace and changeset config"]);

    const changesetBin = resolve(repoRoot, "node_modules/.bin/changeset");
    const createdTags = runChangesetWithTagOutput(["tag"], {
      cwd: dir,
      runCmd: (args, _env, cwd) => {
        // Replace ["exec", "changeset", ...rest] with direct local binary invocation in temp repo
        execFileSync(changesetBin, args.slice(2), { cwd, stdio: "inherit" });
      },
    });

    assert.deepEqual(createdTags.sort(), [
      "@scace/api@1.1.0",
      "@scace/sdk@1.1.0",
      "pos@1.1.0",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pushTagsIdempotently falls back to GitHub API when git push hits workflows permission error", () => {
  const apiCalls = [];
  const res = pushTagsIdempotently(["v1.2.0", "@scace/sdk@1.2.0", "existing@1.2.0"], {
    unifiedVersion: "1.2.0",
    allowWorkflowTagFallback: true,
    releaseToken: "",
    githubToken: "ghs_test",
    githubRepository: "acme/scace",
    runGit: (args) => {
      if (args[0] === "ls-remote") {
        return { status: 0, stdout: "deadbeef\trefs/tags/existing@1.2.0\n", stderr: "" };
      }
      if (args[0] === "rev-parse" && args[1] === "--verify") {
        return { status: 0, stdout: "deadbeef\n", stderr: "" };
      }
      if (args[0] === "rev-parse") {
        return { status: 0, stdout: "cafebabe\n", stderr: "" };
      }
      if (args[0] === "push") {
        return {
          status: 1,
          stdout: "",
          stderr:
            "! [remote rejected] v1.2.0 -> v1.2.0 (refusing to allow a GitHub App to create or update workflow '.github/workflows/reusable-ci.yml' without 'workflows' permission)",
        };
      }
      return { status: 0, stdout: "", stderr: "" };
    },
    createTagViaApi: (call) => {
      apiCalls.push(call);
      return { ok: true, workflowBlocked: false };
    },
    fail: (code) => {
      throw new Error(`Unexpected fail(${code})`);
    },
  });

  assert.equal(res.status, "api-created");
  assert.deepEqual(res.apiCreatedTags, ["v1.2.0", "@scace/sdk@1.2.0"]);
  assert.deepEqual(
    apiCalls.map((c) => [c.tag, c.commitSha, c.repo]),
    [
      ["v1.2.0", "cafebabe", "acme/scace"],
      ["@scace/sdk@1.2.0", "cafebabe", "acme/scace"],
    ],
  );
});

test("pushTagsIdempotently degrades gracefully in CI when API also blocks workflows permission, and fails on unrelated errors", () => {
  const partial = pushTagsIdempotently(["v1.2.0", "@scace/sdk@1.2.0"], {
    unifiedVersion: "1.2.0",
    allowWorkflowTagFallback: true,
    releaseToken: "",
    githubToken: "ghs_test",
    githubRepository: "acme/scace",
    runGit: (args) => {
      if (args[0] === "ls-remote") return { status: 0, stdout: "", stderr: "" };
      if (args[0] === "rev-parse" && args[1] === "--verify") {
        return { status: 0, stdout: "deadbeef\n", stderr: "" };
      }
      if (args[0] === "rev-parse") return { status: 0, stdout: "cafebabe\n", stderr: "" };
      return {
        status: 1,
        stdout: "",
        stderr:
          "! [remote rejected] v1.2.0 -> v1.2.0 (refusing to allow a GitHub App to create or update workflow '.github/workflows/reusable-ci.yml' without 'workflows' permission)",
      };
    },
    createTagViaApi: () => ({
      ok: false,
      workflowBlocked: true,
      message: "GitHub API HTTP 422: refusing to allow a GitHub App without workflows permission",
    }),
    fail: (code) => {
      throw new Error(`Unexpected fail(${code})`);
    },
  });

  assert.equal(partial.status, "partial-workflows-permission");
  assert.deepEqual(partial.workflowBlockedTags, ["v1.2.0", "@scace/sdk@1.2.0"]);

  let exitCode = null;
  pushTagsIdempotently(["v1.2.0"], {
    unifiedVersion: "1.2.0",
    allowWorkflowTagFallback: true,
    releaseToken: "",
    githubToken: "ghs_test",
    githubRepository: "acme/scace",
    runGit: (args) => {
      if (args[0] === "ls-remote") return { status: 0, stdout: "", stderr: "" };
      if (args[0] === "rev-parse" && args[1] === "--verify") {
        return { status: 0, stdout: "deadbeef\n", stderr: "" };
      }
      return { status: 1, stdout: "", stderr: "fatal: could not read from remote repository" };
    },
    fail: (code) => {
      exitCode = code;
    },
  });
  assert.equal(exitCode, 1);
});

test("publishSdkPackage explains initial-publish OIDC requirement when package is absent from npm", () => {
  let usedCwd = null;
  const result = publishSdkPackage({
    flags: new Set(["--oidc"]),
    allowFailure: true,
    resolveAuthMode: () => ({ mode: "oidc", oidcAvailable: true, token: null }),
    checkAlreadyPublished: () => false,
    checkNpmOidcVersion: () => "11.21.3",
    checkPackageExists: () => false,
    runCmd: (cmd, args) => {
      if (cmd === "npm" && args[0] === "pack") {
        const destIdx = args.indexOf("--pack-destination");
        const destDir = args[destIdx + 1];
        writeFileSync(join(destDir, "scace-sdk-1.2.0.tgz"), "tarball", "utf8");
      }
    },
    spawnNpm: (_args, _env, cwd) => {
      usedCwd = cwd;
      return {
        status: 1,
        stdout: "",
        stderr: "npm error code ENEEDAUTH\nnpm error need auth This command requires you to be logged in to https://registry.npmjs.org/\n",
      };
    },
  });

  assert.equal(result.failed, true);
  assert.notEqual(usedCwd, resolve(repoRoot, "packages/sdk"));
  assert.match(result.error, /not yet published.*NPM_TOKEN/);
});

