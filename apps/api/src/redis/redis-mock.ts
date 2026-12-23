// MOCKED — in-memory Redis replacement when Redis is not configured
interface StoreEntry {
  value: string;
  expiresAt: number | null;
}

export class MockRedis {
  public status = "ready";
  private readonly store = new Map<string, StoreEntry>();
  private readonly keyPrefix: string;

  constructor(options?: { keyPrefix?: string }) {
    this.keyPrefix = options?.keyPrefix ?? "";
  }

  private prefix(key: string): string {
    return `${this.keyPrefix}${key}`;
  }

  private isExpired(entry: StoreEntry): boolean {
    return entry.expiresAt !== null && Date.now() > entry.expiresAt;
  }

  private getRaw(fullKey: string): string | null {
    const entry = this.store.get(fullKey);
    if (!entry) {
      return null;
    }
    if (this.isExpired(entry)) {
      this.store.delete(fullKey);
      return null;
    }
    return entry.value;
  }

  on(_event: string, _listener: (...args: unknown[]) => void): this {
    return this;
  }

  async connect(): Promise<void> {
    this.status = "ready";
  }

  async quit(): Promise<"OK"> {
    this.status = "end";
    return "OK";
  }

  disconnect(): void {
    this.status = "end";
  }

  async ping(): Promise<"PONG"> {
    return "PONG";
  }

  async get(key: string): Promise<string | null> {
    return this.getRaw(this.prefix(key));
  }

  async getdel(key: string): Promise<string | null> {
    const fullKey = this.prefix(key);
    const val = this.getRaw(fullKey);
    if (val !== null) {
      this.store.delete(fullKey);
    }
    return val;
  }

  async set(
    key: string,
    value: string,
    mode?: string,
    duration?: number,
  ): Promise<"OK"> {
    let expiresAt: number | null = null;
    if (mode && typeof duration === "number") {
      const upperMode = mode.toUpperCase();
      if (upperMode === "EX") {
        expiresAt = Date.now() + duration * 1000;
      } else if (upperMode === "PX") {
        expiresAt = Date.now() + duration;
      }
    }
    this.store.set(this.prefix(key), { value, expiresAt });
    return "OK";
  }

  async setex(key: string, seconds: number, value: string): Promise<"OK"> {
    return this.set(key, value, "EX", seconds);
  }

  async call(
    command: string,
    ...args: (string | number)[]
  ): Promise<unknown> {
    const cmd = command.toUpperCase();
    switch (cmd) {
      case "GETDEL":
        return args[0] !== undefined ? this.getdel(String(args[0])) : null;
      case "GET":
        return args[0] !== undefined ? this.get(String(args[0])) : null;
      case "DEL":
        return this.del(...args.map(String));
      case "INCR":
        return args[0] !== undefined ? this.incr(String(args[0])) : 0;
      case "EXPIRE":
        return args[0] !== undefined
          ? this.expire(String(args[0]), Number(args[1]))
          : 0;
      case "SETEX":
        return args[0] !== undefined
          ? this.setex(String(args[0]), Number(args[1]), String(args[2] ?? ""))
          : "OK";
      case "SET":
        return args[0] !== undefined
          ? this.set(
              String(args[0]),
              String(args[1] ?? ""),
              args[2] !== undefined ? String(args[2]) : undefined,
              args[3] !== undefined ? Number(args[3]) : undefined,
            )
          : "OK";
      case "PING":
        return this.ping();
      default:
        throw new Error(`ERR unknown command '${command}'`);
    }
  }

  async eval(
    script: string,
    numKeys: number,
    ...args: (string | number)[]
  ): Promise<unknown> {
    const key = numKeys >= 1 && args[0] !== undefined ? String(args[0]) : null;
    if (
      key !== null &&
      script.includes('redis.call("GET"') &&
      script.includes('redis.call("DEL"')
    ) {
      return this.getdel(key);
    }
    if (
      key !== null &&
      script.includes('redis.call("INCR"') &&
      script.includes('redis.call("EXPIRE"')
    ) {
      const ttl = Number(args[numKeys]);
      const next = await this.incr(key);
      if (next === 1 && Number.isFinite(ttl) && ttl > 0) {
        await this.expire(key, ttl);
      }
      return next;
    }
    throw new Error("ERR unknown command 'eval'");
  }

  async del(...keys: string[]): Promise<number> {
    let count = 0;
    for (const key of keys) {
      if (this.store.delete(this.prefix(key))) {
        count += 1;
      }
    }
    return count;
  }

  async incr(key: string): Promise<number> {
    const fullKey = this.prefix(key);
    const current = this.getRaw(fullKey);
    const existingEntry = this.store.get(fullKey);
    const next = (current ? Number.parseInt(current, 10) || 0 : 0) + 1;
    this.store.set(fullKey, {
      value: String(next),
      expiresAt: existingEntry?.expiresAt ?? null,
    });
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const fullKey = this.prefix(key);
    const val = this.getRaw(fullKey);
    if (val === null) {
      return 0;
    }
    this.store.set(fullKey, {
      value: val,
      expiresAt: Date.now() + seconds * 1000,
    });
    return 1;
  }

