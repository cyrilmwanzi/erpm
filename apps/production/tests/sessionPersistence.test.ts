import assert from "node:assert/strict";
import { describe, it } from "node:test";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function installFakeBrowserWindow(opts?: { tauri?: boolean }) {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const win: Record<string, unknown> = {
    localStorage,
    sessionStorage,
    location: { protocol: "https:", origin: "https://production.scace.io", hash: "" },
  };
  if (opts?.tauri) {
    win.__TAURI_INTERNALS__ = {};
  }
  (globalThis as Record<string, unknown>).window = win;
  return { localStorage, sessionStorage };
}

type ScaceApiModule = typeof import("../src/lib/scaceApi");

function loadFreshScaceApi(tag: string): Promise<ScaceApiModule> {
  const url = `../src/lib/scaceApi.ts?reload=${tag}`;
  return import(url) as Promise<ScaceApiModule>;
}

describe("production web session persistence", () => {
  it("persists token in localStorage when rememberMe=true and survives simulated reload", async () => {
    const { localStorage, sessionStorage } = installFakeBrowserWindow();
    const mod1 = await loadFreshScaceApi("remember1");
    mod1.setWebSessionToken("tok_remember_123", true);

    assert.equal(localStorage.getItem(mod1.WEB_SESSION_TOKEN_KEY), "tok_remember_123");
    assert.equal(sessionStorage.getItem(mod1.WEB_SESSION_TOKEN_KEY), null);
    assert.equal(mod1.hasWebSessionToken(), true);

    // Simulate full page reload by importing a fresh module instance with empty in-memory cache
    const mod2 = await loadFreshScaceApi("remember2");
    assert.equal(mod2.hasWebSessionToken(), true);
    assert.equal(mod2.getWebSessionToken(), "tok_remember_123");

    mod2.clearWebSessionToken();
    assert.equal(mod2.hasWebSessionToken(), false);
    assert.equal(localStorage.getItem(mod2.WEB_SESSION_TOKEN_KEY), null);
  });

  it("persists token in sessionStorage when rememberMe=false and clears opposite storage", async () => {
    const { localStorage, sessionStorage } = installFakeBrowserWindow();
    const mod1 = await loadFreshScaceApi("session1");
    mod1.setWebSessionToken("tok_old", true);
    assert.equal(localStorage.getItem(mod1.WEB_SESSION_TOKEN_KEY), "tok_old");

    mod1.setWebSessionToken("tok_session_456", false);
    assert.equal(localStorage.getItem(mod1.WEB_SESSION_TOKEN_KEY), null);
    assert.equal(sessionStorage.getItem(mod1.WEB_SESSION_TOKEN_KEY), "tok_session_456");

    // Simulate same-tab page reload
    const mod2 = await loadFreshScaceApi("session2");
    assert.equal(mod2.getWebSessionToken(), "tok_session_456");

    mod2.clearWebSessionToken();
    assert.equal(sessionStorage.getItem(mod2.WEB_SESSION_TOKEN_KEY), null);
  });

  it("does not read from or write to Web Storage on Tauri desktop builds", async () => {
    const { localStorage, sessionStorage } = installFakeBrowserWindow({ tauri: true });
    const mod = await loadFreshScaceApi("tauri1");
    mod.setWebSessionToken("tok_should_not_persist", true);

    assert.equal(localStorage.getItem(mod.WEB_SESSION_TOKEN_KEY), null);
    assert.equal(sessionStorage.getItem(mod.WEB_SESSION_TOKEN_KEY), null);
    assert.equal(mod.getWebSessionToken(), null);
    assert.equal(mod.hasWebSessionToken(), false);
  });
});
