# OAuth2 Clients API Reference

> Scace REST API namespace `sdk.auth.oauthClients` (Identity & Access) — 8 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.auth.oauthClients`
- HTML URL: https://docs.scace.io/api/auth-oauthClients
- Markdown URL: https://docs.scace.io/api/auth-oauthClients.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/oauth-clients` | `sdk.auth.oauthClients.create` | organization |
| GET | `/api/v1/auth/oauth-clients` | `sdk.auth.oauthClients.list` | organization |
| GET | `/api/v1/auth/oauth-clients/:idOrClientId` | `sdk.auth.oauthClients.get` | organization |
| PATCH | `/api/v1/auth/oauth-clients/:idOrClientId` | `sdk.auth.oauthClients.update` | organization |
| POST | `/api/v1/auth/oauth-clients/:idOrClientId/rotate-secret` | `sdk.auth.oauthClients.rotateSecret` | organization |
| POST | `/api/v1/auth/oauth-clients/:idOrClientId/keys` | `sdk.auth.oauthClients.addPublicKey` | organization |
| GET | `/api/v1/auth/oauth-clients/:idOrClientId/keys` | `sdk.auth.oauthClients.listPublicKeys` | organization |
| DELETE | `/api/v1/auth/oauth-clients/:idOrClientId/keys/:keyId` | `sdk.auth.oauthClients.revokePublicKey` | organization |

## POST /api/v1/auth/oauth-clients

### Create

- SDK Method: `sdk.auth.oauthClients.create`
- Auth Mode: `organization`
- Required Permissions: `oauthClient:[create]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `description` | `string` | no | - |
| `clientType` | `"CONFIDENTIAL" \| "DEVICE_TERMINAL" \| "M2M_SERVICE" \| "PUBLIC_PKCE"` | yes | enum: CONFIDENTIAL, DEVICE_TERMINAL, M2M_SERVICE, PUBLIC_PKCE |
| `appCategory` | `"ANDROID_MOBILE" \| "ERP_INTEGRATION" \| "OTHER" \| "POS_TERMINAL" \| "PRODUCTION_SYSTEM" \| "WEB_APP"` | no | enum: ANDROID_MOBILE, ERP_INTEGRATION, OTHER, POS_TERMINAL, PRODUCTION_SYSTEM, WEB_APP |
| `authMethods` | `("client_secret_basic" \| "client_secret_post" \| "none" \| "private_key_jwt")[]` | no | - |
| `allowedGrantTypes` | `("authorization_code" \| "client_credentials" \| "refresh_token" \| "urn:ietf:params:oauth:grant-type:device_code")[]` | no | - |
| `redirectUris` | `string[]` | no | - |
| `allowedScopes` | `string[]` | yes | - |
| `serviceRole` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | no | enum: admin, manager, member, owner, viewer |
| `locationId` | `string` | no | - |
| `ipAllowlist` | `string[]` | no | - |
| `jwksUri` | `string` | no | - |
| `isFirstParty` | `boolean` | no | - |
| `requireConsent` | `boolean` | no | - |
| `accessTokenTtlSeconds` | `number` | no | - |
| `refreshTokenTtlSeconds` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `clientSecret` | `string` | no | - |
| `warning` | `string` | no | - |
| `accessTokenTtlSeconds` | `number` | yes | - |
| `allowedGrantTypes` | `string[]` | yes | - |
| `allowedScopes` | `string[]` | yes | - |
| `appCategory` | `"ANDROID_MOBILE" \| "ERP_INTEGRATION" \| "OTHER" \| "POS_TERMINAL" \| "PRODUCTION_SYSTEM" \| "WEB_APP"` | yes | enum: ANDROID_MOBILE, ERP_INTEGRATION, OTHER, POS_TERMINAL, PRODUCTION_SYSTEM, WEB_APP |
| `authMethods` | `string[]` | yes | - |
| `clientId` | `string` | yes | - |
| `clientSecretLast4` | `string` | yes | nullable |
| `clientType` | `"CONFIDENTIAL" \| "DEVICE_TERMINAL" \| "M2M_SERVICE" \| "PUBLIC_PKCE"` | yes | enum: CONFIDENTIAL, DEVICE_TERMINAL, M2M_SERVICE, PUBLIC_PKCE |
| `createdAt` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `ipAllowlist` | `string[]` | yes | - |
| `isFirstParty` | `boolean` | yes | - |
| `jwksUri` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `name` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `redirectUris` | `string[]` | yes | - |
| `refreshTokenTtlSeconds` | `number` | yes | - |
| `requireConsent` | `boolean` | yes | - |
| `serviceRole` | `string` | yes | - |
| `status` | `"ACTIVE" \| "REVOKED" \| "SUSPENDED"` | yes | enum: ACTIVE, REVOKED, SUSPENDED |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauthClients.create({
  "name": "Acme Operations",
  "description": "string",
  "clientType": "CONFIDENTIAL",
  "appCategory": "ANDROID_MOBILE",
  "authMethods": [
    "client_secret_basic"
  ],
  "allowedScopes": [
    "string"
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/oauth-clients" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "clientType": "CONFIDENTIAL",
  "appCategory": "ANDROID_MOBILE",
  "authMethods": [
    "client_secret_basic"
  ],
  "allowedScopes": [
    "string"
  ]
}'
```