  async scan(
    _cursor: string | number,
    ...args: (string | number)[]
  ): Promise<[string, string[]]> {
    let matchPattern = "*";
    for (let i = 0; i < args.length; i += 1) {
      if (String(args[i]).toUpperCase() === "MATCH" && args[i + 1] !== undefined) {
        matchPattern = String(args[i + 1]);
      }
    }
    const regexStr =
      "^" +
      matchPattern
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*")
        .replace(/\?/g, ".") +
      "$";
    const regex = new RegExp(regexStr);
    const matched: string[] = [];
    for (const fullKey of this.store.keys()) {
      if (this.getRaw(fullKey) !== null && regex.test(fullKey)) {
        matched.push(
          this.keyPrefix && fullKey.startsWith(this.keyPrefix)
            ? fullKey.slice(this.keyPrefix.length)
            : fullKey,
        );
      }
    }
    return ["0", matched];
  }
}

function isRedisConnectionError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const err = error as { code?: unknown; name?: unknown; message?: unknown };
  const code = typeof err.code === "string" ? err.code : "";
  const name = typeof err.name === "string" ? err.name : "";
  const message = typeof err.message === "string" ? err.message : "";
  return (
    ["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "ECONNRESET"].includes(code) ||
    name === "MaxRetriesPerRequestError" ||
    message.includes("ECONNREFUSED") ||
    message.includes("Connection is closed") ||
    message.includes("Reached the max retries")
  );
}

export interface RedisFallbackOptions {
  keyPrefix?: string;
  label?: string;
  /** When true, keep retrying the real Redis client and recover automatically when `ready` fires. */
  reconnect?: boolean;
  /** When true (e.g. production with REDIS_URL set), propagate connection errors instead of serving split-brain in-memory mock data. */
  failWhenUnavailable?: boolean;
}

export function createRedisClientWithFallback<TRedis extends object>(
  createReal: () => TRedis,
  options?: RedisFallbackOptions,
): TRedis {
  const mock = new MockRedis({ keyPrefix: options?.keyPrefix });
  const allowReconnect = Boolean(options?.reconnect);
  const failWhenUnavailable = Boolean(options?.failWhenUnavailable);
  const label = options?.label ?? "Redis";
  let real: TRedis | null = null;
  let fallenBack = false;
  let disconnectedLogged = false;

  const markDisconnected = (reason: string) => {
    if (allowReconnect) {
      if (!disconnectedLogged) {
        disconnectedLogged = true;
        console.warn(
          ` ${label} unavailable (${reason}) — ${
            failWhenUnavailable
              ? "waiting for Redis reconnection"
              : "temporarily using in-memory Redis mock until reconnection"
          }`,
        );
      }
      fallenBack = !failWhenUnavailable;
      return;
    }

    if (!fallenBack) {
      console.warn(` ${label} unavailable (${reason}) — using in-memory Redis mock`);
      fallenBack = true;
    }
  };

  try {
    real = createReal();
    const eventEmitter = real as {
      on?: (event: string, cb: (...args: unknown[]) => void) => void;
    };
    eventEmitter.on?.("error", (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      markDisconnected(msg);
    });
    if (allowReconnect) {
      eventEmitter.on?.("ready", () => {
        if (disconnectedLogged || fallenBack) {
          console.log(` ${label} connected — resumed using real Redis`);
        }
        disconnectedLogged = false;
        fallenBack = false;
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    markDisconnected(msg);
    if (!allowReconnect) {
      fallenBack = true;
    }
  }

  return new Proxy(mock as unknown as Record<string | symbol, unknown>, {
    get(_target, prop) {
      if (prop === "status") {
        if (!real || (fallenBack && !failWhenUnavailable)) {
          return mock.status;
        }
        return (real as { status?: string }).status ?? "ready";
      }

      if (prop === "on") {
        return (event: string, listener: (...args: unknown[]) => void) => {
          if (real && (!fallenBack || allowReconnect)) {
            (
              real as { on?: (e: string, l: (...a: unknown[]) => void) => unknown }
            ).on?.(event, listener);
          }
          return mock;
        };
      }

      if (prop === "disconnect") {
        return () => {
          mock.disconnect();
          if (real) {
            try {
              (real as { disconnect?: () => void }).disconnect?.();
            } catch {
              // ignore
            }
          }
        };
      }

      const mockVal = Reflect.get(mock, prop, mock);
      if (!real || (fallenBack && !allowReconnect)) {
        return typeof mockVal === "function" ? mockVal.bind(mock) : mockVal;
      }

      if (fallenBack && allowReconnect && !failWhenUnavailable) {
        const realStatus = (real as { status?: string }).status;
        if (realStatus !== "ready" && realStatus !== "connect" && realStatus !== "wait") {
          return typeof mockVal === "function" ? mockVal.bind(mock) : mockVal;
        }
        // Real client may be ready/connecting again; let the operation try real Redis.
        fallenBack = false;
      }

      const realVal = Reflect.get(real, prop, real);
      if (typeof realVal === "function") {
        return async (...args: unknown[]) => {
          if (!allowReconnect && fallenBack) {
            return typeof mockVal === "function" ? mockVal.apply(mock, args) : undefined;
          }
          try {
            const result = await (realVal as (...a: unknown[]) => Promise<unknown>).apply(
              real,
              args,
            );
            if (allowReconnect && disconnectedLogged) {
              disconnectedLogged = false;
              fallenBack = false;
            }
            return result;
          } catch (error) {
            if (isRedisConnectionError(error)) {
              const msg = error instanceof Error ? error.message : String(error);
              markDisconnected(msg);
              if (failWhenUnavailable) {
                throw error;
              }
              if (!allowReconnect) {
                try {
                  const quitter = real as { disconnect?: () => void };
                  quitter.disconnect?.();
                } catch {
                  // ignore
                }
              }
              return typeof mockVal === "function" ? mockVal.apply(mock, args) : undefined;
            }
            throw error;
          }
        };
      }
      return realVal;
    },
  }) as unknown as TRedis;
}

