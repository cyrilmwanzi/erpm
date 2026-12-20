import { createSign } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { Injectable, Logger } from "@nestjs/common";
import { getEnv } from "../config/env.js";

export interface FcmServiceAccount {
  project_id?: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface FcmDispatchMessage {
  tokens: string[];
  title: string;
  body: string;
  channelId: string;
  data: Record<string, string>;
}

export interface FcmDispatchResult {
  configured: boolean;
  sentCount: number;
  failedCount: number;
  invalidTokens: string[];
  skippedReason?: string;
}

interface CachedAccessToken {
  accessToken: string;
  expiresAtMs: number;
}

const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const TOKEN_REFRESH_BUFFER_MS = 120_000;

function base64UrlEncode(value: string | Buffer): string {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function parseServiceAccountJson(raw: string): FcmServiceAccount | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let jsonText = trimmed;
  if (!trimmed.startsWith("{")) {
    try {
      jsonText = Buffer.from(trimmed, "base64").toString("utf8");
    } catch {
      return null;
    }
  }
  try {
    const parsed = JSON.parse(jsonText) as Partial<FcmServiceAccount>;
    if (
      typeof parsed.client_email === "string" &&
      parsed.client_email.trim().length > 0 &&
      typeof parsed.private_key === "string" &&
      parsed.private_key.includes("PRIVATE KEY")
    ) {
      return {
        project_id:
          typeof parsed.project_id === "string" && parsed.project_id.trim()
            ? parsed.project_id.trim()
            : undefined,
        client_email: parsed.client_email.trim(),
        private_key: parsed.private_key.replace(/\\n/g, "\n"),
        token_uri:
          typeof parsed.token_uri === "string" && parsed.token_uri.trim()
            ? parsed.token_uri.trim()
            : DEFAULT_TOKEN_URI,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function isInvalidTokenError(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  if (bodyText.includes("UNREGISTERED")) return true;
  if (
    status === 400 &&
    (bodyText.includes("registration token") ||
      bodyText.includes("not a valid FCM registration token"))
  ) {
    return true;
  }
  return false;
}

@Injectable()
export class FcmPushService {
  private readonly logger = new Logger(FcmPushService.name);
  private cachedToken: CachedAccessToken | null = null;
  private cachedAccountKey: string | null = null;
  private cachedAccount: FcmServiceAccount | null = null;
  private fetchImpl: typeof fetch = fetch;

  /** Exposed for unit testing with mocked HTTP calls. */
  setFetchImplementation(customFetch: typeof fetch): void {
    this.fetchImpl = customFetch;
    this.cachedToken = null;
  }

  /** Exposed for unit testing to clear cached credentials/tokens. */
  resetCaches(): void {
    this.cachedToken = null;
    this.cachedAccountKey = null;
    this.cachedAccount = null;
  }

  resolveConfiguration(): {
    enabled: boolean;
    projectId: string | null;
    account: FcmServiceAccount | null;
  } {
    const env = getEnv();
    if (!env.FCM_ENABLED) {
      return { enabled: false, projectId: env.FCM_PROJECT_ID, account: null };
    }

    const rawJson = env.FCM_SERVICE_ACCOUNT_JSON;
    const pathCandidate =
      env.FCM_SERVICE_ACCOUNT_PATH ??
      (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() || null);
    const cacheKey = `${rawJson ?? ""}|${pathCandidate ?? ""}|${env.FCM_PROJECT_ID ?? ""}`;

    if (this.cachedAccountKey === cacheKey && this.cachedAccount) {
      const projectId = env.FCM_PROJECT_ID ?? this.cachedAccount.project_id ?? null;
      return {
        enabled: Boolean(projectId),
        projectId,
        account: this.cachedAccount,
      };
    }

    let account: FcmServiceAccount | null = null;
    if (rawJson) {
      account = parseServiceAccountJson(rawJson);
    } else if (pathCandidate && existsSync(pathCandidate)) {
      try {
        account = parseServiceAccountJson(readFileSync(pathCandidate, "utf8"));
      } catch (err) {
        this.logger.warn(
          `Failed to read FCM service account file: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    this.cachedAccountKey = cacheKey;
    this.cachedAccount = account;

    const projectId = env.FCM_PROJECT_ID ?? account?.project_id ?? null;
    return {
      enabled: Boolean(account && projectId),
      projectId,
      account,
    };
  }

  isConfigured(): boolean {
    return this.resolveConfiguration().enabled;
  }

  async sendToTokens(message: FcmDispatchMessage): Promise<FcmDispatchResult> {
    const uniqueTokens = Array.from(
      new Set(message.tokens.map((t) => t.trim()).filter((t) => t.length > 0)),
    );
    if (uniqueTokens.length === 0) {
      return {
        configured: this.isConfigured(),
        sentCount: 0,
        failedCount: 0,
        invalidTokens: [],
        skippedReason: "no_tokens",
      };
    }

    const config = this.resolveConfiguration();
    if (!config.enabled || !config.account || !config.projectId) {
      return {
        configured: false,
        sentCount: 0,
        failedCount: 0,
        invalidTokens: [],
        skippedReason: "fcm_not_configured",
      };
    }

    let accessToken: string;
    try {
      accessToken = await this.getAccessToken(config.account);
    } catch (err) {
      this.logger.warn(
        `FCM OAuth token exchange failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return {
        configured: true,
        sentCount: 0,
        failedCount: uniqueTokens.length,
        invalidTokens: [],
        skippedReason: "oauth_error",
      };
    }

    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/messages:send`;
    const stringData: Record<string, string> = {};
    for (const [k, v] of Object.entries(message.data)) {
      stringData[k] = String(v);
    }

    let sentCount = 0;
    let failedCount = 0;
    const invalidTokens: string[] = [];

    for (const token of uniqueTokens) {
      try {
        const res = await this.fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: message.title,
                body: message.body,
              },
              data: stringData,
              android: {
                priority: "HIGH",
                notification: {
                  channel_id: message.channelId,
                  sound: "scace_notification",
                  default_vibrate_timings: true,
                },
              },
            },
          }),
        });

        if (res.ok) {
          sentCount += 1;
        } else {
          failedCount += 1;
          const bodyText = await res.text().catch(() => "");
          if (isInvalidTokenError(res.status, bodyText)) {
            invalidTokens.push(token);
          } else {
            this.logger.warn(
              `FCM delivery failed (${res.status}): ${bodyText.slice(0, 240)}`,
            );
          }
        }
      } catch (err) {
        failedCount += 1;
        this.logger.warn(
          `FCM network error: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return {
      configured: true,
      sentCount,
      failedCount,
      invalidTokens,
    };
  }

  private async getAccessToken(account: FcmServiceAccount): Promise<string> {
    const nowMs = Date.now();
    if (
      this.cachedToken &&
      this.cachedToken.expiresAtMs - TOKEN_REFRESH_BUFFER_MS > nowMs
    ) {
      return this.cachedToken.accessToken;
    }

    const iat = Math.floor(nowMs / 1000);
    const exp = iat + 3600;
    const tokenUri = account.token_uri ?? DEFAULT_TOKEN_URI;

    const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = base64UrlEncode(
      JSON.stringify({
        iss: account.client_email,
        scope: FCM_SCOPE,
        aud: tokenUri,
        iat,
        exp,
      }),
    );

    const unsigned = `${header}.${claims}`;
    const signer = createSign("RSA-SHA256");
    signer.update(unsigned);
    signer.end();
    const signature = base64UrlEncode(signer.sign(account.private_key));
    const assertion = `${unsigned}.${signature}`;

    const res = await this.fetchImpl(tokenUri, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Token endpoint returned ${res.status}: ${text.slice(0, 200)}`);
    }

    const payload = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!payload.access_token) {
      throw new Error("Token endpoint omitted access_token");
    }

    const ttlSeconds =
      typeof payload.expires_in === "number" && payload.expires_in > 0
        ? payload.expires_in
        : 3600;
    this.cachedToken = {
      accessToken: payload.access_token,
      expiresAtMs: nowMs + ttlSeconds * 1000,
    };
    return payload.access_token;
  }
}