## GET /api/v1/auth/oauth-clients

### List

- SDK Method: `sdk.auth.oauthClients.list`
- Auth Mode: `organization`
- Required Permissions: `oauthClient:[read]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `appCategory` | `"ANDROID_MOBILE" \| "ERP_INTEGRATION" \| "OTHER" \| "POS_TERMINAL" \| "PRODUCTION_SYSTEM" \| "WEB_APP"` | no | enum: ANDROID_MOBILE, ERP_INTEGRATION, OTHER, POS_TERMINAL, PRODUCTION_SYSTEM, WEB_APP |
| `status` | `"ACTIVE" \| "REVOKED" \| "SUSPENDED"` | no | enum: ACTIVE, REVOKED, SUSPENDED |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ _count: { keys: number; registeredDevices: number; }; accessTokenTtlSeconds: number; allowedGrantTypes: string[]; allowedScopes: strin...` | yes | - |
| `items._count` | `{ keys: number; registeredDevices: number; }` | yes | - |
| `items._count.keys` | `number` | yes | - |
| `items._count.registeredDevices` | `number` | yes | - |
| `items.accessTokenTtlSeconds` | `number` | yes | - |
| `items.allowedGrantTypes` | `string[]` | yes | - |
| `items.allowedScopes` | `string[]` | yes | - |
| `items.appCategory` | `"ANDROID_MOBILE" \| "ERP_INTEGRATION" \| "OTHER" \| "POS_TERMINAL" \| "PRODUCTION_SYSTEM" \| "WEB_APP"` | yes | enum: ANDROID_MOBILE, ERP_INTEGRATION, OTHER, POS_TERMINAL, PRODUCTION_SYSTEM, WEB_APP |
| `items.authMethods` | `string[]` | yes | - |
| `items.clientId` | `string` | yes | - |
| `items.clientSecretLast4` | `string` | yes | nullable |
| `items.clientType` | `"CONFIDENTIAL" \| "DEVICE_TERMINAL" \| "M2M_SERVICE" \| "PUBLIC_PKCE"` | yes | enum: CONFIDENTIAL, DEVICE_TERMINAL, M2M_SERVICE, PUBLIC_PKCE |
| `items.createdAt` | `string` | yes | - |
| `items.description` | `string` | yes | nullable |
| `items.id` | `string` | yes | - |
| `items.ipAllowlist` | `string[]` | yes | - |
| `items.isFirstParty` | `boolean` | yes | - |
| `items.jwksUri` | `string` | yes | nullable |
| `items.locationId` | `string` | yes | nullable |
| `items.name` | `string` | yes | - |
| `items.redirectUris` | `string[]` | yes | - |
| `items.refreshTokenTtlSeconds` | `number` | yes | - |
| `items.requireConsent` | `boolean` | yes | - |
| `items.serviceRole` | `string` | yes | - |
| `items.status` | `"ACTIVE" \| "REVOKED" \| "SUSPENDED"` | yes | enum: ACTIVE, REVOKED, SUSPENDED |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauthClients.list({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/oauth-clients" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/auth/oauth-clients/:idOrClientId

### Get

- SDK Method: `sdk.auth.oauthClients.get`
- Auth Mode: `organization`
- Required Permissions: `oauthClient:[read]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `idOrClientId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `clientId` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `clientType` | `"CONFIDENTIAL" \| "DEVICE_TERMINAL" \| "M2M_SERVICE" \| "PUBLIC_PKCE"` | yes | enum: CONFIDENTIAL, DEVICE_TERMINAL, M2M_SERVICE, PUBLIC_PKCE |
| `appCategory` | `"ANDROID_MOBILE" \| "ERP_INTEGRATION" \| "OTHER" \| "POS_TERMINAL" \| "PRODUCTION_SYSTEM" \| "WEB_APP"` | yes | enum: ANDROID_MOBILE, ERP_INTEGRATION, OTHER, POS_TERMINAL, PRODUCTION_SYSTEM, WEB_APP |
| `status` | `"ACTIVE" \| "REVOKED" \| "SUSPENDED"` | yes | enum: ACTIVE, REVOKED, SUSPENDED |
| `clientSecretLast4` | `string` | yes | nullable |
| `authMethods` | `string[]` | yes | - |
| `allowedGrantTypes` | `string[]` | yes | - |
| `redirectUris` | `string[]` | yes | - |
| `allowedScopes` | `string[]` | yes | - |
| `serviceRole` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `ipAllowlist` | `string[]` | yes | - |
| `jwksUri` | `string` | yes | nullable |
| `isFirstParty` | `boolean` | yes | - |
| `requireConsent` | `boolean` | yes | - |
| `accessTokenTtlSeconds` | `number` | yes | - |
| `refreshTokenTtlSeconds` | `number` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `revokedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `keys` | `({ algorithm: "EDDSA" \| "ES256" \| "RS256"; createdAt: string; expiresAt: null \| string; id: string; isActive: boolean; kid: string; name:...` | yes | - |
| `keys.algorithm` | `"EDDSA" \| "ES256" \| "RS256"` | yes | enum: EDDSA, ES256, RS256 |
| `keys.createdAt` | `string` | yes | - |
| `keys.expiresAt` | `string` | yes | nullable |
| `keys.id` | `string` | yes | - |
| `keys.isActive` | `boolean` | yes | - |
| `keys.kid` | `string` | yes | - |
| `keys.name` | `string` | yes | - |
| `keys.publicJwk` | `JsonValue` | yes | - |
| `keys.revokedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauthClients.get("idOrClientId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/oauth-clients/{idOrClientId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/auth/oauth-clients/:idOrClientId

### Update

- SDK Method: `sdk.auth.oauthClients.update`
- Auth Mode: `organization`
- Required Permissions: `oauthClient:[update]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `idOrClientId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `status` | `"ACTIVE" \| "REVOKED" \| "SUSPENDED"` | no | enum: ACTIVE, REVOKED, SUSPENDED |
| `authMethods` | `("client_secret_basic" \| "client_secret_post" \| "none" \| "private_key_jwt")[]` | no | - |
| `allowedGrantTypes` | `("authorization_code" \| "client_credentials" \| "refresh_token" \| "urn:ietf:params:oauth:grant-type:device_code")[]` | no | - |
| `redirectUris` | `string[]` | no | - |
| `allowedScopes` | `string[]` | no | - |
| `serviceRole` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | no | enum: admin, manager, member, owner, viewer |
| `locationId` | `string` | no | nullable |
| `ipAllowlist` | `string[]` | no | - |
| `jwksUri` | `string` | no | nullable |
| `isFirstParty` | `boolean` | no | - |
| `requireConsent` | `boolean` | no | - |
| `accessTokenTtlSeconds` | `number` | no | - |
| `refreshTokenTtlSeconds` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `accessTokenTtlSeconds` | `number` | yes | - |
| `allowedGrantTypes` | `string[]` | yes | - |
| `allowedScopes` | `string[]` | yes | - |
| `appCategory` | `"ANDROID_MOBILE" \| "ERP_INTEGRATION" \| "OTHER" \| "POS_TERMINAL" \| "PRODUCTION_SYSTEM" \| "WEB_APP"` | yes | enum: ANDROID_MOBILE, ERP_INTEGRATION, OTHER, POS_TERMINAL, PRODUCTION_SYSTEM, WEB_APP |
| `authMethods` | `string[]` | yes | - |
| `clientId` | `string` | yes | - |
| `clientSecretLast4` | `string` | yes | nullable |
| `clientType` | `"CONFIDENTIAL" \| "DEVICE_TERMINAL" \| "M2M_SERVICE" \| "PUBLIC_PKCE"` | yes | enum: CONFIDENTIAL, DEVICE_TERMINAL, M2M_SERVICE, PUBLIC_PKCE |
| `description` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `ipAllowlist` | `string[]` | yes | - |
| `isFirstParty` | `boolean` | yes | - |
| `jwksUri` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `name` | `string` | yes | - |
| `redirectUris` | `string[]` | yes | - |
| `refreshTokenTtlSeconds` | `number` | yes | - |
| `requireConsent` | `boolean` | yes | - |
| `serviceRole` | `string` | yes | - |
| `status` | `"ACTIVE" \| "REVOKED" \| "SUSPENDED"` | yes | enum: ACTIVE, REVOKED, SUSPENDED |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauthClients.update("idOrClientId", {
  "name": "Acme Operations",
  "description": "string",
  "status": "ACTIVE",
  "authMethods": [
    "client_secret_basic"
  ],
  "allowedGrantTypes": [
    "authorization_code"
  ]
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/auth/oauth-clients/{idOrClientId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "status": "ACTIVE",
  "authMethods": [
    "client_secret_basic"
  ],
  "allowedGrantTypes": [
    "authorization_code"
  ]
}'
```

## POST /api/v1/auth/oauth-clients/:idOrClientId/rotate-secret

### Rotate Secret

- SDK Method: `sdk.auth.oauthClients.rotateSecret`
- Auth Mode: `organization`
- Required Permissions: `oauthClient:[update]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `idOrClientId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `clientSecret` | `string` | yes | - |
| `warning` | `string` | yes | - |
| `clientId` | `string` | yes | - |
| `clientSecretLast4` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `name` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauthClients.rotateSecret("idOrClientId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/oauth-clients/{idOrClientId}/rotate-secret" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/auth/oauth-clients/:idOrClientId/keys

### Add Public Key

- SDK Method: `sdk.auth.oauthClients.addPublicKey`
- Auth Mode: `organization`
- Required Permissions: `oauthClient:[manageKeys]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `idOrClientId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |
| `kid` | `string` | no | - |
| `algorithm` | `"EDDSA" \| "ES256" \| "RS256"` | no | enum: EDDSA, ES256, RS256 |
| `publicKeyPem` | `string` | no | - |
| `publicJwk` | `Record<string, unknown>` | no | - |
| `expiresAt` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `algorithm` | `"EDDSA" \| "ES256" \| "RS256"` | yes | enum: EDDSA, ES256, RS256 |
| `createdAt` | `string` | yes | - |
| `expiresAt` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `isActive` | `boolean` | yes | - |
| `kid` | `string` | yes | - |
| `name` | `string` | yes | - |
| `publicJwk` | `JsonValue` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauthClients.addPublicKey("idOrClientId", {
  "name": "Acme Operations",
  "kid": "k_01J9XYZ",
  "algorithm": "EDDSA",
  "publicKeyPem": "string",
  "publicJwk": {}
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/oauth-clients/{idOrClientId}/keys" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "kid": "k_01J9XYZ",
  "algorithm": "EDDSA",
  "publicKeyPem": "string",
  "publicJwk": {}
}'
```

## GET /api/v1/auth/oauth-clients/:idOrClientId/keys

### List Public Keys

- SDK Method: `sdk.auth.oauthClients.listPublicKeys`
- Auth Mode: `organization`
- Required Permissions: `oauthClient:[read]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `idOrClientId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ algorithm: "EDDSA" \| "ES256" \| "RS256"; createdAt: string; expiresAt: null \| string; id: string; isActive: boolean; kid: string; name:...` | yes | - |
| `items.algorithm` | `"EDDSA" \| "ES256" \| "RS256"` | yes | enum: EDDSA, ES256, RS256 |
| `items.createdAt` | `string` | yes | - |
| `items.expiresAt` | `string` | yes | nullable |
| `items.id` | `string` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.kid` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.publicJwk` | `JsonValue` | yes | - |
| `items.revokedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauthClients.listPublicKeys("idOrClientId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/oauth-clients/{idOrClientId}/keys" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /api/v1/auth/oauth-clients/:idOrClientId/keys/:keyId

### Revoke Public Key

- SDK Method: `sdk.auth.oauthClients.revokePublicKey`
- Auth Mode: `organization`
- Required Permissions: `oauthClient:[manageKeys]`
- Controller: `OAuthClientsController` (`apps/api/src/auth/oauth-clients.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `idOrClientId` | `string` |
| `keyId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `kid` | `string` | yes | - |
| `revoked` | `boolean` | yes | - |
| `revokedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauthClients.revokePublicKey("idOrClientId", "keyId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/auth/oauth-clients/{idOrClientId}/keys/{keyId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
