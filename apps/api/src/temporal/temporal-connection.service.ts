import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Client, Connection, type TLSConfig } from "@temporalio/client";
import { NativeConnection } from "@temporalio/worker";
import { readFileSync } from "node:fs";
import { getEnv, type AppEnv } from "../config/env.js";

export type TemporalConnectionMode =
  | "DISABLED"
  | "SELF_HOSTED"
  | "TEMPORAL_CLOUD";

export interface ResolvedTemporalSettings {
  enabled: boolean;
  mode: TemporalConnectionMode;
  address: string | null;
  namespace: string;
  taskQueue: string;
  connectTimeoutMs: number;
  apiKey: string | null;
  tls: boolean | TLSConfig | undefined;
  tlsEnabled: boolean;
  hasClientCertPair: boolean;
  embeddedWorkerEnabled: boolean;
  maxConcurrentActivities: number;
  maxConcurrentWorkflowTasks: number;
}

export interface TemporalHealthStatus {
  enabled: boolean;
  connected: boolean;
  mode: TemporalConnectionMode;
  address: string | null;
  namespace: string;
  taskQueue: string;
  tlsEnabled: boolean;
  authMode: "NONE" | "API_KEY" | "MTLS" | "API_KEY_AND_MTLS";
  embeddedWorkerEnabled: boolean;
  lastError: string | null;
  lastConnectedAt: string | null;
}

