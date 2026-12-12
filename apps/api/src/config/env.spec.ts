import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { getEnv, resetEnvCacheForTesting } from "./env.js";

describe("Runtime Environment Configuration (env.ts)", () => {
  const savedEnv = { ...process.env };
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) {
        delete process.env[key];
      }
    }
    for (const [key, val] of Object.entries(savedEnv)) {
      process.env[key] = val;
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
    resetEnvCacheForTesting();
  });

  it("treats blank .env.example-style empty strings as unset defaults without throwing", () => {
    process.env.NODE_ENV = "";
    process.env.PORT = "";
    process.env.HOST = "";
    process.env.DATABASE_URL = "";
    process.env.REDIS_URL = "";
    process.env.BETTER_AUTH_URL = "";
    process.env.RUSTFS_ENDPOINT = "";
    process.env.RUSTFS_PUBLIC_ENDPOINT = "";
    process.env.APP_URL = "";
    process.env.AUTH_PORTAL_URL = "";
    process.env.OAUTH_ISSUER_URL = "";
    process.env.OIDC_SSO_ISSUER_URL = "";
    process.env.POSTHOG_HOST = "";
    process.env.MPESA_PUBLIC_CALLBACK_BASE_URL = "";
    process.env.STORAGE_DEFAULT_QUOTA_BYTES = "";
    process.env.TEMPORAL_ENABLED = "";
    process.env.TEMPORAL_CONNECT_TIMEOUT_MS = "";
    process.env.TEMPORAL_NAMESPACE = "";

    resetEnvCacheForTesting();
    const env = getEnv();

    assert.equal(env.NODE_ENV, "development");
    assert.equal(env.PORT, 3000);
    assert.equal(env.HOST, "0.0.0.0");
    assert.ok(env.DATABASE_URL.startsWith("postgresql://"));
    assert.equal(env.BETTER_AUTH_URL, "http://localhost:3000");
    assert.equal(env.RUSTFS_ENDPOINT, "http://localhost:9000");
    assert.equal(env.TEMPORAL_NAMESPACE, "default");
  });

  it("loads custom ENV_FILE at runtime while giving explicit non-empty env vars precedence", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "scace-env-test-"));
    tempDirs.push(dir);
    const customEnvPath = path.join(dir, "runtime.env");
    writeFileSync(
      customEnvPath,
      [
        "HOST=127.0.0.1",
        "PORT=4411",
        "APP_URL=https://erp.acme.example",
        "TENANT_APP_DOMAIN=apps.acme.example",
        "CUSTOMER_AUTH_DOMAIN=id.acme.example",
        "TEMPORAL_NAMESPACE=acme-prod",
      ].join("\n"),
      "utf8",
    );

    process.env.ENV_FILE = customEnvPath;
    process.env.HOST = "";
    process.env.PORT = "4499"; // explicit non-empty should override ENV_FILE
    delete process.env.APP_URL;
    delete process.env.TENANT_APP_DOMAIN;
    delete process.env.CUSTOMER_AUTH_DOMAIN;
    delete process.env.TEMPORAL_NAMESPACE;

    resetEnvCacheForTesting();
    const env = getEnv();

    assert.equal(env.HOST, "127.0.0.1");
    assert.equal(env.PORT, 4499);
    assert.equal(env.APP_URL, "https://erp.acme.example");
    assert.equal(env.TENANT_APP_DOMAIN, "apps.acme.example");
    assert.equal(env.CUSTOMER_AUTH_DOMAIN, "id.acme.example");
    assert.equal(env.TEMPORAL_NAMESPACE, "acme-prod");
  });

  it("normalizes CORS_ALLOWED_ORIGINS and AUTH_ALLOWED_REDIRECT_ORIGINS domains and strips trailing slashes", () => {
    process.env.CORS_ALLOWED_ORIGINS =
      "https://erp.acme.example/, https://pos.acme.example/callback, portal.acme.example/, *, https://*.apps.acme.example/";
    process.env.AUTH_ALLOWED_REDIRECT_ORIGINS =
      "https://oauth-cb.acme.example/, admin.acme.example";

    resetEnvCacheForTesting();
    const env = getEnv();

    assert.deepEqual(env.CORS_ALLOWED_ORIGINS, [
      "https://erp.acme.example",
      "https://pos.acme.example",
      "portal.acme.example",
      "https://*.apps.acme.example",
    ]);
    assert.deepEqual(env.AUTH_ALLOWED_REDIRECT_ORIGINS, [
      "https://oauth-cb.acme.example",
      "admin.acme.example",
    ]);
    assert.deepEqual(env.BETTER_AUTH_CORS, env.CORS_ALLOWED_ORIGINS);
  });

  it("defaults BETTER_AUTH_CORS to CORS_ALLOWED_ORIGINS when unset and uses explicit BETTER_AUTH_CORS + BETTER_AUTH_TRUSTED_ORIGINS when provided", () => {
    process.env.CORS_ALLOWED_ORIGINS =
      "https://erp.acme.example/, https://auth.acme.example/";
    delete process.env.BETTER_AUTH_CORS;
    process.env.BETTER_AUTH_TRUSTED_ORIGINS =
      "https://*.widgets.acme.example/, https://pos.acme.example/";

    resetEnvCacheForTesting();
    const fallbackEnv = getEnv();
    assert.deepEqual(fallbackEnv.BETTER_AUTH_CORS, [
      "https://erp.acme.example",
      "https://auth.acme.example",
    ]);
    assert.deepEqual(fallbackEnv.BETTER_AUTH_TRUSTED_ORIGINS, [
      "https://*.widgets.acme.example",
      "https://pos.acme.example",
    ]);

    process.env.BETTER_AUTH_CORS =
      "https://identity.acme.example/, https://portal.acme.example/callback";
    resetEnvCacheForTesting();
    const overrideEnv = getEnv();
    assert.deepEqual(overrideEnv.BETTER_AUTH_CORS, [
      "https://identity.acme.example",
      "https://portal.acme.example",
    ]);
  });

  it("parses single-instance CUSTOMERMATES_* defaults and custom overrides", () => {
    process.env.CUSTOMERMATES_BASE_URL = "";
    process.env.CUSTOMERMATES_PROVISIONING_API_KEY = "";
    process.env.CUSTOMERMATES_AUTO_PROVISION = "";
    process.env.CUSTOMERMATES_SANDBOX_MODE = "";
    process.env.CUSTOMERMATES_WORKSPACE_SLUG_PREFIX = "";

    resetEnvCacheForTesting();
    const defaults = getEnv();

    assert.equal(defaults.CUSTOMERMATES_BASE_URL, null);
    assert.equal(defaults.CUSTOMERMATES_PROVISIONING_API_KEY, null);
    assert.equal(defaults.CUSTOMERMATES_AUTO_PROVISION, true);
    assert.equal(defaults.CUSTOMERMATES_SANDBOX_MODE, false);
    assert.equal(defaults.CUSTOMERMATES_WORKSPACE_SLUG_PREFIX, "scace-");

    process.env.CUSTOMERMATES_BASE_URL = "https://crm.scace.example/";
    process.env.CUSTOMERMATES_PROVISIONING_API_KEY = "cm_master_secret_1234";
    process.env.CUSTOMERMATES_WEBHOOK_SECRET = "cm_wh_secret_5678";
    process.env.CUSTOMERMATES_AUTO_PROVISION = "false";
    process.env.CUSTOMERMATES_SANDBOX_MODE = "true";
    process.env.CUSTOMERMATES_WORKSPACE_SLUG_PREFIX = "tenant-";

    resetEnvCacheForTesting();
    const configured = getEnv();

    assert.equal(configured.CUSTOMERMATES_BASE_URL, "https://crm.scace.example");
    assert.equal(configured.CUSTOMERMATES_PROVISIONING_API_KEY, "cm_master_secret_1234");
    assert.equal(configured.CUSTOMERMATES_WEBHOOK_SECRET, "cm_wh_secret_5678");
    assert.equal(configured.CUSTOMERMATES_AUTO_PROVISION, false);
    assert.equal(configured.CUSTOMERMATES_SANDBOX_MODE, true);
    assert.equal(configured.CUSTOMERMATES_WORKSPACE_SLUG_PREFIX, "tenant-");
  });

  it("supports POSTHOG_PROJECT_TOKEN as a fallback for POSTHOG_API_KEY with EU ingestion host", () => {
    delete process.env.POSTHOG_API_KEY;
    process.env.POSTHOG_PROJECT_TOKEN = "phc_test_project_token_eu";
    process.env.POSTHOG_HOST = "https://eu.i.posthog.com/";
    process.env.POSTHOG_ENABLED = "true";

    resetEnvCacheForTesting();
    const env = getEnv();

    assert.equal(env.POSTHOG_ENABLED, true);
    assert.equal(env.POSTHOG_API_KEY, "phc_test_project_token_eu");
    assert.equal(env.POSTHOG_HOST, "https://eu.i.posthog.com");
  });

  it("unquotes quoted URLs and semicolon/quoted origin lists cleanly", () => {
    process.env.APP_URL = '"https://app.scace.scryme.tech/"';
    process.env.BETTER_AUTH_URL = '"https://api.scace.scryme.tech/"';
    process.env.AUTH_PORTAL_URL = "'https://auth.scace.scryme.tech/'";
    process.env.CORS_ALLOWED_ORIGINS =
      '"https://auth.scace.scryme.tech"; "https://app.scace.scryme.tech", \'https://docs.scace.scryme.tech/\'';

    resetEnvCacheForTesting();
    const env = getEnv();

    assert.equal(env.APP_URL, "https://app.scace.scryme.tech");
    assert.equal(env.BETTER_AUTH_URL, "https://api.scace.scryme.tech");
    assert.equal(env.AUTH_PORTAL_URL, "https://auth.scace.scryme.tech");
    assert.deepEqual(env.CORS_ALLOWED_ORIGINS, [
      "https://auth.scace.scryme.tech",
      "https://app.scace.scryme.tech",
      "https://docs.scace.scryme.tech",
    ]);
    assert.deepEqual(env.BETTER_AUTH_CORS, env.CORS_ALLOWED_ORIGINS);
  });

  it("unquotes RESEND_API_KEY and RESEND_FROM_EMAIL and trims blank Resend values cleanly", () => {
    process.env.RESEND_API_KEY = '  "re_test_key_12345"  ';
    process.env.RESEND_FROM_EMAIL = '"Scace Auth <no-reply@mail.scace.example>"';

    resetEnvCacheForTesting();
    const env = getEnv();

    assert.equal(env.RESEND_API_KEY, "re_test_key_12345");
    assert.equal(
      env.RESEND_FROM_EMAIL,
      "Scace Auth <no-reply@mail.scace.example>",
    );

    process.env.RESEND_API_KEY = "   ";
    process.env.RESEND_FROM_EMAIL = "";
    resetEnvCacheForTesting();
    const fallbackEnv = getEnv();

    assert.equal(fallbackEnv.RESEND_API_KEY, null);
    assert.equal(fallbackEnv.RESEND_FROM_EMAIL, "Scace <onboarding@resend.dev>");
  });
});

