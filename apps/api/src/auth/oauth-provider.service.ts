import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { type Prisma } from "@scace/db";
import { getEnv } from "../config/env.js";
import { PrismaService } from "../database/prisma.service.js";
import { RedisService } from "../redis/redis.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import {
  decodeJwt,
  decryptAuthSecret,
  encryptAuthSecret,
  generateAsymmetricKeyPair,
  generateRandomToken,
  generateRfc8628UserCode,
  matchesIpAllowlist,
  safeEqualStrings,
  sha256Hex,
  signJwt,
  toJwtAlg,
  validateSafeExternalEndpoint,
  verifyJwtSignature,
  verifyPkceS256,
} from "./crypto.utils.js";
import {
  ALL_SUPPORTED_OAUTH_SCOPES,
  isValidOAuthScope,
  normalizeScopesInput,
} from "./permissions.js";
import { resolveEffectiveIssuer } from "./oauth-issuer.util.js";
import { isOriginAllowedByTrustedEnv } from "./trusted-origins.utils.js";
import { extractTenantAppSlugFromHost } from "../customer-auth/customer-auth.utils.js";

const FIRST_PARTY_POS_WEB_CLIENT_ID = "scace_pos_web";
const FIRST_PARTY_POS_DESKTOP_CLIENT_ID = "scace_pos_desktop";
const FIRST_PARTY_PRODUCTION_WEB_CLIENT_ID = "scace_production_web";
export const FIRST_PARTY_ANDROID_CLIENT_ID = "scace_android";
export const FIRST_PARTY_ERP_CLIENT_ID = "scace_erp";
export const DYNAMIC_MCP_CLIENT_PREFIX = "scace_dcr_";

function isFirstPartyErpClientId(clientId: string): boolean {
  return clientId === FIRST_PARTY_ERP_CLIENT_ID || clientId === "scace-erp";
}

function isFirstPartyProductionWebClientId(clientId: string): boolean {
  return (
    clientId === FIRST_PARTY_PRODUCTION_WEB_CLIENT_ID ||
    clientId === "scace_production"
  );
}

export function isDynamicRegisteredClientId(clientId: string): boolean {
  if (!clientId.startsWith(DYNAMIC_MCP_CLIENT_PREFIX)) {
    return false;
  }
  const suffix = clientId.slice(DYNAMIC_MCP_CLIENT_PREFIX.length);
  return suffix.length >= 6 && !suffix.includes("_");
}

function buildDynamicOrgClientId(
  dcrClientId: string,
  organizationId: string,
): string {
  return `${dcrClientId}_${organizationId}`;
}

function buildFirstPartyPosOrgClientId(
  organizationId: string,
  kind: "web" | "desktop",
): string {
  return kind === "web"
    ? `${FIRST_PARTY_POS_WEB_CLIENT_ID}_${organizationId}`
    : `${FIRST_PARTY_POS_DESKTOP_CLIENT_ID}_${organizationId}`;
}

export function buildFirstPartyAndroidOrgClientId(organizationId: string): string {
  return `${FIRST_PARTY_ANDROID_CLIENT_ID}_${organizationId}`;
}

export function buildFirstPartyErpOrgClientId(organizationId: string): string {
  return `${FIRST_PARTY_ERP_CLIENT_ID}_${organizationId}`;
}

export function buildFirstPartyProductionOrgClientId(organizationId: string): string {
  return `${FIRST_PARTY_PRODUCTION_WEB_CLIENT_ID}_${organizationId}`;
}

export function isAllowedFirstPartyAndroidRedirectUri(rawUri: string): boolean {
  if (rawUri === "scace://oauth/callback") {
    return true;
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUri);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password || parsed.hash) {
    return false;
  }
  if (parsed.protocol === "https:") {
    if (parsed.pathname !== "/android/callback") {
      return false;
    }
    const env = getEnv();
    const authPortalOrigin = (() => {
      try {
        return new URL(env.AUTH_PORTAL_URL).origin;
      } catch {
        return "";
      }
    })();
    if (
      parsed.origin === authPortalOrigin ||
      parsed.origin === "https://auth.scace.io" ||
      isOriginAllowedByTrustedEnv(parsed.origin, env)
    ) {
      return true;
    }
    return false;
  }
  return (
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
  );
}

export interface VerifiedOAuthAccessToken {
  jti: string;
  organizationId: string;
  oauthClientId: string;
  clientId: string;
  sub: string;
  userId: string;
  userEmail: string | null;
  userName: string | null;
  principalType: "USER" | "SERVICE_PRINCIPAL" | "DEVICE_TERMINAL";
  serviceRole: string;
  scopes: string[];
  deviceId: string | null;
  locationId: string | null;
  workCenterId?: string | null;
  requireUserCheckIn?: boolean;
  exp: number;
}

interface ClientAuthResult {
  client: {
    id: string;
    organizationId: string;
    clientId: string;
    name: string;
    description?: string | null;
    clientType: string;
    appCategory: string;
    status: string;
    clientSecretHash: string | null;
    authMethods: string[];
    allowedGrantTypes: string[];
    redirectUris: string[];
    allowedScopes: string[];
    serviceRole: string;
    locationId: string | null;
    ipAllowlist: string[];
    jwksUri: string | null;
    isFirstParty: boolean;
    requireConsent: boolean;
    accessTokenTtlSeconds: number;
    refreshTokenTtlSeconds: number;
  };
  authMethod: "none" | "client_secret_basic" | "client_secret_post" | "private_key_jwt";
}

interface EphemeralSigningKey {
  kid: string;
  algorithm: "ES256" | "RS256" | "EDDSA";
  publicJwk: Record<string, unknown>;
  privateKeyPem: string;
  publicKeyPem: string;
}

interface DynamicOAuthClientRecord {
  clientId: string;
  clientName: string;
  clientUri?: string | null;
  logoUri?: string | null;
  softwareId?: string | null;
  softwareVersion?: string | null;
  clientType: "PUBLIC_PKCE" | "CONFIDENTIAL";
  authMethods: Array<"none" | "client_secret_basic" | "client_secret_post">;
  allowedGrantTypes: Array<"authorization_code" | "refresh_token">;
  redirectUris: string[];
  allowedScopes: string[];
  clientSecretHash: string | null;
  clientSecretLast4: string | null;
  preferredOrganizationId?: string | null;
  createdAt: number;
}