function readPemOrFile(
  inlinePem: string | null,
  filePath: string | null,
  label: string,
): Buffer | undefined {
  if (inlinePem && inlinePem.trim().length > 0) {
    return Buffer.from(inlinePem.replace(/\\n/g, "\n"), "utf8");
  }
  if (filePath && filePath.trim().length > 0) {
    try {
      return readFileSync(filePath.trim());
    } catch (err) {
      throw new Error(
        `Failed to read Temporal ${label} from configured path: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
  return undefined;
}

export function resolveTemporalSettings(
  env: AppEnv = getEnv(),
): ResolvedTemporalSettings {
  const address = env.TEMPORAL_ADDRESS;
  const enabled = env.TEMPORAL_ENABLED && Boolean(address);

  const clientCrt = readPemOrFile(
    env.TEMPORAL_CLIENT_CERT_PEM,
    env.TEMPORAL_CLIENT_CERT_PATH,
    "client certificate",
  );
  const clientKey = readPemOrFile(
    env.TEMPORAL_CLIENT_KEY_PEM,
    env.TEMPORAL_CLIENT_KEY_PATH,
    "client private key",
  );
  const rootCa = readPemOrFile(
    env.TEMPORAL_ROOT_CA_PEM,
    env.TEMPORAL_ROOT_CA_PATH,
    "root CA certificate",
  );

  if ((clientCrt && !clientKey) || (!clientCrt && clientKey)) {
    throw new Error(
      "Temporal mTLS configuration requires both client certificate and client private key.",
    );
  }

  const hasClientCertPair = Boolean(clientCrt && clientKey);
  const tlsEnabled =
    env.TEMPORAL_TLS_ENABLED ||
    hasClientCertPair ||
    Boolean(rootCa) ||
    Boolean(env.TEMPORAL_API_KEY);

  let tls: boolean | TLSConfig | undefined;
  if (tlsEnabled) {
    if (hasClientCertPair || rootCa || env.TEMPORAL_SERVER_NAME_OVERRIDE) {
      tls = {
        ...(env.TEMPORAL_SERVER_NAME_OVERRIDE
          ? { serverNameOverride: env.TEMPORAL_SERVER_NAME_OVERRIDE }
          : {}),
        ...(rootCa ? { serverRootCACertificate: rootCa } : {}),
        ...(clientCrt && clientKey
          ? { clientCertPair: { crt: clientCrt, key: clientKey } }
          : {}),
      };
    } else {
      tls = true;
    }
  }

  const isCloud =
    Boolean(env.TEMPORAL_API_KEY) ||
    Boolean(address && address.includes("tmprl.cloud"));

  const mode: TemporalConnectionMode = !enabled
    ? "DISABLED"
    : isCloud
      ? "TEMPORAL_CLOUD"
      : "SELF_HOSTED";

  return {
    enabled,
    mode,
    address,
    namespace: env.TEMPORAL_NAMESPACE,
    taskQueue: env.TEMPORAL_TASK_QUEUE,
    connectTimeoutMs: env.TEMPORAL_CONNECT_TIMEOUT_MS,
    apiKey: env.TEMPORAL_API_KEY,
    tls,
    tlsEnabled,
    hasClientCertPair,
    embeddedWorkerEnabled: enabled && env.TEMPORAL_EMBEDDED_WORKER_ENABLED,
    maxConcurrentActivities: env.TEMPORAL_MAX_CONCURRENT_ACTIVITIES,
    maxConcurrentWorkflowTasks: env.TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS,
  };
}

@Injectable()
export class TemporalConnectionService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(TemporalConnectionService.name);
  private connection: Connection | null = null;
  private client: Client | null = null;
  private connectingPromise: Promise<Client | null> | null = null;
  private lastError: string | null = null;
  private lastConnectedAt: Date | null = null;
  private lastConnectAttemptAt = 0;
  private readonly connectFailureCooldownMs = 30000;
  private hasLoggedConnectionWarning = false;

  getSettings(): ResolvedTemporalSettings {
    return resolveTemporalSettings(getEnv());
  }

  async onModuleInit(): Promise<void> {
    const settings = this.getSettings();
    if (!settings.enabled) {
      this.logger.log(
        "Temporal global workflow engine disabled (TEMPORAL_ADDRESS not configured) — using offline fallback tracking.",
      );
      return;
    }

    await this.connectClient();
  }

  async onModuleDestroy(): Promise<void> {
    await this.closeClient();
  }

  isActive(): boolean {
    const settings = this.getSettings();
    return settings.enabled && this.client !== null;
  }

  getStatus(): TemporalHealthStatus {
    const settings = this.getSettings();
    const authMode =
      settings.apiKey && settings.hasClientCertPair
        ? "API_KEY_AND_MTLS"
        : settings.apiKey
          ? "API_KEY"
          : settings.hasClientCertPair
            ? "MTLS"
            : "NONE";

    return {
      enabled: settings.enabled,
      connected: this.client !== null,
      mode: settings.mode,
      address: settings.address,
      namespace: settings.namespace,
      taskQueue: settings.taskQueue,
      tlsEnabled: settings.tlsEnabled,
      authMode,
      embeddedWorkerEnabled: settings.embeddedWorkerEnabled,
      lastError: this.lastError,
      lastConnectedAt: this.lastConnectedAt?.toISOString() ?? null,
    };
  }

  async getClient(): Promise<Client | null> {
    const settings = this.getSettings();
    if (!settings.enabled) {
      return null;
    }
    if (this.client) {
      return this.client;
    }
    return this.connectClient();
  }

  async connectClient(options?: { force?: boolean }): Promise<Client | null> {
    const settings = this.getSettings();
    if (!settings.enabled || !settings.address) {
      return null;
    }
    if (this.client) {
      return this.client;
    }
    if (
      !options?.force &&
      Date.now() - this.lastConnectAttemptAt < this.connectFailureCooldownMs
    ) {
      return null;
    }
    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    this.connectingPromise = (async () => {
      this.lastConnectAttemptAt = Date.now();
      try {
        const connection = await Connection.connect({
          address: settings.address!,
          connectTimeout: settings.connectTimeoutMs,
          ...(settings.tls !== undefined ? { tls: settings.tls } : {}),
          ...(settings.apiKey ? { apiKey: settings.apiKey } : {}),
        });
        const client = new Client({
          connection,
          namespace: settings.namespace,
        });
        this.connection = connection;
        this.client = client;
        this.lastError = null;
        this.lastConnectedAt = new Date();
        this.hasLoggedConnectionWarning = false;
        this.logger.log(
          `Connected globally to Temporal (${settings.mode}) at ${settings.address} [namespace=${settings.namespace}, taskQueue=${settings.taskQueue}]`,
        );
        return client;
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        this.lastError = msg;
        this.connection = null;
        this.client = null;
        if (!this.hasLoggedConnectionWarning) {
          this.logger.warn(
            `Temporal global connection unavailable (${settings.address}): ${msg} — domain operations will continue with graceful fallback.`,
          );
          this.hasLoggedConnectionWarning = true;
        }
        return null;
      } finally {
        this.connectingPromise = null;
      }
    })();

    return this.connectingPromise;
  }

  async createNativeConnection(): Promise<NativeConnection | null> {
    const settings = this.getSettings();
    if (!settings.enabled || !settings.address) {
      return null;
    }

    return NativeConnection.connect({
      address: settings.address,
      ...(settings.tls !== undefined ? { tls: settings.tls } : {}),
      ...(settings.apiKey ? { apiKey: settings.apiKey } : {}),
    });
  }

  async ping(): Promise<boolean> {
    const settings = this.getSettings();
    if (!settings.enabled || !settings.address) {
      return false;
    }
    if (
      !this.client &&
      Date.now() - this.lastConnectAttemptAt < this.connectFailureCooldownMs
    ) {
      return false;
    }
    const client = this.client ?? (await this.getClient());
    if (!client) {
      return false;
    }
    try {
      await client.workflowService.getSystemInfo({});
      return true;
    } catch {
      return false;
    }
  }

  async closeClient(): Promise<void> {
    const conn = this.connection;
    this.connection = null;
    this.client = null;
    if (conn) {
      try {
        await conn.close();
      } catch {
        // ignore close errors during shutdown
      }
    }
  }
}