@Injectable()
export class OAuthProviderService {
  private readonly logger = new Logger(OAuthProviderService.name);
  private fallbackSigningKey: EphemeralSigningKey | null = null;
  private pendingPrimarySigningKey: Promise<{
    kid: string;
    algorithm: "ES256" | "RS256" | "EDDSA";
    privateKeyPem: string;
    publicJwk: Record<string, unknown>;
  }> | null = null;
  private readonly fallbackJtiReplay = new Map<string, number>();
  private readonly fallbackRevokedJti = new Map<string, number>();
  private readonly fallbackDynamicClients = new Map<string, DynamicOAuthClientRecord>();

  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(RedisService) private readonly redisService: RedisService,
  ) {}

  private oauthError(
    error: string,
    description: string,
    status: "bad_request" | "unauthorized" = "bad_request",
  ): never {
    const payload = { error, error_description: description, message: description };
    if (status === "unauthorized") {
      throw new UnauthorizedException(payload);
    }
    throw new BadRequestException(payload);
  }

  private async recordAudit(params: {
    organizationId: string;
    actorUserId?: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    try {
      await this.prismaService.raw.auditLog.create({
        data: {
          organizationId: params.organizationId,
          actorUserId: params.actorUserId ?? null,
          action: params.action,
          resourceType: params.resourceType,
          resourceId: params.resourceId ?? null,
          metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
        },
      });
    } catch {
      // non-fatal
    }
  }

  private getOrCreateFallbackSigningKey(): EphemeralSigningKey {
    if (!this.fallbackSigningKey) {
      const kid = `scace-ephem-${generateRandomToken(6).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 10)}`;
      this.fallbackSigningKey = generateAsymmetricKeyPair("ES256", kid);
    }
    return this.fallbackSigningKey;
  }

  private async getOrCreatePrimarySigningKey(): Promise<{
    kid: string;
    algorithm: "ES256" | "RS256" | "EDDSA";
    privateKeyPem: string;
    publicJwk: Record<string, unknown>;
  }> {
    if (this.pendingPrimarySigningKey) {
      return this.pendingPrimarySigningKey;
    }

    const run = async (): Promise<{
      kid: string;
      algorithm: "ES256" | "RS256" | "EDDSA";
      privateKeyPem: string;
      publicJwk: Record<string, unknown>;
    }> => {
      try {
        const now = new Date();
        const existing = await this.prismaService.raw.authSigningKey.findFirst({
          where: {
            isActive: true,
            isPrimary: true,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          orderBy: { createdAt: "desc" },
        });

        if (existing?.kid && existing.encryptedPrivateKeyPem) {
          try {
            const privateKeyPem = decryptAuthSecret(existing.encryptedPrivateKeyPem);
            return {
              kid: existing.kid,
              algorithm: existing.algorithm,
              privateKeyPem,
              publicJwk: existing.publicJwk as Record<string, unknown>,
            };
          } catch {
            // Secret/key material changed or row is corrupted — demote the stale primary key
            // and rotate to a fresh key encrypted with the active secret so minting & JWKS stay in sync.
            this.logger.warn(
              `Primary OAuth signing key ${existing.kid} could not be decrypted with current key material; rotating to a fresh primary key.`,
            );
            try {
              const authSigningKey = this.prismaService.raw.authSigningKey;
              if (typeof authSigningKey.updateMany === "function") {
                await authSigningKey.updateMany({
                  where: { kid: existing.kid },
                  data: { isPrimary: false },
                });
              } else if (
                typeof authSigningKey.update === "function" &&
                existing.id
              ) {
                await authSigningKey.update({
                  where: { id: existing.id },
                  data: { isPrimary: false },
                });
              }
            } catch {
              // Non-fatal: still create a fresh primary key or fall back cleanly.
            }
          }
        }

        const kid = `scace-sig-${generateRandomToken(8).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12)}`;
        const generated = generateAsymmetricKeyPair("ES256", kid);
        const encryptedPrivateKeyPem = encryptAuthSecret(generated.privateKeyPem);

        const created = await this.prismaService.raw.authSigningKey.create({
          data: {
            kid: generated.kid,
            algorithm: generated.algorithm,
            publicJwk: generated.publicJwk as Prisma.InputJsonValue,
            encryptedPrivateKeyPem,
            isPrimary: true,
            isActive: true,
          },
        });

        if (created?.kid) {
          return {
            kid: generated.kid,
            algorithm: generated.algorithm,
            privateKeyPem: generated.privateKeyPem,
            publicJwk: generated.publicJwk,
          };
        }
      } catch (err) {
        this.logger.warn(
          `Unable to load or persist OAuth primary signing key (${err instanceof Error ? err.name : "error"}); using process-local fallback key advertised via JWKS.`,
        );
      }

      return this.getOrCreateFallbackSigningKey();
    };

    this.pendingPrimarySigningKey = run().finally(() => {
      this.pendingPrimarySigningKey = null;
    });
    return this.pendingPrimarySigningKey;
  }

  async getJwks(): Promise<{ keys: Record<string, unknown>[] }> {
    const resultKeys: Record<string, unknown>[] = [];
    const seenKids = new Set<string>();
    const pushUnique = (jwk: Record<string, unknown> | null | undefined) => {
      if (!jwk || typeof jwk !== "object") {
        return;
      }
      const kid = typeof jwk.kid === "string" ? jwk.kid : "";
      if (kid && seenKids.has(kid)) {
        return;
      }
      if (kid) {
        seenKids.add(kid);
      }
      resultKeys.push(jwk);
    };

    try {
      const keys = await this.prismaService.raw.authSigningKey.findMany({
        where: {
          isActive: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { publicJwk: true },
        orderBy: { createdAt: "desc" },
      });
      for (const k of keys) {
        pushUnique(k.publicJwk as Record<string, unknown>);
      }
    } catch {
      // ignore and fall back
    }

    // Always advertise the in-memory fallback key if this process minted tokens with it,
    // even when unrelated/legacy rows exist in auth_signing_key.
    if (this.fallbackSigningKey) {
      pushUnique(this.fallbackSigningKey.publicJwk);
    }

    if (resultKeys.length > 0) {
      return { keys: resultKeys };
    }

    const primary = await this.getOrCreatePrimarySigningKey();
    return { keys: [primary.publicJwk] };
  }

  getOpenIdConfiguration(issuerOverride?: string) {
    const issuer = resolveEffectiveIssuer(issuerOverride);
    return {
      issuer,
      authorization_endpoint: `${issuer}/api/v1/oauth/authorize`,
      token_endpoint: `${issuer}/api/v1/oauth/token`,
      registration_endpoint: `${issuer}/api/v1/oauth/register`,
      device_authorization_endpoint: `${issuer}/api/v1/oauth/device/code`,
      introspection_endpoint: `${issuer}/api/v1/oauth/introspect`,
      revocation_endpoint: `${issuer}/api/v1/oauth/revoke`,
      userinfo_endpoint: `${issuer}/api/v1/me`,
      jwks_uri: `${issuer}/.well-known/jwks.json`,
      response_types_supported: ["code"],
      grant_types_supported: [
        "authorization_code",
        "client_credentials",
        "refresh_token",
        "urn:ietf:params:oauth:grant-type:device_code",
      ],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["ES256", "RS256", "EdDSA"],
      token_endpoint_auth_methods_supported: [
        "none",
        "client_secret_basic",
        "client_secret_post",
        "private_key_jwt",
      ],
      token_endpoint_auth_signing_alg_values_supported: ["ES256", "RS256", "EdDSA"],
      code_challenge_methods_supported: ["S256"],
      authorization_response_iss_parameter_supported: true,
      resource_indicators_supported: true,
      scopes_supported: [...ALL_SUPPORTED_OAUTH_SCOPES],
    };
  }

  getProtectedResourceMetadata(resourcePath?: string, issuerOverride?: string) {
    const issuer = resolveEffectiveIssuer(issuerOverride);
    const trimmedPath = resourcePath?.replace(/^\/+|\/+$/g, "") ?? "";
    if (
      trimmedPath &&
      (trimmedPath.includes("..") || !/^[a-zA-Z0-9._/-]+$/.test(trimmedPath))
    ) {
      throw new BadRequestException("Invalid protected resource metadata path.");
    }
    const resource = trimmedPath ? `${issuer}/${trimmedPath}` : issuer;
    const isMcpResource =
      trimmedPath === "mcp" || trimmedPath === "api/v1/mcp/rpc";
    return {
      resource,
      authorization_servers: [issuer],
      jwks_uri: `${issuer}/.well-known/jwks.json`,
      scopes_supported: [...ALL_SUPPORTED_OAUTH_SCOPES],
      bearer_methods_supported: ["header"],
      resource_name: isMcpResource ? "Scace ERP MCP Server" : "Scace ERP API",
    };
  }

  private isValidDynamicRedirectUri(rawUri: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(rawUri);
    } catch {
      return false;
    }
    if (parsed.username || parsed.password || parsed.hash) {
      return false;
    }
    const protocol = parsed.protocol.toLowerCase();
    if (
      protocol === "javascript:" ||
      protocol === "data:" ||
      protocol === "file:" ||
      protocol === "vbscript:"
    ) {
      return false;
    }
    if (protocol === "http:") {
      return (
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "[::1]"
      );
    }
    return true;
  }

  private async saveDynamicClientRecord(
    record: DynamicOAuthClientRecord,
  ): Promise<void> {
    this.fallbackDynamicClients.set(record.clientId, record);
    try {
      await this.redisService.setJson(
        `oauth:dcr:${record.clientId}`,
        record,
        30 * 86400,
      );
    } catch {
      // Fall back to process-local cache if Redis is unavailable
    }
  }

  private async getDynamicClientRecord(
    clientId: string,
  ): Promise<DynamicOAuthClientRecord | null> {
    try {
      const fromRedis = await this.redisService.getJson<DynamicOAuthClientRecord>(
        `oauth:dcr:${clientId}`,
      );
      if (fromRedis?.clientId === clientId) {
        this.fallbackDynamicClients.set(clientId, fromRedis);
        return fromRedis;
      }
    } catch {
      // Ignore Redis read failures
    }

    const cached = this.fallbackDynamicClients.get(clientId);
    if (cached) {
      return cached;
    }

    try {
      const boundClient = await this.prismaService.raw.oAuthClient.findFirst({
        where: {
          clientId: { startsWith: `${clientId}_` },
          status: "ACTIVE",
        },
        orderBy: { createdAt: "desc" },
      });
      if (boundClient) {
        const reconstructed: DynamicOAuthClientRecord = {
          clientId,
          clientName: boundClient.name,
          clientType:
            boundClient.clientType === "CONFIDENTIAL"
              ? "CONFIDENTIAL"
              : "PUBLIC_PKCE",
          authMethods: boundClient.authMethods.filter(
            (m): m is "none" | "client_secret_basic" | "client_secret_post" =>
              m === "none" ||
              m === "client_secret_basic" ||
              m === "client_secret_post",
          ),
          allowedGrantTypes: boundClient.allowedGrantTypes.filter(
            (g): g is "authorization_code" | "refresh_token" =>
              g === "authorization_code" || g === "refresh_token",
          ),
          redirectUris: boundClient.redirectUris,
          allowedScopes: boundClient.allowedScopes,
          clientSecretHash: boundClient.clientSecretHash,
          clientSecretLast4: boundClient.clientSecretLast4,
          preferredOrganizationId: boundClient.organizationId,
          createdAt: Math.floor(boundClient.createdAt.getTime() / 1000),
        };
        this.fallbackDynamicClients.set(clientId, reconstructed);
        return reconstructed;
      }
    } catch {
      // Ignore DB lookup failures
    }

    return null;
  }

  async registerDynamicClient(
    body: Record<string, unknown>,
    preferredOrgIdentifier?: string | null,
  ) {
    const rawName =
      typeof body.client_name === "string" && body.client_name.trim()
        ? body.client_name.trim().slice(0, 120)
        : "MCP OAuth Client";

    const rawAuthMethod =
      typeof body.token_endpoint_auth_method === "string"
        ? body.token_endpoint_auth_method.trim()
        : "none";
    if (
      rawAuthMethod !== "none" &&
      rawAuthMethod !== "client_secret_basic" &&
      rawAuthMethod !== "client_secret_post"
    ) {
      this.oauthError(
        "invalid_client_metadata",
        `Unsupported token_endpoint_auth_method "${rawAuthMethod}". Supported values: none, client_secret_basic, client_secret_post.`,
      );
    }

    const rawGrants = Array.isArray(body.grant_types)
      ? body.grant_types.filter((g): g is string => typeof g === "string")
      : ["authorization_code", "refresh_token"];
    const allowedGrantTypes: Array<"authorization_code" | "refresh_token"> = [];
    for (const grant of rawGrants) {
      if (grant === "authorization_code" || grant === "refresh_token") {
        if (!allowedGrantTypes.includes(grant)) {
          allowedGrantTypes.push(grant);
        }
      } else {
        this.oauthError(
          "invalid_client_metadata",
          `Grant type "${grant}" is not permitted for dynamic client registration.`,
        );
      }
    }
    if (allowedGrantTypes.length === 0) {
      allowedGrantTypes.push("authorization_code", "refresh_token");
    }

    const rawRedirects = Array.isArray(body.redirect_uris)
      ? body.redirect_uris
          .filter((u): u is string => typeof u === "string")
          .map((u) => u.trim())
          .filter(Boolean)
      : [];
    if (
      allowedGrantTypes.includes("authorization_code") &&
      rawRedirects.length === 0
    ) {
      this.oauthError(
        "invalid_redirect_uri",
        "At least one valid redirect_uri is required for authorization_code flow.",
      );
    }
    if (rawRedirects.length > 20) {
      this.oauthError(
        "invalid_redirect_uri",
        "Too many redirect_uris provided (maximum 20).",
      );
    }
    for (const uri of rawRedirects) {
      if (!this.isValidDynamicRedirectUri(uri)) {
        this.oauthError(
          "invalid_redirect_uri",
          `Redirect URI "${uri}" must use https://, a custom native scheme, or localhost/127.0.0.1 HTTP.`,
        );
      }
    }

    let allowedScopes = [...ALL_SUPPORTED_OAUTH_SCOPES];
    if (typeof body.scope === "string" && body.scope.trim().length > 0) {
      const requestedScopes = normalizeScopesInput(body.scope);
      for (const scope of requestedScopes) {
        if (!isValidOAuthScope(scope)) {
          this.oauthError(
            "invalid_client_metadata",
            `Unsupported scope "${scope}".`,
          );
        }
      }
      allowedScopes = requestedScopes;
    }

    let preferredOrganizationId: string | null = null;
    if (preferredOrgIdentifier && preferredOrgIdentifier.trim().length > 0) {
      const cleanOrg = preferredOrgIdentifier.trim();
      const org = await this.prismaService.raw.organization.findFirst({
        where: {
          OR: [{ id: cleanOrg }, { slug: cleanOrg.toLowerCase() }],
        },
        select: { id: true },
      });
      if (org) {
        preferredOrganizationId = org.id;
      }
    }

    const suffix = generateRandomToken(12)
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 14);
    const clientId = `${DYNAMIC_MCP_CLIENT_PREFIX}${suffix}`;
    const isConfidential = rawAuthMethod !== "none";
    const rawSecret = isConfidential
      ? `scace_sec_${generateRandomToken(32)}`
      : null;
    const authMethods: Array<
      "none" | "client_secret_basic" | "client_secret_post"
    > = isConfidential
      ? ["client_secret_basic", "client_secret_post"]
      : ["none"];
    const issuedAt = Math.floor(Date.now() / 1000);

    const record: DynamicOAuthClientRecord = {
      clientId,
      clientName: rawName,
      clientUri:
        typeof body.client_uri === "string" ? body.client_uri.trim().slice(0, 500) : null,
      logoUri:
        typeof body.logo_uri === "string" ? body.logo_uri.trim().slice(0, 500) : null,
      softwareId:
        typeof body.software_id === "string" ? body.software_id.trim().slice(0, 120) : null,
      softwareVersion:
        typeof body.software_version === "string"
          ? body.software_version.trim().slice(0, 64)
          : null,
      clientType: isConfidential ? "CONFIDENTIAL" : "PUBLIC_PKCE",
      authMethods,
      allowedGrantTypes,
      redirectUris: Array.from(new Set(rawRedirects)),
      allowedScopes,
      clientSecretHash: rawSecret ? sha256Hex(rawSecret) : null,
      clientSecretLast4: rawSecret ? rawSecret.slice(-4) : null,
      preferredOrganizationId,
      createdAt: issuedAt,
    };

    await this.saveDynamicClientRecord(record);

    return {
      client_id: record.clientId,
      client_id_issued_at: record.createdAt,
      client_name: record.clientName,
      redirect_uris: record.redirectUris,
      grant_types: record.allowedGrantTypes,
      response_types: ["code"],
      token_endpoint_auth_method: rawAuthMethod,
      scope: record.allowedScopes.join(" "),
      ...(record.clientUri ? { client_uri: record.clientUri } : {}),
      ...(record.logoUri ? { logo_uri: record.logoUri } : {}),
      ...(record.softwareId ? { software_id: record.softwareId } : {}),
      ...(record.softwareVersion
        ? { software_version: record.softwareVersion }
        : {}),
      ...(rawSecret
        ? {
            client_secret: rawSecret,
            client_secret_expires_at: 0,
          }
        : {}),
    };
  }

  private async ensureDynamicOrgClient(
    dcr: DynamicOAuthClientRecord,
    organizationId: string,
    actorUserId?: string | null,
  ): Promise<ClientAuthResult["client"]> {
    const boundClientId = buildDynamicOrgClientId(dcr.clientId, organizationId);
    const existing = await this.prismaService.raw.oAuthClient.findUnique({
      where: { clientId: boundClientId },
    });
    if (existing) {
      if (existing.status !== "ACTIVE") {
        this.oauthError(
          "unauthorized_client",
          "Dynamically registered OAuth2 client is inactive for this organization.",
        );
      }
      const mergedRedirects = Array.from(
        new Set([...existing.redirectUris, ...dcr.redirectUris]),
      );
      if (mergedRedirects.length !== existing.redirectUris.length) {
        return this.prismaService.raw.oAuthClient.update({
          where: { id: existing.id },
          data: { redirectUris: mergedRedirects },
        });
      }
      return existing;
    }

    try {
      return await this.prismaService.raw.oAuthClient.create({
        data: {
          organizationId,
          clientId: boundClientId,
          name: dcr.clientName,
          description: dcr.softwareId
            ? `Dynamically registered MCP client (${dcr.softwareId})`
            : "Dynamically registered MCP OAuth 2.1 client",
          clientType: dcr.clientType,
          appCategory: "ERP_INTEGRATION",
          status: "ACTIVE",
          clientSecretHash: dcr.clientSecretHash,
          clientSecretLast4: dcr.clientSecretLast4,
          authMethods: dcr.authMethods,
          allowedGrantTypes: dcr.allowedGrantTypes,
          redirectUris: dcr.redirectUris,
          allowedScopes: dcr.allowedScopes,
          serviceRole: "member",
          isFirstParty: false,
          requireConsent: true,
          createdByUserId: actorUserId ?? null,
        },
      });
    } catch {
      const raced = await this.prismaService.raw.oAuthClient.findUnique({
        where: { clientId: boundClientId },
      });
      if (raced && raced.status === "ACTIVE") {
        return raced;
      }
      this.oauthError(
        "unauthorized_client",
        "Unable to provision dynamically registered OAuth2 client.",
      );
    }
  }

  private matchesRegisteredRedirectUri(
    registeredUris: string[],
    candidateUri: string,
  ): boolean {
    if (registeredUris.includes(candidateUri)) {
      return true;
    }
    const isLoopbackHost = (hostname: string): boolean => {
      const normalized = hostname.trim().toLowerCase();
      return (
        normalized === "127.0.0.1" ||
        normalized === "localhost" ||
        normalized === "[::1]"
      );
    };
    let candidate: URL;
    try {
      candidate = new URL(candidateUri);
    } catch {
      return false;
    }
    if (candidate.username || candidate.password || candidate.hash) {
      return false;
    }
    const candidateNormalizedHttps =
      candidate.protocol === "https:" ? candidate.toString() : null;
    const candidateIsLoopback =
      candidate.protocol === "http:" && isLoopbackHost(candidate.hostname);

    for (const rawRegistered of registeredUris) {
      let registered: URL;
      try {
        registered = new URL(rawRegistered);
      } catch {
        continue;
      }
      if (registered.username || registered.password || registered.hash) {
        continue;
      }
      // RFC 8252 §7.3: allow ephemeral port differences strictly for http loopback URIs.
      if (
        candidateIsLoopback &&
        registered.protocol === "http:" &&
        isLoopbackHost(registered.hostname) &&
        candidate.hostname.toLowerCase() === registered.hostname.toLowerCase() &&
        candidate.pathname === registered.pathname &&
        candidate.search === registered.search
      ) {
        return true;
      }
      // For remote https:// callbacks (ChatGPT, Claude, etc.), require exact normalized match.
      if (
        candidateNormalizedHttps &&
        registered.protocol === "https:" &&
        registered.toString() === candidateNormalizedHttps
      ) {
        return true;
      }
    }
    return false;
  }

  private validateResourceIndicator(
    rawResource: unknown,
    issuerOverride?: string,
  ): string | undefined {
    if (
      rawResource === undefined ||
      rawResource === null ||
      (typeof rawResource === "string" && rawResource.trim() === "")
    ) {
      return undefined;
    }
    if (typeof rawResource !== "string") {
      this.oauthError("invalid_target", "resource parameter must be a valid URI string.");
    }
    let parsed: URL;
    try {
      parsed = new URL(rawResource.trim());
    } catch {
      this.oauthError("invalid_target", "resource parameter must be a valid absolute URI.");
    }
    if (parsed.hash) {
      this.oauthError("invalid_target", "resource parameter must not include a fragment.");
    }
    const env = getEnv();
    const effectiveIssuer = resolveEffectiveIssuer(issuerOverride);
    const allowedOrigins = new Set<string>();
    try {
      allowedOrigins.add(new URL(env.OAUTH_ISSUER_URL).origin);
    } catch {
      // ignore
    }
    try {
      allowedOrigins.add(new URL(effectiveIssuer).origin);
    } catch {
      // ignore
    }
    try {
      allowedOrigins.add(new URL(env.APP_URL).origin);
    } catch {
      // ignore
    }
    allowedOrigins.add("https://api.scace.io");
    if (
      !allowedOrigins.has(parsed.origin) &&
      !isOriginAllowedByTrustedEnv(parsed.origin, env)
    ) {
      this.oauthError(
        "invalid_target",
        "Requested resource indicator does not match this API server.",
      );
    }
    return parsed.toString().replace(/\/+$/, "");
  }

  private async markJtiUsed(jti: string, ttlSeconds: number): Promise<boolean> {
    const key = `oauth:assertion:jti:${jti}`;
    try {
      const existing = await this.redisService.getJson<string>(key);
      if (existing) {
        return false;
      }
      await this.redisService.setJson(key, "1", Math.max(60, ttlSeconds));
      return true;
    } catch {
      const now = Date.now();
      for (const [k, exp] of this.fallbackJtiReplay.entries()) {
        if (exp <= now) {
          this.fallbackJtiReplay.delete(k);
        }
      }
      if (this.fallbackJtiReplay.has(jti)) {
        return false;
      }
      this.fallbackJtiReplay.set(jti, now + Math.max(60, ttlSeconds) * 1000);
      return true;
    }
  }

  private async markTokenJtiRevoked(jti: string, ttlSeconds: number): Promise<void> {
    const ttl = Math.max(60, ttlSeconds);
    try {
      await this.redisService.setJson(`oauth:revoked:jti:${jti}`, "1", ttl);
    } catch {
      this.fallbackRevokedJti.set(jti, Date.now() + ttl * 1000);
    }
  }

  private async isTokenJtiRevoked(jti: string): Promise<boolean> {
    try {
      const flag = await this.redisService.getJson<string>(`oauth:revoked:jti:${jti}`);
      if (flag) {
        return true;
      }
    } catch {
      // ignore
    }
    const exp = this.fallbackRevokedJti.get(jti);
    if (!exp) {
      return false;
    }
    if (exp <= Date.now()) {
      this.fallbackRevokedJti.delete(jti);
      return false;
    }
    return true;
  }

  private async authenticateClient(
    body: Record<string, unknown>,
    authorizationHeader?: string,
    clientIp?: string,
    issuerOverride?: string,
  ): Promise<ClientAuthResult> {
    const { basicClientId } = this.extractBasicClientCredentials(authorizationHeader);

    const assertionType =
      typeof body.client_assertion_type === "string" ? body.client_assertion_type : undefined;
    const assertionJwt =
      typeof body.client_assertion === "string" ? body.client_assertion : undefined;
    const bodyClientId = typeof body.client_id === "string" ? body.client_id : undefined;
    const bodyClientSecret =
      typeof body.client_secret === "string" ? body.client_secret : undefined;

    if (assertionType || assertionJwt) {
      if (
        assertionType !== "urn:ietf:params:oauth:client-assertion-type:jwt-bearer" ||
        !assertionJwt
      ) {
        this.oauthError("invalid_client", "Unsupported client_assertion_type.", "unauthorized");
      }

      const decoded = decodeJwt(assertionJwt);
      if (!decoded) {
        this.oauthError("invalid_client", "Malformed client_assertion JWT.", "unauthorized");
      }

      const iss = typeof decoded.payload.iss === "string" ? decoded.payload.iss : "";
      const sub = typeof decoded.payload.sub === "string" ? decoded.payload.sub : "";
      const jti = typeof decoded.payload.jti === "string" ? decoded.payload.jti : "";
      const exp = typeof decoded.payload.exp === "number" ? decoded.payload.exp : 0;
      const iat = typeof decoded.payload.iat === "number" ? decoded.payload.iat : undefined;
      const aud = decoded.payload.aud;

      if (!iss || !sub || iss !== sub) {
        this.oauthError(
          "invalid_client",
          "client_assertion iss and sub must match the client_id.",
          "unauthorized",
        );
      }
      if (bodyClientId && bodyClientId !== sub) {
        this.oauthError(
          "invalid_client",
          "client_id does not match client_assertion subject.",
          "unauthorized",
        );
      }
      if (!jti || jti.length < 8) {
        this.oauthError(
          "invalid_client",
          "client_assertion must include a unique jti claim.",
          "unauthorized",
        );
      }

      const nowSec = Math.floor(Date.now() / 1000);
      if (!exp || exp <= nowSec) {
        this.oauthError("invalid_client", "client_assertion has expired.", "unauthorized");
      }
      if (exp - nowSec > 600 || (iat !== undefined && (iat > nowSec + 60 || exp - iat > 600))) {
        this.oauthError(
          "invalid_client",
          "client_assertion lifetime exceeds maximum 10 minutes.",
          "unauthorized",
        );
      }

      const env = getEnv();
      const effectiveIssuer = resolveEffectiveIssuer(issuerOverride);
      const validAudiences = new Set([
        env.OAUTH_ISSUER_URL,
        `${env.OAUTH_ISSUER_URL}/api/v1/oauth/token`,
        effectiveIssuer,
        `${effectiveIssuer}/api/v1/oauth/token`,
        `${env.APP_URL}/api/v1/oauth/token`,
        env.APP_URL,
        "https://api.scace.io",
        "https://api.scace.io/api/v1/oauth/token",
      ]);
      const audList = Array.isArray(aud) ? aud : typeof aud === "string" ? [aud] : [];
      if (!audList.some((a) => typeof a === "string" && validAudiences.has(a.replace(/\/+$/, "")))) {
        this.oauthError("invalid_client", "client_assertion audience mismatch.", "unauthorized");
      }

      const client = await this.prismaService.raw.oAuthClient.findUnique({
        where: { clientId: sub },
        include: {
          keys: {
            where: {
              isActive: true,
              revokedAt: null,
              OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            },
          },
        },
      });

      if (!client || client.status !== "ACTIVE") {
        this.oauthError("invalid_client", "Unknown or inactive OAuth2 client.", "unauthorized");
      }
      if (!client.authMethods.includes("private_key_jwt")) {
        this.oauthError(
          "unauthorized_client",
          "private_key_jwt is not enabled for this client.",
          "unauthorized",
        );
      }
      if (!matchesIpAllowlist(clientIp, client.ipAllowlist)) {
        this.oauthError("invalid_client", "Client IP is not in allowlist.", "unauthorized");
      }

      const headerKid = typeof decoded.header.kid === "string" ? decoded.header.kid : undefined;
      const candidateKeys = headerKid
        ? client.keys.filter((k) => k.kid === headerKid)
        : client.keys;

      let verified = candidateKeys.some((k) =>
        verifyJwtSignature(decoded, k.publicKeyPem, toJwtAlg(k.algorithm)),
      );

      if (!verified && client.jwksUri) {
        try {
          const safeUrl = await validateSafeExternalEndpoint(client.jwksUri);
          const resp = await fetch(safeUrl, { signal: AbortSignal.timeout(5000) });
          if (resp.ok) {
            const jwks = (await resp.json()) as { keys?: Record<string, unknown>[] };
            const remoteKeys = Array.isArray(jwks.keys) ? jwks.keys : [];
            const matching = headerKid
              ? remoteKeys.filter((k) => k.kid === headerKid)
              : remoteKeys;
            verified = matching.some((jwk) => verifyJwtSignature(decoded, jwk));
          }
        } catch {
          verified = false;
        }
      }

      if (!verified) {
        this.oauthError(
          "invalid_client",
          "client_assertion signature verification failed.",
          "unauthorized",
        );
      }

      const jtiFresh = await this.markJtiUsed(`${client.id}:${jti}`, exp - nowSec + 30);
      if (!jtiFresh) {
        this.oauthError(
          "invalid_client",
          "client_assertion jti has already been used.",
          "unauthorized",
        );
      }

      return { client, authMethod: "private_key_jwt" };
    }

    const clientId = basicClientId ?? bodyClientId;
    if (!clientId) {
      this.oauthError("invalid_client", "client_id is required.", "unauthorized");
    }

    const client = await this.prismaService.raw.oAuthClient.findUnique({
      where: { clientId },
    });
    if (!client || client.status !== "ACTIVE") {
      this.oauthError("invalid_client", "Unknown or inactive OAuth2 client.", "unauthorized");
    }
    return this.verifyResolvedClientCredentials(client, body, authorizationHeader, clientIp);
  }

  private decodeFormComponent(raw: string): string {
    try {
      return decodeURIComponent(raw.replace(/\+/g, " "));
    } catch {
      this.oauthError(
        "invalid_client",
        "Malformed Basic authorization credentials.",
        "unauthorized",
      );
    }
  }

  private extractBasicClientCredentials(authorizationHeader?: string): {
    basicClientId?: string;
    basicClientSecret?: string;
  } {
    if (!authorizationHeader) {
      return {};
    }
    const match = /^Basic\s+(.+)$/i.exec(authorizationHeader.trim());
    if (!match?.[1]) {
      return {};
    }
    const decodedStr = Buffer.from(match[1].trim(), "base64").toString("utf8");
    const sep = decodedStr.indexOf(":");
    if (sep <= 0) {
      return {};
    }
    return {
      basicClientId: this.decodeFormComponent(decodedStr.slice(0, sep)),
      basicClientSecret: this.decodeFormComponent(decodedStr.slice(sep + 1)),
    };
  }

  private verifyResolvedClientCredentials(
    client: ClientAuthResult["client"],
    body: Record<string, unknown>,
    authorizationHeader?: string,
    clientIp?: string,
  ): ClientAuthResult {
    if (!matchesIpAllowlist(clientIp, client.ipAllowlist)) {
      this.oauthError("invalid_client", "Client IP is not in allowlist.", "unauthorized");
    }

    const { basicClientSecret } = this.extractBasicClientCredentials(authorizationHeader);
    const bodyClientSecret =
      typeof body.client_secret === "string" ? body.client_secret : undefined;
    const hasBasicSecret = basicClientSecret !== undefined && basicClientSecret.length > 0;
    const hasBodySecret = bodyClientSecret !== undefined && bodyClientSecret.length > 0;
    const isConfidentialDcr =
      client.clientId.startsWith(DYNAMIC_MCP_CLIENT_PREFIX) &&
      client.clientType === "CONFIDENTIAL" &&
      Boolean(client.clientSecretHash);

    if (hasBasicSecret) {
      const allowBasic =
        client.authMethods.includes("client_secret_basic") || isConfidentialDcr;
      if (!allowBasic || !client.clientSecretHash) {
        this.oauthError(
          "unauthorized_client",
          "client_secret_basic is not enabled for this client.",
          "unauthorized",
        );
      }
      if (!safeEqualStrings(sha256Hex(basicClientSecret), client.clientSecretHash)) {
        this.oauthError("invalid_client", "Invalid client credentials.", "unauthorized");
      }
      return { client, authMethod: "client_secret_basic" };
    }

    if (hasBodySecret) {
      const allowPost =
        client.authMethods.includes("client_secret_post") || isConfidentialDcr;
      if (!allowPost || !client.clientSecretHash) {
        this.oauthError(
          "unauthorized_client",
          "client_secret_post is not enabled for this client.",
          "unauthorized",
        );
      }
      if (!safeEqualStrings(sha256Hex(bodyClientSecret), client.clientSecretHash)) {
        this.oauthError("invalid_client", "Invalid client credentials.", "unauthorized");
      }
      return { client, authMethod: "client_secret_post" };
    }

    if (!client.authMethods.includes("none")) {
      this.oauthError(
        "invalid_client",
        "Client authentication is required for this OAuth2 client.",
        "unauthorized",
      );
    }

    return { client, authMethod: "none" };
  }

  private resolveRequestedScopes(
    requestedRaw: string | string[] | undefined,
    allowedScopes: string[],
  ): string[] {
    if (!requestedRaw || (Array.isArray(requestedRaw) && requestedRaw.length === 0)) {
      return [...allowedScopes];
    }
    const requested = normalizeScopesInput(requestedRaw);
    for (const scope of requested) {
      if (!isValidOAuthScope(scope)) {
        this.oauthError("invalid_scope", `Unsupported scope "${scope}".`);
      }
      if (!allowedScopes.includes(scope)) {
        this.oauthError(
          "invalid_scope",
          `Client is not authorized to request scope "${scope}".`,
        );
      }
    }
    return requested;
  }

  private async mintTokens(params: {
    client: ClientAuthResult["client"];
    sub: string;
    principalType: "USER" | "SERVICE_PRINCIPAL" | "DEVICE_TERMINAL";
    userId?: string | null;
    userEmail?: string | null;
    userName?: string | null;
    scopes: string[];
    resource?: string;
    registeredDeviceId?: string | null;
    existingFamilyId?: string;
    issueRefreshToken: boolean;
    issuerOverride?: string;
  }) {
    const env = getEnv();
    const issuer = resolveEffectiveIssuer(params.issuerOverride);
    const signingKey = await this.getOrCreatePrimarySigningKey();
    const nowSec = Math.floor(Date.now() / 1000);
    const accessTtl = params.client.accessTokenTtlSeconds || env.OAUTH_ACCESS_TOKEN_TTL_SECONDS;
    const jti = `scace_at_${generateRandomToken(18)}`;
    const audience =
      params.resource && params.resource !== issuer
        ? [issuer, params.resource]
        : issuer;

    const accessPayload: Record<string, unknown> = {
      iss: issuer,
      sub: params.sub,
      aud: audience,
      iat: nowSec,
      exp: nowSec + accessTtl,
      jti,
      org_id: params.client.organizationId,
      client_id: params.client.clientId,
      principal_type: params.principalType,
      service_role: params.client.serviceRole,
      scope: params.scopes.join(" "),
      ...(params.userId ? { uid: params.userId } : {}),
      ...(params.userEmail ? { email: params.userEmail } : {}),
      ...(params.userName ? { name: params.userName } : {}),
      ...(params.registeredDeviceId ? { device_id: params.registeredDeviceId } : {}),
      ...(params.client.locationId ? { location_id: params.client.locationId } : {}),
    };

    const accessToken = signJwt({
      payload: accessPayload,
      privateKeyPem: signingKey.privateKeyPem,
      kid: signingKey.kid,
      algorithm: signingKey.algorithm,
      typ: "at+jwt",
    });

    let refreshToken: string | undefined;
    if (params.issueRefreshToken && params.client.allowedGrantTypes.includes("refresh_token")) {
      const rawRefresh = `scace_rt_${generateRandomToken(36)}`;
      const refreshTtl =
        params.client.refreshTokenTtlSeconds || env.OAUTH_REFRESH_TOKEN_TTL_SECONDS;
      const familyId = params.existingFamilyId ?? `fam_${generateRandomToken(16)}`;
      await this.prismaService.raw.oAuthRefreshToken.create({
        data: {
          organizationId: params.client.organizationId,
          oauthClientId: params.client.id,
          userId: params.userId ?? null,
          registeredDeviceId: params.registeredDeviceId ?? null,
          familyId,
          tokenHash: sha256Hex(rawRefresh),
          scopes: params.scopes,
          expiresAt: new Date(Date.now() + refreshTtl * 1000),
        },
      });
      refreshToken = rawRefresh;
    }

    let idToken: string | undefined;
    if (params.principalType === "USER" && params.scopes.includes("openid")) {
      idToken = signJwt({
        payload: {
          iss: issuer,
          sub: params.sub,
          aud: params.client.clientId,
          iat: nowSec,
          exp: nowSec + accessTtl,
          org_id: params.client.organizationId,
          ...(params.scopes.includes("email") && params.userEmail
            ? { email: params.userEmail, email_verified: true }
            : {}),
          ...(params.scopes.includes("profile") && params.userName
            ? { name: params.userName }
            : {}),
        },
        privateKeyPem: signingKey.privateKeyPem,
        kid: signingKey.kid,
        algorithm: signingKey.algorithm,
        typ: "JWT",
      });
    }

    return {
      token_type: "Bearer",
      access_token: accessToken,
      expires_in: accessTtl,
      scope: params.scopes.join(" "),
      ...(refreshToken ? { refresh_token: refreshToken } : {}),
      ...(idToken ? { id_token: idToken } : {}),
      ...(params.registeredDeviceId ? { device_id: params.registeredDeviceId } : {}),
    };
  }

  private isAllowedFirstPartyPosRedirectUri(rawUri: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(rawUri);
    } catch {
      return false;
    }
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username ||
      parsed.password ||
      parsed.hash
    ) {
      return false;
    }
    const env = getEnv();
    if (parsed.origin === env.POS_APP_URL) {
      return true;
    }
    if (isOriginAllowedByTrustedEnv(parsed.origin, env)) {
      return true;
    }
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  }

  private isAllowedFirstPartyErpRedirectUri(rawUri: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(rawUri);
    } catch {
      return false;
    }
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username ||
      parsed.password ||
      parsed.hash
    ) {
      return false;
    }
    const env = getEnv();
    if (env.APP_URL && parsed.origin === env.APP_URL) {
      return true;
    }
    if (isOriginAllowedByTrustedEnv(parsed.origin, env)) {
      return true;
    }
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  }

  private isAllowedFirstPartyProductionRedirectUri(rawUri: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(rawUri);
    } catch {
      return false;
    }
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username ||
      parsed.password ||
      parsed.hash
    ) {
      return false;
    }
    const env = getEnv();
    if (env.PRODUCTION_APP_URL && parsed.origin === env.PRODUCTION_APP_URL) {
      return true;
    }
    if (isOriginAllowedByTrustedEnv(parsed.origin, env)) {
      return true;
    }
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  }

  private async ensureFirstPartyPosClient(
    organizationId: string,
    kind: "web" | "desktop",
    redirectUri?: string,
  ): Promise<ClientAuthResult["client"]> {
    const clientId = buildFirstPartyPosOrgClientId(organizationId, kind);
    const existing = await this.prismaService.raw.oAuthClient.findUnique({
      where: { clientId },
    });

    if (existing) {
      if (existing.status !== "ACTIVE") {
        this.oauthError(
          "unauthorized_client",
          "First-party POS OAuth2 client is inactive for this organization.",
        );
      }
      if (
        kind === "web" &&
        redirectUri &&
        !existing.redirectUris.includes(redirectUri)
      ) {
        return this.prismaService.raw.oAuthClient.update({
          where: { id: existing.id },
          data: {
            redirectUris: [...existing.redirectUris, redirectUri],
          },
        });
      }
      return existing;
    }

    try {
      return await this.prismaService.raw.oAuthClient.create({
        data: {
          organizationId,
          clientId,
          name: kind === "web" ? "Scace POS Web" : "Scace POS Desktop",
          description:
            kind === "web"
              ? "First-party Scace Web POS browser terminal"
              : "First-party Scace Desktop POS terminal",
          clientType: kind === "web" ? "PUBLIC_PKCE" : "DEVICE_TERMINAL",
          appCategory: "POS_TERMINAL",
          status: "ACTIVE",
          authMethods: ["none"],
          allowedGrantTypes:
            kind === "web"
              ? ["authorization_code", "refresh_token"]
              : ["urn:ietf:params:oauth:grant-type:device_code", "refresh_token"],
          redirectUris: kind === "web" && redirectUri ? [redirectUri] : [],
          allowedScopes: [...ALL_SUPPORTED_OAUTH_SCOPES],
          serviceRole: "member",
          isFirstParty: true,
          requireConsent: false,
        },
      });
    } catch {
      const raced = await this.prismaService.raw.oAuthClient.findUnique({
        where: { clientId },
      });
      if (raced && raced.status === "ACTIVE") {
        return raced;
      }
      this.oauthError(
        "unauthorized_client",
        "Unable to provision first-party POS OAuth2 client.",
      );
    }
  }

  private async ensureFirstPartyAndroidClient(
    organizationId: string,
    redirectUri?: string,
  ): Promise<ClientAuthResult["client"]> {
    const clientId = buildFirstPartyAndroidOrgClientId(organizationId);
    const existing = await this.prismaService.raw.oAuthClient.findUnique({
      where: { clientId },
    });

    if (existing) {
      if (existing.status !== "ACTIVE") {
        this.oauthError(
          "unauthorized_client",
          "First-party Android OAuth2 client is inactive for this organization.",
        );
      }
      if (redirectUri && !existing.redirectUris.includes(redirectUri)) {
        return this.prismaService.raw.oAuthClient.update({
          where: { id: existing.id },
          data: {
            redirectUris: [...existing.redirectUris, redirectUri],
          },
        });
      }
      return existing;
    }

    const defaultUris = ["scace://oauth/callback"];
    const initialUris =
      redirectUri && !defaultUris.includes(redirectUri)
        ? [...defaultUris, redirectUri]
        : defaultUris;

    try {
      return await this.prismaService.raw.oAuthClient.create({
        data: {
          organizationId,
          clientId,
          name: "Scace Android",
          description: "First-party Scace Android Workforce app",
          clientType: "PUBLIC_PKCE",
          appCategory: "ANDROID_MOBILE",
          status: "ACTIVE",
          authMethods: ["none"],
          allowedGrantTypes: ["authorization_code", "refresh_token"],
          redirectUris: initialUris,
          allowedScopes: [...ALL_SUPPORTED_OAUTH_SCOPES],
          serviceRole: "member",
          isFirstParty: true,
          requireConsent: false,
        },
      });
    } catch {
      const raced = await this.prismaService.raw.oAuthClient.findUnique({
        where: { clientId },
      });
      if (raced && raced.status === "ACTIVE") {
        return raced;
      }
      this.oauthError(
        "unauthorized_client",
        "Unable to provision first-party Android OAuth2 client.",
      );
    }
  }

  private async ensureFirstPartyErpClient(
    organizationId: string,
    redirectUri?: string,
  ): Promise<ClientAuthResult["client"]> {
    const clientId = buildFirstPartyErpOrgClientId(organizationId);
    const existing = await this.prismaService.raw.oAuthClient.findUnique({
      where: { clientId },
    });

    if (existing) {
      if (existing.status !== "ACTIVE") {
        this.oauthError(
          "unauthorized_client",
          "First-party Scace ERP OAuth2 client is inactive for this organization.",
        );
      }
      if (redirectUri && !existing.redirectUris.includes(redirectUri)) {
        return this.prismaService.raw.oAuthClient.update({
          where: { id: existing.id },
          data: {
            redirectUris: [...existing.redirectUris, redirectUri],
          },
        });
      }
      return existing;
    }

    try {
      return await this.prismaService.raw.oAuthClient.create({
        data: {
          organizationId,
          clientId,
          name: "Scace ERP",
          description: "First-party Scace Enterprise Resource Planning web application",
          clientType: "PUBLIC_PKCE",
          appCategory: "WEB_APP",
          status: "ACTIVE",
          authMethods: ["none"],
          allowedGrantTypes: ["authorization_code", "refresh_token"],
          redirectUris: redirectUri ? [redirectUri] : [],
          allowedScopes: [...ALL_SUPPORTED_OAUTH_SCOPES],
          serviceRole: "member",
          isFirstParty: true,
          requireConsent: false,
        },
      });
    } catch {
      const raced = await this.prismaService.raw.oAuthClient.findUnique({
        where: { clientId },
      });
      if (raced && raced.status === "ACTIVE") {
        return raced;
      }
      this.oauthError(
        "unauthorized_client",
        "Unable to provision first-party Scace ERP OAuth2 client.",
      );
    }
  }

  private async ensureFirstPartyProductionClient(
    organizationId: string,
    redirectUri?: string,
  ): Promise<ClientAuthResult["client"]> {
    const clientId = buildFirstPartyProductionOrgClientId(organizationId);
    const existing = await this.prismaService.raw.oAuthClient.findUnique({
      where: { clientId },
    });

    if (existing) {
      if (existing.status !== "ACTIVE") {
        this.oauthError(
          "unauthorized_client",
          "First-party Scace Production OAuth2 client is inactive for this organization.",
        );
      }
      if (redirectUri && !existing.redirectUris.includes(redirectUri)) {
        return this.prismaService.raw.oAuthClient.update({
          where: { id: existing.id },
          data: {
            redirectUris: [...existing.redirectUris, redirectUri],
          },
        });
      }
      return existing;
    }

    try {
      return await this.prismaService.raw.oAuthClient.create({
        data: {
          organizationId,
          clientId,
          name: "Scace Production Web",
          description: "First-party Scace Production web application",
          clientType: "PUBLIC_PKCE",
          appCategory: "PRODUCTION_SYSTEM",
          status: "ACTIVE",
          authMethods: ["none"],
          allowedGrantTypes: ["authorization_code", "refresh_token"],
          redirectUris: redirectUri ? [redirectUri] : [],
          allowedScopes: [...ALL_SUPPORTED_OAUTH_SCOPES],
          serviceRole: "member",
          isFirstParty: true,
          requireConsent: false,
        },
      });
    } catch {
      const raced = await this.prismaService.raw.oAuthClient.findUnique({
        where: { clientId },
      });
      if (raced && raced.status === "ACTIVE") {
        return raced;
      }
      this.oauthError(
        "unauthorized_client",
        "Unable to provision first-party Scace Production OAuth2 client.",
      );
    }
  }

  async previewAuthorizationRequest(
    actor: {
      userId: string;
      organizationId?: string | null;
      isServicePrincipal?: boolean;
    },
    input: {
      clientId: string;
      redirectUri: string;
      organizationId?: string;
      scope?: string;
      state?: string;
      resource?: string;
      codeChallenge?: string;
      codeChallengeMethod?: "S256";
    },
    issuerOverride?: string,
  ) {
    if (actor.isServicePrincipal) {
      throw new ForbiddenException(
        "Service principals cannot preview interactive PKCE consent flows.",
      );
    }

    this.validateResourceIndicator(input.resource, issuerOverride);

    const activeOrgId = actor.organizationId ?? null;

    if (
      input.clientId === FIRST_PARTY_POS_WEB_CLIENT_ID ||
      input.clientId === FIRST_PARTY_ANDROID_CLIENT_ID ||
      isFirstPartyErpClientId(input.clientId) ||
      isFirstPartyProductionWebClientId(input.clientId)
    ) {
      const isAndroidFirstParty = input.clientId === FIRST_PARTY_ANDROID_CLIENT_ID;
      const isErpFirstParty = isFirstPartyErpClientId(input.clientId);
      const isProductionFirstParty = isFirstPartyProductionWebClientId(input.clientId);
      if (isAndroidFirstParty) {
        if (!isAllowedFirstPartyAndroidRedirectUri(input.redirectUri)) {
          this.oauthError(
            "invalid_request",
            "redirect_uri is not allowed for Scace Android.",
          );
        }
      } else if (isErpFirstParty) {
        if (!this.isAllowedFirstPartyErpRedirectUri(input.redirectUri)) {
          this.oauthError(
            "invalid_request",
            "redirect_uri origin is not allowed for Scace ERP.",
          );
        }
      } else if (isProductionFirstParty) {
        if (!this.isAllowedFirstPartyProductionRedirectUri(input.redirectUri)) {
          this.oauthError(
            "invalid_request",
            "redirect_uri origin is not allowed for Scace Production.",
          );
        }
      } else if (!this.isAllowedFirstPartyPosRedirectUri(input.redirectUri)) {
        this.oauthError(
          "invalid_request",
          "redirect_uri origin is not allowed for Scace Web POS.",
        );
      }
      if (
        input.codeChallenge &&
        (input.codeChallengeMethod !== "S256" || input.codeChallenge.length < 43)
      ) {
        this.oauthError("invalid_request", "PKCE S256 code_challenge is required.");
      }

      const memberships = await this.prismaService.raw.member.findMany({
        where: { userId: actor.userId },
        include: {
          organization: {
            select: { id: true, name: true, slug: true },
          },
        },
        orderBy: { createdAt: "asc" },
      });
      if (memberships.length === 0) {
        this.oauthError(
          "access_denied",
          "Your account does not belong to any organization.",
        );
      }

      const requestedMembership = input.organizationId
        ? memberships.find((m) => m.organizationId === input.organizationId)
        : undefined;
      if (input.organizationId && !requestedMembership) {
        this.oauthError(
          "access_denied",
          "You are not a member of the requested organization.",
        );
      }

      const redirectTenantSlug =
        isErpFirstParty && !input.organizationId
          ? extractTenantAppSlugFromHost(input.redirectUri)
          : null;
      const redirectSlugMembership = redirectTenantSlug
        ? memberships.find(
            (m) => m.organization.slug.toLowerCase() === redirectTenantSlug.toLowerCase(),
          )
        : undefined;
      if (redirectTenantSlug && !redirectSlugMembership) {
        this.oauthError(
          "access_denied",
          "You are not a member of the requested organization.",
        );
      }

      const activeMembership =
        requestedMembership ??
        redirectSlugMembership ??
        (activeOrgId
          ? memberships.find((m) => m.organizationId === activeOrgId)
          : undefined) ??
        memberships[0]!;

      const client = isAndroidFirstParty
        ? await this.ensureFirstPartyAndroidClient(
            activeMembership.organizationId,
            input.redirectUri,
          )
        : isErpFirstParty
          ? await this.ensureFirstPartyErpClient(
              activeMembership.organizationId,
              input.redirectUri,
            )
          : isProductionFirstParty
            ? await this.ensureFirstPartyProductionClient(
                activeMembership.organizationId,
                input.redirectUri,
              )
            : await this.ensureFirstPartyPosClient(
                activeMembership.organizationId,
                "web",
                input.redirectUri,
              );
      const scopes = this.resolveRequestedScopes(input.scope, client.allowedScopes);

      return {
        client: {
          clientId: isAndroidFirstParty
            ? FIRST_PARTY_ANDROID_CLIENT_ID
            : isErpFirstParty
              ? FIRST_PARTY_ERP_CLIENT_ID
              : isProductionFirstParty
                ? FIRST_PARTY_PRODUCTION_WEB_CLIENT_ID
                : FIRST_PARTY_POS_WEB_CLIENT_ID,
          name: client.name,
          description: client.description,
          clientType: client.clientType,
          appCategory: client.appCategory,
          isFirstParty: client.isFirstParty,
          requireConsent: client.requireConsent,
        },
        organization: activeMembership.organization,
        organizations: memberships.map((m) => ({
          id: m.organization.id,
          name: m.organization.name,
          slug: m.organization.slug,
          role: m.role,
        })),
        activeOrganizationId: activeOrgId,
        requiresOrganizationSwitch: activeOrgId !== activeMembership.organizationId,
        redirectUri: input.redirectUri,
        state: input.state ?? null,
        scopes,
      };
    }

    if (isDynamicRegisteredClientId(input.clientId)) {
      const dcr = await this.getDynamicClientRecord(input.clientId);
      if (!dcr) {
        this.oauthError(
          "unauthorized_client",
          "Dynamically registered OAuth2 client not found or expired.",
        );
      }
      if (!this.matchesRegisteredRedirectUri(dcr.redirectUris, input.redirectUri)) {
        this.oauthError(
          "invalid_request",
          "redirect_uri is not registered for this client.",
        );
      }
      if (
        input.codeChallenge &&
        (input.codeChallengeMethod !== "S256" || input.codeChallenge.length < 43)
      ) {
        this.oauthError("invalid_request", "PKCE S256 code_challenge is required.");
      }

      const memberships = await this.prismaService.raw.member.findMany({
        where: { userId: actor.userId },
        include: {
          organization: {
            select: { id: true, name: true, slug: true },
          },
        },
        orderBy: { createdAt: "asc" },
      });
      if (memberships.length === 0) {
        this.oauthError(
          "access_denied",
          "Your account does not belong to any organization.",
        );
      }

      const requestedMembership = input.organizationId
        ? memberships.find((m) => m.organizationId === input.organizationId)
        : undefined;
      if (input.organizationId && !requestedMembership) {
        this.oauthError(
          "access_denied",
          "You are not a member of the requested organization.",
        );
      }

      const preferredMembership = dcr.preferredOrganizationId
        ? memberships.find((m) => m.organizationId === dcr.preferredOrganizationId)
        : undefined;
      const activeOrgMembership = activeOrgId
        ? memberships.find((m) => m.organizationId === activeOrgId)
        : undefined;
      const activeMembership =
        requestedMembership ??
        preferredMembership ??
        activeOrgMembership ??
        memberships[0]!;

      const client = await this.ensureDynamicOrgClient(
        dcr,
        activeMembership.organizationId,
        actor.userId,
      );
      const scopes = this.resolveRequestedScopes(input.scope, client.allowedScopes);

      return {
        client: {
          clientId: dcr.clientId,
          name: client.name,
          description: client.description,
          clientType: client.clientType,
          appCategory: client.appCategory,
          isFirstParty: client.isFirstParty,
          requireConsent: client.requireConsent,
        },
        organization: activeMembership.organization,
        organizations: memberships.map((m) => ({
          id: m.organization.id,
          name: m.organization.name,
          slug: m.organization.slug,
          role: m.role,
        })),
        activeOrganizationId: activeOrgId,
        requiresOrganizationSwitch: activeOrgId !== activeMembership.organizationId,
        redirectUri: input.redirectUri,
        state: input.state ?? null,
        scopes,
      };
    }

    const client = await this.prismaService.raw.oAuthClient.findUnique({
      where: { clientId: input.clientId },
    });
    if (!client || client.status !== "ACTIVE") {
      this.oauthError(
        "unauthorized_client",
        "OAuth2 client not found or inactive.",
      );
    }

    if (!activeOrgId || client.organizationId !== activeOrgId) {
      const membership = await this.prismaService.raw.member.findFirst({
        where: {
          organizationId: client.organizationId,
          userId: actor.userId,
        },
        select: { id: true, role: true },
      });
      if (!membership) {
        this.oauthError(
          "unauthorized_client",
          "OAuth2 client not found in your organizations.",
        );
      }
    }

    if (!client.allowedGrantTypes.includes("authorization_code")) {
      this.oauthError(
        "unauthorized_client",
        "authorization_code grant is not enabled for this client.",
      );
    }
    if (!this.matchesRegisteredRedirectUri(client.redirectUris, input.redirectUri)) {
      this.oauthError(
        "invalid_request",
        "redirect_uri is not registered for this client.",
      );
    }
    if (
      input.codeChallenge &&
      (input.codeChallengeMethod !== "S256" || input.codeChallenge.length < 43)
    ) {
      this.oauthError("invalid_request", "PKCE S256 code_challenge is required.");
    }

    const scopes = this.resolveRequestedScopes(input.scope, client.allowedScopes);
    const organization = await this.prismaService.raw.organization.findUnique({
      where: { id: client.organizationId },
      select: { id: true, name: true, slug: true },
    });

    return {
      client: {
        clientId: client.clientId,
        name: client.name,
        description: client.description,
        clientType: client.clientType,
        appCategory: client.appCategory,
        isFirstParty: client.isFirstParty,
        requireConsent: client.requireConsent,
      },
      organization: organization ?? {
        id: client.organizationId,
        name: client.organizationId,
        slug: "",
      },
      activeOrganizationId: activeOrgId,
      requiresOrganizationSwitch: activeOrgId !== client.organizationId,
      redirectUri: input.redirectUri,
      state: input.state ?? null,
      scopes,
    };
  }

  async authorizePkce(
    tenant: AuthenticatedOrganization,
    input: {
      clientId: string;
      redirectUri: string;
      scope?: string;
      state?: string;
      resource?: string;
      codeChallenge: string;
      codeChallengeMethod: "S256";
      nonce?: string;
      deviceIdentifier?: string;
      deviceName?: string;
      deviceOsVersion?: string;
      deviceAppVersion?: string;
    },
    issuerOverride?: string,
  ) {
    if (tenant.isServicePrincipal) {
      throw new ForbiddenException("Service principals cannot authorize interactive PKCE flows.");
    }

    this.validateResourceIndicator(input.resource, issuerOverride);

    let client: ClientAuthResult["client"] | null = null;
    if (input.clientId === FIRST_PARTY_POS_WEB_CLIENT_ID) {
      if (!this.isAllowedFirstPartyPosRedirectUri(input.redirectUri)) {
        this.oauthError(
          "invalid_request",
          "redirect_uri origin is not allowed for Scace Web POS.",
        );
      }
      client = await this.ensureFirstPartyPosClient(
        tenant.organizationId,
        "web",
        input.redirectUri,
      );
    } else if (input.clientId === FIRST_PARTY_ANDROID_CLIENT_ID) {
      if (!isAllowedFirstPartyAndroidRedirectUri(input.redirectUri)) {
        this.oauthError(
          "invalid_request",
          "redirect_uri is not allowed for Scace Android.",
        );
      }
      client = await this.ensureFirstPartyAndroidClient(
        tenant.organizationId,
        input.redirectUri,
      );
    } else if (isFirstPartyErpClientId(input.clientId)) {
      if (!this.isAllowedFirstPartyErpRedirectUri(input.redirectUri)) {
        this.oauthError(
          "invalid_request",
          "redirect_uri origin is not allowed for Scace ERP.",
        );
      }
      client = await this.ensureFirstPartyErpClient(
        tenant.organizationId,
        input.redirectUri,
      );
    } else if (isFirstPartyProductionWebClientId(input.clientId)) {
      if (!this.isAllowedFirstPartyProductionRedirectUri(input.redirectUri)) {
        this.oauthError(
          "invalid_request",
          "redirect_uri origin is not allowed for Scace Production.",
        );
      }
      client = await this.ensureFirstPartyProductionClient(
        tenant.organizationId,
        input.redirectUri,
      );
    } else if (isDynamicRegisteredClientId(input.clientId)) {
      const dcr = await this.getDynamicClientRecord(input.clientId);
      if (!dcr) {
        this.oauthError(
          "unauthorized_client",
          "Dynamically registered OAuth2 client not found or expired.",
        );
      }
      if (!this.matchesRegisteredRedirectUri(dcr.redirectUris, input.redirectUri)) {
        this.oauthError(
          "invalid_request",
          "redirect_uri is not registered for this client.",
        );
      }
      client = await this.ensureDynamicOrgClient(
        dcr,
        tenant.organizationId,
        tenant.userId,
      );
    } else {
      client = await this.prismaService.raw.oAuthClient.findUnique({
        where: { clientId: input.clientId },
      });
    }

    if (!client || client.status !== "ACTIVE" || client.organizationId !== tenant.organizationId) {
      this.oauthError("unauthorized_client", "OAuth2 client not found in the active organization.");
    }
    if (!client.allowedGrantTypes.includes("authorization_code")) {
      this.oauthError("unauthorized_client", "authorization_code grant is not enabled for this client.");
    }
    if (!this.matchesRegisteredRedirectUri(client.redirectUris, input.redirectUri)) {
      this.oauthError("invalid_request", "redirect_uri is not registered for this client.");
    }
    if (input.codeChallengeMethod !== "S256" || input.codeChallenge.length < 43) {
      this.oauthError("invalid_request", "PKCE S256 code_challenge is required.");
    }

    const scopes = this.resolveRequestedScopes(input.scope, client.allowedScopes);
    const rawCode = `scace_ac_${generateRandomToken(32)}`;

    await this.prismaService.raw.oAuthAuthorizationCode.create({
      data: {
        organizationId: client.organizationId,
        oauthClientId: client.id,
        userId: tenant.userId,
        codeHash: sha256Hex(rawCode),
        redirectUri: input.redirectUri,
        scopes,
        codeChallenge: input.codeChallenge,
        codeChallengeMethod: "S256",
        nonce: input.nonce ?? null,
        deviceIdentifier: input.deviceIdentifier ?? null,
        deviceName: input.deviceName ?? null,
        deviceOsVersion: input.deviceOsVersion ?? null,
        deviceAppVersion: input.deviceAppVersion ?? null,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });

    const issuer = resolveEffectiveIssuer(issuerOverride);
    const redirectUrl = new URL(input.redirectUri);
    redirectUrl.searchParams.set("code", rawCode);
    if (input.state) {
      redirectUrl.searchParams.set("state", input.state);
    }
    redirectUrl.searchParams.set("iss", issuer);

    await this.recordAudit({
      organizationId: tenant.organizationId,
      actorUserId: tenant.userId,
      action: "oauth.authorization_code.issued",
      resourceType: "OAuthClient",
      resourceId: client.id,
      metadata: {
        clientId: client.clientId,
        scopes,
        deviceIdentifier: input.deviceIdentifier ?? null,
      },
    });

    return {
      code: rawCode,
      state: input.state ?? null,
      iss: issuer,
      scopes,
      redirectTo: redirectUrl.toString(),
      expiresIn: 300,
    };
  }

  async requestDeviceCode(
    body: Record<string, unknown>,
    authorizationHeader?: string,
    clientIp?: string,
    issuerOverride?: string,
  ) {
    let client: ClientAuthResult["client"];
    const requestedClientId =
      typeof body.client_id === "string" ? body.client_id.trim() : "";

    if (!authorizationHeader && requestedClientId === FIRST_PARTY_POS_DESKTOP_CLIENT_ID) {
      const orgIdentifier =
        (typeof body.organization_id === "string" && body.organization_id.trim()) ||
        (typeof body.organization_slug === "string" && body.organization_slug.trim()) ||
        "";
      if (!orgIdentifier) {
        this.oauthError(
          "invalid_request",
          "organization_slug or organization_id is required when requesting a device code for scace_pos_desktop.",
        );
      }
      const org = await this.prismaService.raw.organization.findFirst({
        where: {
          OR: [{ id: orgIdentifier }, { slug: orgIdentifier.toLowerCase() }],
        },
        select: { id: true },
      });
      if (!org) {
        this.oauthError(
          "invalid_client",
          "Workspace organization was not found for device authorization.",
          "unauthorized",
        );
      }
      client = await this.ensureFirstPartyPosClient(org.id, "desktop");
    } else {
      const authResult = await this.authenticateClient(
        body,
        authorizationHeader,
        clientIp,
        issuerOverride,
      );
      client = authResult.client;
    }

    if (!client.allowedGrantTypes.includes("urn:ietf:params:oauth:grant-type:device_code")) {
      this.oauthError(
        "unauthorized_client",
        "RFC 8628 device authorization grant is not enabled for this client.",
      );
    }

    const scopes = this.resolveRequestedScopes(
      typeof body.scope === "string" ? body.scope : undefined,
      client.allowedScopes,
    );

    const rawDeviceCode = `scace_dc_${generateRandomToken(32)}`;
    const userCode = generateRfc8628UserCode();
    const expiresIn = 600;
    const interval = 5;

    const requestedType =
      typeof body.device_type === "string" &&
      ["ANDROID", "POS_TERMINAL", "PRODUCTION_KIOSK", "SCANNER", "SYSTEM_AGENT"].includes(
        body.device_type,
      )
        ? (body.device_type as
            | "ANDROID"
            | "POS_TERMINAL"
            | "PRODUCTION_KIOSK"
            | "SCANNER"
            | "SYSTEM_AGENT")
        : client.appCategory === "PRODUCTION_SYSTEM"
          ? "PRODUCTION_KIOSK"
          : "POS_TERMINAL";

    await this.prismaService.raw.oAuthDeviceCode.create({
      data: {
        organizationId: client.organizationId,
        oauthClientId: client.id,
        locationId: client.locationId,
        deviceCodeHash: sha256Hex(rawDeviceCode),
        userCode,
        scopes,
        status: "PENDING",
        deviceName:
          typeof body.device_name === "string" ? body.device_name.slice(0, 120) : client.name,
        deviceIdentifier:
          typeof body.device_identifier === "string"
            ? body.device_identifier.slice(0, 160)
            : `term_${generateRandomToken(8)}`,
        deviceType: requestedType,
        intervalSeconds: interval,
        expiresAt: new Date(Date.now() + expiresIn * 1000),
      },
    });

    const env = getEnv();
    const portalBase = (
      env.AUTH_PORTAL_URL ||
      env.APP_URL ||
      env.BETTER_AUTH_URL
    ).replace(/\/+$/, "");
    const verificationUri = `${portalBase}/oauth/device`;
    return {
      device_code: rawDeviceCode,
      user_code: userCode,
      verification_uri: verificationUri,
      verification_uri_complete: `${verificationUri}?user_code=${encodeURIComponent(userCode)}`,
      expires_in: expiresIn,
      interval,
    };
  }

  async verifyDeviceCode(
    tenant: AuthenticatedOrganization,
    input: {
      userCode: string;
      decision: "APPROVE" | "DENY";
      locationId?: string;
      deviceName?: string;
    },
  ) {
    const normalizedCode = input.userCode.trim().toUpperCase();
    const record = await this.prismaService.scoped.oAuthDeviceCode.findUnique({
      where: { userCode: normalizedCode },
      include: { oauthClient: true },
    });

    if (!record || record.organizationId !== tenant.organizationId) {
      throw new NotFoundException("Device pairing code not found.");
    }
    if (record.expiresAt.getTime() <= Date.now()) {
      await this.prismaService.scoped.oAuthDeviceCode.update({
        where: { id: record.id },
        data: { status: "EXPIRED" },
      });
      throw new BadRequestException("Device pairing code has expired.");
    }
    if (record.status !== "PENDING") {
      throw new BadRequestException(`Device pairing code is already ${record.status}.`);
    }

    if (input.locationId) {
      const loc = await this.prismaService.scoped.location.findUnique({
        where: { id: input.locationId },
        select: { id: true, organizationId: true },
      });
      if (!loc || loc.organizationId !== tenant.organizationId) {
        throw new BadRequestException("locationId does not belong to the active organization.");
      }
    }

    const now = new Date();
    if (input.decision === "DENY") {
      const denied = await this.prismaService.scoped.oAuthDeviceCode.update({
        where: { id: record.id },
        data: {
          status: "DENIED",
          deniedByUserId: tenant.userId,
          deniedAt: now,
        },
      });
      await this.recordAudit({
        organizationId: tenant.organizationId,
        actorUserId: tenant.userId,
        action: "oauth.device_code.denied",
        resourceType: "OAuthDeviceCode",
        resourceId: record.id,
        metadata: { userCode: normalizedCode, clientId: record.oauthClient.clientId },
      });
      return { id: denied.id, userCode: denied.userCode, status: denied.status };
    }

    const approved = await this.prismaService.scoped.oAuthDeviceCode.update({
      where: { id: record.id },
      data: {
        status: "APPROVED",
        approvedByUserId: tenant.userId,
        approvedAt: now,
        ...(input.locationId ? { locationId: input.locationId } : {}),
        ...(input.deviceName ? { deviceName: input.deviceName } : {}),
      },
    });

    await this.recordAudit({
      organizationId: tenant.organizationId,
      actorUserId: tenant.userId,
      action: "oauth.device_code.approved",
      resourceType: "OAuthDeviceCode",
      resourceId: record.id,
      metadata: {
        userCode: normalizedCode,
        clientId: record.oauthClient.clientId,
        locationId: approved.locationId,
        deviceName: approved.deviceName,
      },
    });

    return {
      id: approved.id,
      userCode: approved.userCode,
      status: approved.status,
      deviceType: approved.deviceType,
      deviceName: approved.deviceName,
      locationId: approved.locationId,
    };
  }

  private async upsertRegisteredDevice(params: {
    organizationId: string;
    oauthClientId: string;
    userId?: string | null;
    locationId?: string | null;
    deviceType: "ANDROID" | "POS_TERMINAL" | "PRODUCTION_KIOSK" | "SCANNER" | "SYSTEM_AGENT";
    deviceIdentifier: string;
    name: string;
    osVersion?: string | null;
    appVersion?: string | null;
    clientIp?: string;
  }) {
    const existing = await this.prismaService.raw.registeredDevice.findUnique({
      where: {
        organizationId_deviceIdentifier_deviceType: {
          organizationId: params.organizationId,
          deviceIdentifier: params.deviceIdentifier,
          deviceType: params.deviceType,
        },
      },
    });

    if (existing) {
      if (existing.status === "REVOKED" || existing.status === "SUSPENDED") {
        this.oauthError(
          "access_denied",
          `Device is ${existing.status.toLowerCase()} and cannot obtain tokens.`,
          "unauthorized",
        );
      }
      if (!matchesIpAllowlist(params.clientIp, existing.ipAllowlist)) {
        this.oauthError("access_denied", "Device IP is outside allowlist.", "unauthorized");
      }
      return this.prismaService.raw.registeredDevice.update({
        where: { id: existing.id },
        data: {
          oauthClientId: params.oauthClientId,
          ...(params.userId !== undefined ? { userId: params.userId } : {}),
          ...(params.locationId !== undefined ? { locationId: params.locationId } : {}),
          name: params.name,
          ...(params.osVersion ? { osVersion: params.osVersion } : {}),
          ...(params.appVersion ? { appVersion: params.appVersion } : {}),
          lastSeenAt: new Date(),
          lastIp: params.clientIp ?? existing.lastIp,
        },
      });
    }

    return this.prismaService.raw.registeredDevice.create({
      data: {
        organizationId: params.organizationId,
        oauthClientId: params.oauthClientId,
        userId: params.userId ?? null,
        locationId: params.locationId ?? null,
        deviceType: params.deviceType,
        deviceIdentifier: params.deviceIdentifier,
        name: params.name,
        osVersion: params.osVersion ?? null,
        appVersion: params.appVersion ?? null,
        status: "ACTIVE",
        trusted: true,
        lastSeenAt: new Date(),
        lastIp: params.clientIp ?? null,
      },
    });
  }

  private async resolveTokenExchangeClient(
    grantType: string,
    body: Record<string, unknown>,
    authorizationHeader?: string,
    clientIp?: string,
    issuerOverride?: string,
  ): Promise<ClientAuthResult> {
    const requestedClientId =
      typeof body.client_id === "string" ? body.client_id.trim() : "";

    if (
      !authorizationHeader &&
      (requestedClientId === FIRST_PARTY_POS_WEB_CLIENT_ID ||
        requestedClientId === FIRST_PARTY_POS_DESKTOP_CLIENT_ID ||
        requestedClientId === FIRST_PARTY_ANDROID_CLIENT_ID ||
        isFirstPartyErpClientId(requestedClientId) ||
        isFirstPartyProductionWebClientId(requestedClientId))
    ) {
      const expectedKind =
        requestedClientId === FIRST_PARTY_ANDROID_CLIENT_ID
          ? "android"
          : isFirstPartyErpClientId(requestedClientId)
            ? "erp"
            : isFirstPartyProductionWebClientId(requestedClientId)
              ? "production_web"
              : requestedClientId === FIRST_PARTY_POS_WEB_CLIENT_ID
                ? "web"
                : "desktop";

      if (
        (expectedKind === "web" ||
          expectedKind === "android" ||
          expectedKind === "erp" ||
          expectedKind === "production_web") &&
        grantType === "authorization_code"
      ) {
        const code = typeof body.code === "string" ? body.code : "";
        if (!code) {
          this.oauthError(
            "invalid_request",
            "code, redirect_uri, and code_verifier are required.",
          );
        }
        const authCode = await this.prismaService.raw.oAuthAuthorizationCode.findUnique({
          where: { codeHash: sha256Hex(code) },
          include: { oauthClient: true },
        });
        const expectedClientId = authCode?.oauthClient
          ? expectedKind === "android"
            ? buildFirstPartyAndroidOrgClientId(authCode.oauthClient.organizationId)
            : expectedKind === "erp"
              ? buildFirstPartyErpOrgClientId(authCode.oauthClient.organizationId)
              : expectedKind === "production_web"
                ? buildFirstPartyProductionOrgClientId(authCode.oauthClient.organizationId)
                : buildFirstPartyPosOrgClientId(authCode.oauthClient.organizationId, "web")
          : null;
        if (
          !authCode?.oauthClient ||
          authCode.oauthClient.status !== "ACTIVE" ||
          authCode.oauthClient.clientId !== expectedClientId
        ) {
          this.oauthError("invalid_grant", "Invalid, consumed, or expired authorization code.");
        }
        if (!matchesIpAllowlist(clientIp, authCode.oauthClient.ipAllowlist)) {
          this.oauthError("invalid_client", "Client IP is not in allowlist.", "unauthorized");
        }
        return { client: authCode.oauthClient, authMethod: "none" };
      }

      if (
        expectedKind === "desktop" &&
        grantType === "urn:ietf:params:oauth:grant-type:device_code"
      ) {
        const deviceCode = typeof body.device_code === "string" ? body.device_code : "";
        if (!deviceCode) {
          this.oauthError("invalid_request", "device_code is required.");
        }
        const deviceRecord = await this.prismaService.raw.oAuthDeviceCode.findUnique({
          where: { deviceCodeHash: sha256Hex(deviceCode) },
          include: { oauthClient: true },
        });
        if (
          !deviceRecord?.oauthClient ||
          deviceRecord.oauthClient.status !== "ACTIVE" ||
          deviceRecord.oauthClient.clientId !==
            buildFirstPartyPosOrgClientId(
              deviceRecord.oauthClient.organizationId,
              "desktop",
            )
        ) {
          this.oauthError("invalid_grant", "Unknown device_code.");
        }
        if (!matchesIpAllowlist(clientIp, deviceRecord.oauthClient.ipAllowlist)) {
          this.oauthError("invalid_client", "Client IP is not in allowlist.", "unauthorized");
        }
        return { client: deviceRecord.oauthClient, authMethod: "none" };
      }

      if (grantType === "refresh_token") {
        const rawRefresh =
          typeof body.refresh_token === "string" ? body.refresh_token : "";
        if (!rawRefresh) {
          this.oauthError("invalid_request", "refresh_token is required.");
        }
        const existingRefresh = await this.prismaService.raw.oAuthRefreshToken.findUnique({
          where: { tokenHash: sha256Hex(rawRefresh) },
          include: { oauthClient: true },
        });
        const expectedClientId = existingRefresh?.oauthClient
          ? expectedKind === "android"
            ? buildFirstPartyAndroidOrgClientId(
                existingRefresh.oauthClient.organizationId,
              )
            : expectedKind === "erp"
              ? buildFirstPartyErpOrgClientId(
                  existingRefresh.oauthClient.organizationId,
                )
              : expectedKind === "production_web"
                ? buildFirstPartyProductionOrgClientId(
                    existingRefresh.oauthClient.organizationId,
                  )
                : buildFirstPartyPosOrgClientId(
                    existingRefresh.oauthClient.organizationId,
                    expectedKind,
                  )
          : null;
        if (
          !existingRefresh?.oauthClient ||
          existingRefresh.oauthClient.status !== "ACTIVE" ||
          existingRefresh.oauthClient.clientId !== expectedClientId
        ) {
          this.oauthError("invalid_grant", "Invalid refresh_token.");
        }
        if (!matchesIpAllowlist(clientIp, existingRefresh.oauthClient.ipAllowlist)) {
          this.oauthError("invalid_client", "Client IP is not in allowlist.", "unauthorized");
        }
        return { client: existingRefresh.oauthClient, authMethod: "none" };
      }
    }

    const { basicClientId } = this.extractBasicClientCredentials(authorizationHeader);
    const effectiveRequestedClientId = (basicClientId ?? requestedClientId).trim();

    if (isDynamicRegisteredClientId(effectiveRequestedClientId)) {
      if (grantType === "authorization_code") {
        const code = typeof body.code === "string" ? body.code : "";
        if (!code) {
          this.oauthError(
            "invalid_request",
            "code, redirect_uri, and code_verifier are required.",
          );
        }
        const authCode = await this.prismaService.raw.oAuthAuthorizationCode.findUnique({
          where: { codeHash: sha256Hex(code) },
          include: { oauthClient: true },
        });
        if (
          !authCode?.oauthClient ||
          authCode.oauthClient.status !== "ACTIVE" ||
          authCode.oauthClient.clientId !==
            buildDynamicOrgClientId(
              effectiveRequestedClientId,
              authCode.oauthClient.organizationId,
            )
        ) {
          this.oauthError("invalid_grant", "Invalid, consumed, or expired authorization code.");
        }
        return this.verifyResolvedClientCredentials(
          authCode.oauthClient,
          body,
          authorizationHeader,
          clientIp,
        );
      }

      if (grantType === "refresh_token") {
        const rawRefresh =
          typeof body.refresh_token === "string" ? body.refresh_token : "";
        if (!rawRefresh) {
          this.oauthError("invalid_request", "refresh_token is required.");
        }
        const existingRefresh = await this.prismaService.raw.oAuthRefreshToken.findUnique({
          where: { tokenHash: sha256Hex(rawRefresh) },
          include: { oauthClient: true },
        });
        if (
          !existingRefresh?.oauthClient ||
          existingRefresh.oauthClient.status !== "ACTIVE" ||
          existingRefresh.oauthClient.clientId !==
            buildDynamicOrgClientId(
              effectiveRequestedClientId,
              existingRefresh.oauthClient.organizationId,
            )
        ) {
          this.oauthError("invalid_grant", "Invalid refresh_token.");
        }
        return this.verifyResolvedClientCredentials(
          existingRefresh.oauthClient,
          body,
          authorizationHeader,
          clientIp,
        );
      }

      this.oauthError(
        "unauthorized_client",
        `Grant type "${grantType}" is not enabled for dynamically registered clients.`,
      );
    }

    return this.authenticateClient(body, authorizationHeader, clientIp, issuerOverride);
  }

  async exchangeToken(
    body: Record<string, unknown>,
    authorizationHeader?: string,
    clientIp?: string,
    issuerOverride?: string,
  ) {
    const grantType = typeof body.grant_type === "string" ? body.grant_type : "";
    if (!grantType) {
      this.oauthError("invalid_request", "grant_type is required.");
    }

    const authResult = await this.resolveTokenExchangeClient(
      grantType,
      body,
      authorizationHeader,
      clientIp,
      issuerOverride,
    );
    const { client, authMethod } = authResult;

    if (!client.allowedGrantTypes.includes(grantType)) {
      this.oauthError(
        "unauthorized_client",
        `Grant type "${grantType}" is not enabled for this client.`,
      );
    }

    const validatedResource = this.validateResourceIndicator(body.resource, issuerOverride);

    if (grantType === "client_credentials") {
      if (authMethod === "none") {
        this.oauthError(
          "unauthorized_client",
          "client_credentials requires confidential client authentication.",
          "unauthorized",
        );
      }
      const scopes = this.resolveRequestedScopes(
        typeof body.scope === "string" ? body.scope : undefined,
        client.allowedScopes,
      );
      const tokens = await this.mintTokens({
        client,
        sub: `service:${client.clientId}`,
        principalType: "SERVICE_PRINCIPAL",
        scopes,
        resource: validatedResource,
        issueRefreshToken: false,
        issuerOverride,
      });

      await this.recordAudit({
        organizationId: client.organizationId,
        action: "oauth.token.client_credentials",
        resourceType: "OAuthClient",
        resourceId: client.id,
        metadata: { clientId: client.clientId, authMethod, scopes },
      });

      return tokens;
    }

    if (grantType === "authorization_code") {
      const code = typeof body.code === "string" ? body.code : "";
      const redirectUri = typeof body.redirect_uri === "string" ? body.redirect_uri : "";
      const codeVerifier = typeof body.code_verifier === "string" ? body.code_verifier : "";

      if (!code || !redirectUri || !codeVerifier) {
        this.oauthError(
          "invalid_request",
          "code, redirect_uri, and code_verifier are required.",
        );
      }

      const authCode = await this.prismaService.raw.oAuthAuthorizationCode.findUnique({
        where: { codeHash: sha256Hex(code) },
        include: {
          user: { select: { id: true, email: true, name: true, emailVerified: true } },
        },
      });

      if (
        !authCode ||
        authCode.oauthClientId !== client.id ||
        authCode.consumedAt != null ||
        authCode.expiresAt.getTime() <= Date.now()
      ) {
        this.oauthError("invalid_grant", "Invalid, consumed, or expired authorization code.");
      }

      if (!this.matchesRegisteredRedirectUri([authCode.redirectUri], redirectUri)) {
        this.oauthError("invalid_grant", "redirect_uri mismatch.");
      }

      if (!verifyPkceS256(codeVerifier, authCode.codeChallenge)) {
        this.oauthError("invalid_grant", "PKCE code_verifier verification failed.");
      }

      await this.prismaService.raw.oAuthAuthorizationCode.update({
        where: { id: authCode.id },
        data: { consumedAt: new Date() },
      });

      const deviceIdentifier =
        (typeof body.device_identifier === "string" && body.device_identifier.trim()) ||
        authCode.deviceIdentifier;

      let registeredDeviceId: string | null = null;
      if (deviceIdentifier || client.appCategory === "ANDROID_MOBILE") {
        const device = await this.upsertRegisteredDevice({
          organizationId: client.organizationId,
          oauthClientId: client.id,
          userId: authCode.userId,
          locationId: client.locationId,
          deviceType: client.appCategory === "ANDROID_MOBILE" ? "ANDROID" : "SCANNER",
          deviceIdentifier: deviceIdentifier || `android_${authCode.userId}`,
          name:
            (typeof body.device_name === "string" && body.device_name.trim()) ||
            authCode.deviceName ||
            `${authCode.user.name} Android Device`,
          osVersion:
            (typeof body.device_os_version === "string" && body.device_os_version.trim()) ||
            authCode.deviceOsVersion,
          appVersion:
            (typeof body.device_app_version === "string" && body.device_app_version.trim()) ||
            authCode.deviceAppVersion,
          clientIp,
        });
        registeredDeviceId = device.id;
      }

      const tokens = await this.mintTokens({
        client,
        sub: authCode.userId,
        principalType: "USER",
        userId: authCode.userId,
        userEmail: authCode.user.email,
        userName: authCode.user.name,
        scopes: authCode.scopes,
        resource: validatedResource,
        registeredDeviceId,
        issueRefreshToken: true,
        issuerOverride,
      });

      await this.recordAudit({
        organizationId: client.organizationId,
        actorUserId: authCode.userId,
        action: "oauth.token.authorization_code",
        resourceType: "OAuthClient",
        resourceId: client.id,
        metadata: {
          clientId: client.clientId,
          registeredDeviceId,
          scopes: authCode.scopes,
        },
      });

      return tokens;
    }

    if (grantType === "urn:ietf:params:oauth:grant-type:device_code") {
      const deviceCode = typeof body.device_code === "string" ? body.device_code : "";
      if (!deviceCode) {
        this.oauthError("invalid_request", "device_code is required.");
      }

      const record = await this.prismaService.raw.oAuthDeviceCode.findUnique({
        where: { deviceCodeHash: sha256Hex(deviceCode) },
      });
      if (!record || record.oauthClientId !== client.id) {
        this.oauthError("invalid_grant", "Unknown device_code.");
      }
      if (record.expiresAt.getTime() <= Date.now() || record.status === "EXPIRED") {
        this.oauthError("expired_token", "The device_code has expired.");
      }
      if (record.status === "DENIED") {
        this.oauthError("access_denied", "The device pairing request was denied.");
      }
      if (record.status === "CONSUMED" || record.consumedAt) {
        this.oauthError("invalid_grant", "The device_code has already been consumed.");
      }

      if (record.lastPolledAt) {
        const elapsedMs = Date.now() - record.lastPolledAt.getTime();
        if (elapsedMs < record.intervalSeconds * 1000) {
          await this.prismaService.raw.oAuthDeviceCode.update({
            where: { id: record.id },
            data: { lastPolledAt: new Date() },
          });
          this.oauthError("slow_down", "Polling too frequently; slow down.");
        }
      }

      await this.prismaService.raw.oAuthDeviceCode.update({
        where: { id: record.id },
        data: { lastPolledAt: new Date() },
      });

      if (record.status === "PENDING") {
        this.oauthError("authorization_pending", "Waiting for administrator approval.");
      }

      await this.prismaService.raw.oAuthDeviceCode.update({
        where: { id: record.id },
        data: { status: "CONSUMED", consumedAt: new Date() },
      });

      const device = await this.upsertRegisteredDevice({
        organizationId: client.organizationId,
        oauthClientId: client.id,
        userId: null,
        locationId: record.locationId ?? client.locationId,
        deviceType: record.deviceType,
        deviceIdentifier: record.deviceIdentifier || `device_${record.id}`,
        name: record.deviceName || client.name,
        clientIp,
      });

      const tokens = await this.mintTokens({
        client,
        sub: `device:${device.id}`,
        principalType: "DEVICE_TERMINAL",
        scopes: record.scopes,
        resource: validatedResource,
        registeredDeviceId: device.id,
        issueRefreshToken: true,
        issuerOverride,
      });

      await this.recordAudit({
        organizationId: client.organizationId,
        actorUserId: record.approvedByUserId,
        action: "oauth.token.device_code",
        resourceType: "RegisteredDevice",
        resourceId: device.id,
        metadata: {
          clientId: client.clientId,
          deviceType: device.deviceType,
          locationId: device.locationId,
          scopes: record.scopes,
        },
      });

      return tokens;
    }

    if (grantType === "refresh_token") {
      const rawRefresh = typeof body.refresh_token === "string" ? body.refresh_token : "";
      if (!rawRefresh) {
        this.oauthError("invalid_request", "refresh_token is required.");
      }

      const existingToken = await this.prismaService.raw.oAuthRefreshToken.findUnique({
        where: { tokenHash: sha256Hex(rawRefresh) },
        include: {
          user: { select: { id: true, email: true, name: true, emailVerified: true } },
          registeredDevice: true,
        },
      });

      if (!existingToken || existingToken.oauthClientId !== client.id) {
        this.oauthError("invalid_grant", "Invalid refresh_token.");
      }

      if (existingToken.revokedAt) {
        // Refresh token reuse detection: revoke the entire family
        await this.prismaService.raw.oAuthRefreshToken.updateMany({
          where: { familyId: existingToken.familyId, revokedAt: null },
          data: {
            revokedAt: new Date(),
            revocationReason: "refresh_token_reuse_detected",
          },
        });
        await this.recordAudit({
          organizationId: existingToken.organizationId,
          actorUserId: existingToken.userId,
          action: "oauth.refresh_token.reuse_detected",
          resourceType: "OAuthRefreshToken",
          resourceId: existingToken.id,
          metadata: { familyId: existingToken.familyId, clientId: client.clientId },
        });
        this.oauthError(
          "invalid_grant",
          "Refresh token reuse detected; token family revoked.",
          "unauthorized",
        );
      }

      if (existingToken.expiresAt.getTime() <= Date.now()) {
        this.oauthError("invalid_grant", "Refresh token has expired.");
      }

      if (
        existingToken.registeredDevice &&
        existingToken.registeredDevice.status !== "ACTIVE"
      ) {
        this.oauthError(
          "invalid_grant",
          `Associated device is ${existingToken.registeredDevice.status.toLowerCase()}.`,
          "unauthorized",
        );
      }

      await this.prismaService.raw.oAuthRefreshToken.update({
        where: { id: existingToken.id },
        data: {
          revokedAt: new Date(),
          revocationReason: "rotated",
        },
      });

      if (existingToken.registeredDeviceId) {
        void this.prismaService.raw.registeredDevice
          .update({
            where: { id: existingToken.registeredDeviceId },
            data: { lastSeenAt: new Date(), lastIp: clientIp ?? undefined },
          })
          .catch(() => undefined);
      }

      const principalType: "USER" | "DEVICE_TERMINAL" = existingToken.userId
        ? "USER"
        : "DEVICE_TERMINAL";
      const sub = existingToken.userId
        ? existingToken.userId
        : `device:${existingToken.registeredDeviceId ?? client.clientId}`;

      return this.mintTokens({
        client,
        sub,
        principalType,
        userId: existingToken.userId,
        userEmail: existingToken.user?.email ?? null,
        userName: existingToken.user?.name ?? null,
        scopes: existingToken.scopes,
        resource: validatedResource,
        registeredDeviceId: existingToken.registeredDeviceId,
        existingFamilyId: existingToken.familyId,
        issueRefreshToken: true,
        issuerOverride,
      });
    }

    this.oauthError("unsupported_grant_type", `Unsupported grant_type "${grantType}".`);
  }

  async verifyAccessToken(
    rawToken: string,
    clientIp?: string,
    issuerOverride?: string,
  ): Promise<VerifiedOAuthAccessToken | null> {
    const decoded = decodeJwt(rawToken);
    if (!decoded) {
      return null;
    }

    const env = getEnv();
    const effectiveIssuer = resolveEffectiveIssuer(issuerOverride);
    const allowedIssuers = new Set<string>([
      env.OAUTH_ISSUER_URL.replace(/\/+$/, ""),
      effectiveIssuer.replace(/\/+$/, ""),
      env.APP_URL.replace(/\/+$/, ""),
      env.BETTER_AUTH_URL.replace(/\/+$/, ""),
      "https://api.scace.io",
      "https://auth.scace.io",
      "https://app.scace.io",
      `https://${env.TENANT_APP_DOMAIN}`.replace(/\/+$/, ""),
    ]);

    const standardPorts = [3000, 3001, 4173, 5173, 1420, env.PORT].filter(Boolean);
    for (const port of standardPorts) {
      allowedIssuers.add(`http://localhost:${port}`);
      allowedIssuers.add(`http://127.0.0.1:${port}`);
    }
    allowedIssuers.add("http://localhost");
    allowedIssuers.add("http://127.0.0.1");

    const rawIss =
      typeof decoded.payload.iss === "string"
        ? decoded.payload.iss.replace(/\/+$/, "")
        : "";
    if (
      !rawIss ||
      (!allowedIssuers.has(rawIss) && !isOriginAllowedByTrustedEnv(rawIss, env))
    ) {
      this.logger.warn(`Rejected OAuth2 access token: issuer_mismatch (iss=${rawIss || "missing"}).`);
      return null;
    }

    const audClaim = decoded.payload.aud;
    const audList = Array.isArray(audClaim)
      ? audClaim
      : typeof audClaim === "string"
        ? [audClaim]
        : [];
    const isAudAllowed = audList.some((a) => {
      if (typeof a !== "string") return false;
      const cleanAud = a.replace(/\/+$/, "");
      if (allowedIssuers.has(cleanAud)) return true;
      if (isOriginAllowedByTrustedEnv(cleanAud, env)) return true;
      if (
        decoded.payload.client_id &&
        cleanAud === String(decoded.payload.client_id)
      ) {
        return true;
      }
      try {
        const parsedAud = new URL(cleanAud);
        if (allowedIssuers.has(parsedAud.origin)) return true;
        if (isOriginAllowedByTrustedEnv(parsedAud.origin, env)) return true;
      } catch {
        // ignore invalid URL format in individual audience entry
      }
      return false;
    });

    if (!isAudAllowed) {
      this.logger.warn("Rejected OAuth2 access token: audience_mismatch.");
      return null;
    }

    const kid = typeof decoded.header.kid === "string" ? decoded.header.kid : "";
    const jwks = await this.getJwks();
    const matchingKey =
      (kid ? jwks.keys.find((k) => k.kid === kid) : jwks.keys[0]) ?? null;
    if (!matchingKey) {
      this.logger.warn(`Rejected OAuth2 access token: kid_not_found (kid=${kid || "missing"}).`);
      return null;
    }
    if (!verifyJwtSignature(decoded, matchingKey)) {
      this.logger.warn(`Rejected OAuth2 access token: signature_invalid (kid=${kid || "missing"}).`);
      return null;
    }

    const exp = typeof decoded.payload.exp === "number" ? decoded.payload.exp : 0;
    const nbf = typeof decoded.payload.nbf === "number" ? decoded.payload.nbf : undefined;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!exp || exp <= nowSec) {
      return null;
    }
    if (nbf !== undefined && nbf > nowSec + 30) {
      return null;
    }

    const jti = typeof decoded.payload.jti === "string" ? decoded.payload.jti : "";
    if (jti && (await this.isTokenJtiRevoked(jti))) {
      return null;
    }

    const organizationId =
      typeof decoded.payload.org_id === "string" ? decoded.payload.org_id : "";
    const clientId =
      typeof decoded.payload.client_id === "string" ? decoded.payload.client_id : "";
    const sub = typeof decoded.payload.sub === "string" ? decoded.payload.sub : "";
    if (!organizationId || !clientId || !sub) {
      this.logger.warn("Rejected OAuth2 access token: missing_required_claims.");
      return null;
    }

    const client = await this.prismaService.raw.oAuthClient.findUnique({
      where: { clientId },
      select: {
        id: true,
        organizationId: true,
        status: true,
        serviceRole: true,
        ipAllowlist: true,
        locationId: true,
      },
    });
    if (!client || client.status !== "ACTIVE" || client.organizationId !== organizationId) {
      this.logger.warn(
        `Rejected OAuth2 access token: client_invalid_or_org_mismatch (clientId=${clientId}).`,
      );
      return null;
    }
    if (!matchesIpAllowlist(clientIp, client.ipAllowlist)) {
      this.logger.warn(
        `Rejected OAuth2 access token: ip_not_allowed (clientId=${clientId}).`,
      );
      return null;
    }

    const deviceId =
      typeof decoded.payload.device_id === "string" ? decoded.payload.device_id : null;
    let deviceLocationId: string | null = null;
    let deviceWorkCenterId: string | null = null;
    let deviceRequiresUserCheckIn: boolean | undefined;

    if (deviceId) {
      let cachedStatus: string | null = null;
      try {
        cachedStatus = await this.redisService.getJson<string>(`device:status:${deviceId}`);
      } catch {
        cachedStatus = null;
      }
      if (cachedStatus === "REVOKED" || cachedStatus === "SUSPENDED") {
        return null;
      }
      const device = await this.prismaService.raw.registeredDevice.findUnique({
        where: { id: deviceId },
        select: {
          status: true,
          ipAllowlist: true,
          organizationId: true,
          locationId: true,
          workCenterId: true,
          requireUserCheckIn: true,
        },
      });
      if (
        !device ||
        device.organizationId !== organizationId ||
        device.status !== "ACTIVE" ||
        !matchesIpAllowlist(clientIp, device.ipAllowlist)
      ) {
        return null;
      }
      deviceLocationId = device.locationId ?? null;
      deviceWorkCenterId = device.workCenterId ?? null;
      deviceRequiresUserCheckIn = device.requireUserCheckIn;
    }

    const principalType =
      decoded.payload.principal_type === "SERVICE_PRINCIPAL" ||
      decoded.payload.principal_type === "DEVICE_TERMINAL"
        ? decoded.payload.principal_type
        : "USER";

    const scopeStr = typeof decoded.payload.scope === "string" ? decoded.payload.scope : "";
    const scopes = normalizeScopesInput(scopeStr);

    return {
      jti,
      organizationId,
      oauthClientId: client.id,
      clientId,
      sub,
      userId:
        typeof decoded.payload.uid === "string"
          ? decoded.payload.uid
          : sub,
      userEmail: typeof decoded.payload.email === "string" ? decoded.payload.email : null,
      userName: typeof decoded.payload.name === "string" ? decoded.payload.name : null,
      principalType,
      serviceRole: client.serviceRole,
      scopes,
      deviceId,
      locationId: deviceLocationId ?? client.locationId,
      workCenterId: deviceWorkCenterId,
      requireUserCheckIn: deviceRequiresUserCheckIn,
      exp,
    };
  }

  async introspectToken(
    body: Record<string, unknown>,
    authorizationHeader?: string,
    clientIp?: string,
    issuerOverride?: string,
  ) {
    await this.authenticateClient(body, authorizationHeader, clientIp, issuerOverride);
    const token = typeof body.token === "string" ? body.token : "";
    if (!token) {
      return { active: false };
    }

    const verifiedJwt = await this.verifyAccessToken(token, clientIp, issuerOverride);
    if (verifiedJwt) {
      return {
        active: true,
        token_type: "Bearer",
        scope: verifiedJwt.scopes.join(" "),
        client_id: verifiedJwt.clientId,
        sub: verifiedJwt.sub,
        org_id: verifiedJwt.organizationId,
        principal_type: verifiedJwt.principalType,
        device_id: verifiedJwt.deviceId,
        location_id: verifiedJwt.locationId,
        exp: verifiedJwt.exp,
        jti: verifiedJwt.jti,
      };
    }

    const refresh = await this.prismaService.raw.oAuthRefreshToken.findUnique({
      where: { tokenHash: sha256Hex(token) },
      include: { oauthClient: { select: { clientId: true } } },
    });
    if (refresh && !refresh.revokedAt && refresh.expiresAt.getTime() > Date.now()) {
      return {
        active: true,
        token_type: "refresh_token",
        scope: refresh.scopes.join(" "),
        client_id: refresh.oauthClient.clientId,
        sub: refresh.userId ?? `device:${refresh.registeredDeviceId ?? refresh.oauthClient.clientId}`,
        org_id: refresh.organizationId,
        device_id: refresh.registeredDeviceId,
        exp: Math.floor(refresh.expiresAt.getTime() / 1000),
      };
    }

    return { active: false };
  }

  async revokeToken(
    body: Record<string, unknown>,
    authorizationHeader?: string,
    clientIp?: string,
    issuerOverride?: string,
  ) {
    const requestedClientId =
      typeof body.client_id === "string" ? body.client_id.trim() : "";
    const token = typeof body.token === "string" ? body.token : "";

    if (
      !authorizationHeader &&
      (requestedClientId === FIRST_PARTY_POS_WEB_CLIENT_ID ||
        requestedClientId === FIRST_PARTY_POS_DESKTOP_CLIENT_ID ||
        requestedClientId === FIRST_PARTY_ANDROID_CLIENT_ID ||
        isFirstPartyErpClientId(requestedClientId) ||
        isFirstPartyProductionWebClientId(requestedClientId))
    ) {
      if (!token) {
        return { revoked: true };
      }
      const expectedPrefix =
        requestedClientId === FIRST_PARTY_ANDROID_CLIENT_ID
          ? `${FIRST_PARTY_ANDROID_CLIENT_ID}_`
          : isFirstPartyErpClientId(requestedClientId)
            ? `${FIRST_PARTY_ERP_CLIENT_ID}_`
            : isFirstPartyProductionWebClientId(requestedClientId)
              ? `${FIRST_PARTY_PRODUCTION_WEB_CLIENT_ID}_`
              : requestedClientId === FIRST_PARTY_POS_WEB_CLIENT_ID
                ? `${FIRST_PARTY_POS_WEB_CLIENT_ID}_`
                : `${FIRST_PARTY_POS_DESKTOP_CLIENT_ID}_`;
      const decoded = decodeJwt(token);
      if (
        decoded &&
        typeof decoded.payload.jti === "string" &&
        typeof decoded.payload.exp === "number" &&
        typeof decoded.payload.client_id === "string" &&
        decoded.payload.client_id.startsWith(expectedPrefix)
      ) {
        const remaining = decoded.payload.exp - Math.floor(Date.now() / 1000);
        if (remaining > 0) {
          await this.markTokenJtiRevoked(decoded.payload.jti, remaining);
        }
        return { revoked: true };
      }

      const refresh = await this.prismaService.raw.oAuthRefreshToken.findUnique({
        where: { tokenHash: sha256Hex(token) },
        include: { oauthClient: { select: { clientId: true } } },
      });
      if (
        refresh &&
        refresh.oauthClient.clientId.startsWith(expectedPrefix) &&
        !refresh.revokedAt
      ) {
        await this.prismaService.raw.oAuthRefreshToken.updateMany({
          where: { familyId: refresh.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revocationReason: "revoked_by_client" },
        });
      }
      return { revoked: true };
    }

    const { basicClientId } = this.extractBasicClientCredentials(authorizationHeader);
    const effectiveClientId = (basicClientId ?? requestedClientId).trim();

    if (isDynamicRegisteredClientId(effectiveClientId)) {
      if (!token) {
        return { revoked: true };
      }
      const expectedPrefix = `${effectiveClientId}_`;
      const decoded = decodeJwt(token);
      if (
        decoded &&
        typeof decoded.payload.jti === "string" &&
        typeof decoded.payload.exp === "number" &&
        typeof decoded.payload.client_id === "string" &&
        decoded.payload.client_id.startsWith(expectedPrefix)
      ) {
        const boundClient = await this.prismaService.raw.oAuthClient.findUnique({
          where: { clientId: decoded.payload.client_id },
        });
        if (!boundClient || boundClient.status !== "ACTIVE") {
          this.oauthError("invalid_client", "Unknown or inactive OAuth2 client.", "unauthorized");
        }
        this.verifyResolvedClientCredentials(
          boundClient,
          body,
          authorizationHeader,
          clientIp,
        );
        const remaining = decoded.payload.exp - Math.floor(Date.now() / 1000);
        if (remaining > 0) {
          await this.markTokenJtiRevoked(decoded.payload.jti, remaining);
        }
        return { revoked: true };
      }

      const refresh = await this.prismaService.raw.oAuthRefreshToken.findUnique({
        where: { tokenHash: sha256Hex(token) },
        include: { oauthClient: true },
      });
      if (
        refresh?.oauthClient &&
        refresh.oauthClient.clientId.startsWith(expectedPrefix)
      ) {
        this.verifyResolvedClientCredentials(
          refresh.oauthClient,
          body,
          authorizationHeader,
          clientIp,
        );
        if (!refresh.revokedAt) {
          await this.prismaService.raw.oAuthRefreshToken.updateMany({
            where: { familyId: refresh.familyId, revokedAt: null },
            data: { revokedAt: new Date(), revocationReason: "revoked_by_client" },
          });
        }
      }
      return { revoked: true };
    }

    const authResult = await this.authenticateClient(
      body,
      authorizationHeader,
      clientIp,
      issuerOverride,
    );
    if (!token) {
      return { revoked: true };
    }

    const decoded = decodeJwt(token);
    if (decoded && typeof decoded.payload.jti === "string" && typeof decoded.payload.exp === "number") {
      if (decoded.payload.client_id === authResult.client.clientId) {
        const remaining = decoded.payload.exp - Math.floor(Date.now() / 1000);
        if (remaining > 0) {
          await this.markTokenJtiRevoked(decoded.payload.jti, remaining);
        }
      }
      return { revoked: true };
    }

    const refresh = await this.prismaService.raw.oAuthRefreshToken.findUnique({
      where: { tokenHash: sha256Hex(token) },
    });
    if (refresh && refresh.oauthClientId === authResult.client.id && !refresh.revokedAt) {
      await this.prismaService.raw.oAuthRefreshToken.updateMany({
        where: { familyId: refresh.familyId, revokedAt: null },
        data: { revokedAt: new Date(), revocationReason: "revoked_by_client" },
      });
    }

    return { revoked: true };
  }
}
