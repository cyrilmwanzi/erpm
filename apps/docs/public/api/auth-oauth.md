# OAuth2 & OIDC Provider API Reference

> Scace REST API namespace `sdk.auth.oauth` (Identity & Access) — 14 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.auth.oauth`
- HTML URL: https://docs.scace.io/api/auth-oauth
- Markdown URL: https://docs.scace.io/api/auth-oauth.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/.well-known/openid-configuration` | `sdk.auth.oauth.getOpenIdConfig` | public |
| GET | `/.well-known/oauth-authorization-server` | `sdk.auth.oauth.getOAuthServerMetadata` | public |
| GET | `/.well-known/oauth-protected-resource` | `sdk.auth.oauth.getProtectedResourceMetadata` | public |
| GET | `/.well-known/oauth-protected-resource/*` | `sdk.auth.oauth.getSubpathProtectedResourceMetadata` | public |
| GET | `/.well-known/jwks.json` | `sdk.auth.oauth.getJwks` | public |
| POST | `/api/v1/oauth/register` | `sdk.auth.oauth.registerDynamicClient` | public |
| GET | `/api/v1/oauth/authorize/preview` | `sdk.auth.oauth.authorizePreview` | authenticated |
| GET | `/api/v1/oauth/authorize` | `sdk.auth.oauth.authorizeGet` | public |
| POST | `/api/v1/oauth/authorize` | `sdk.auth.oauth.authorizePost` | organization |
| POST | `/api/v1/oauth/device/code` | `sdk.auth.oauth.requestDeviceCode` | public |
| POST | `/api/v1/oauth/device/verify` | `sdk.auth.oauth.verifyDeviceCode` | organization |
| POST | `/api/v1/oauth/token` | `sdk.auth.oauth.exchangeToken` | public |
| POST | `/api/v1/oauth/introspect` | `sdk.auth.oauth.introspectToken` | public |
| POST | `/api/v1/oauth/revoke` | `sdk.auth.oauth.revokeToken` | public |

## GET /.well-known/openid-configuration

### Get Open Id Config

- SDK Method: `sdk.auth.oauth.getOpenIdConfig`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `issuer` | `string` | yes | - |
| `authorization_endpoint` | `string` | yes | - |
| `token_endpoint` | `string` | yes | - |
| `registration_endpoint` | `string` | yes | - |
| `device_authorization_endpoint` | `string` | yes | - |
| `introspection_endpoint` | `string` | yes | - |
| `revocation_endpoint` | `string` | yes | - |
| `userinfo_endpoint` | `string` | yes | - |
| `jwks_uri` | `string` | yes | - |
| `response_types_supported` | `string[]` | yes | - |
| `grant_types_supported` | `string[]` | yes | - |
| `subject_types_supported` | `string[]` | yes | - |
| `id_token_signing_alg_values_supported` | `string[]` | yes | - |
| `token_endpoint_auth_methods_supported` | `string[]` | yes | - |
| `token_endpoint_auth_signing_alg_values_supported` | `string[]` | yes | - |
| `code_challenge_methods_supported` | `string[]` | yes | - |
| `authorization_response_iss_parameter_supported` | `boolean` | yes | - |
| `resource_indicators_supported` | `boolean` | yes | - |
| `scopes_supported` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.getOpenIdConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/.well-known/openid-configuration"
```

## GET /.well-known/oauth-authorization-server

### Get OAuth Server Metadata

- SDK Method: `sdk.auth.oauth.getOAuthServerMetadata`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `issuer` | `string` | yes | - |
| `authorization_endpoint` | `string` | yes | - |
| `token_endpoint` | `string` | yes | - |
| `registration_endpoint` | `string` | yes | - |
| `device_authorization_endpoint` | `string` | yes | - |
| `introspection_endpoint` | `string` | yes | - |
| `revocation_endpoint` | `string` | yes | - |
| `userinfo_endpoint` | `string` | yes | - |
| `jwks_uri` | `string` | yes | - |
| `response_types_supported` | `string[]` | yes | - |
| `grant_types_supported` | `string[]` | yes | - |
| `subject_types_supported` | `string[]` | yes | - |
| `id_token_signing_alg_values_supported` | `string[]` | yes | - |
| `token_endpoint_auth_methods_supported` | `string[]` | yes | - |
| `token_endpoint_auth_signing_alg_values_supported` | `string[]` | yes | - |
| `code_challenge_methods_supported` | `string[]` | yes | - |
| `authorization_response_iss_parameter_supported` | `boolean` | yes | - |
| `resource_indicators_supported` | `boolean` | yes | - |
| `scopes_supported` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.getOAuthServerMetadata();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/.well-known/oauth-authorization-server"
```

## GET /.well-known/oauth-protected-resource

### Get Protected Resource Metadata

- SDK Method: `sdk.auth.oauth.getProtectedResourceMetadata`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `resource` | `string` | yes | - |
| `authorization_servers` | `string[]` | yes | - |
| `jwks_uri` | `string` | yes | - |
| `scopes_supported` | `string[]` | yes | - |
| `bearer_methods_supported` | `string[]` | yes | - |
| `resource_name` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.getProtectedResourceMetadata();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/.well-known/oauth-protected-resource"
```

## GET /.well-known/oauth-protected-resource/*

### Get Subpath Protected Resource Metadata

- SDK Method: `sdk.auth.oauth.getSubpathProtectedResourceMetadata`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `resource` | `string` | yes | - |
| `authorization_servers` | `string[]` | yes | - |
| `jwks_uri` | `string` | yes | - |
| `scopes_supported` | `string[]` | yes | - |
| `bearer_methods_supported` | `string[]` | yes | - |
| `resource_name` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.getSubpathProtectedResourceMetadata();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/.well-known/oauth-protected-resource/*"
```

## GET /.well-known/jwks.json

### Get Jwks

- SDK Method: `sdk.auth.oauth.getJwks`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `keys` | `Record<string, unknown>[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.getJwks();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/.well-known/jwks.json"
```

## POST /api/v1/oauth/register

### Register Dynamic Client

- SDK Method: `sdk.auth.oauth.registerDynamicClient`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Request Body

`Record<string, unknown>`

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `client_id` | `string` | yes | - |
| `client_id_issued_at` | `number` | yes | - |
| `client_name` | `string` | yes | - |
| `redirect_uris` | `string[]` | yes | - |
| `grant_types` | `("authorization_code" \| "refresh_token")[]` | yes | - |
| `response_types` | `string[]` | yes | - |
| `token_endpoint_auth_method` | `string` | yes | - |
| `scope` | `string` | yes | - |
| `client_uri` | `string` | no | - |
| `logo_uri` | `string` | no | - |
| `software_id` | `string` | no | - |
| `software_version` | `string` | no | - |
| `client_secret` | `string` | no | - |
| `client_secret_expires_at` | `number` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.registerDynamicClient();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/oauth/register"
```

## GET /api/v1/oauth/authorize/preview

### Authorize Preview

- SDK Method: `sdk.auth.oauth.authorizePreview`
- Auth Mode: `authenticated`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `responseType` | `"code"` | no | - |
| `response_type` | `"code"` | no | - |
| `clientId` | `string` | no | - |
| `client_id` | `string` | no | - |
| `redirectUri` | `string` | no | - |
| `redirect_uri` | `string` | no | - |
| `scope` | `string` | no | - |
| `state` | `string` | no | - |
| `resource` | `string` | no | - |
| `codeChallenge` | `string` | no | - |
| `code_challenge` | `string` | no | - |
| `codeChallengeMethod` | `"S256"` | no | - |
| `code_challenge_method` | `"S256"` | no | - |
| `nonce` | `string` | no | - |
| `deviceIdentifier` | `string` | no | - |
| `device_identifier` | `string` | no | - |
| `deviceName` | `string` | no | - |
| `device_name` | `string` | no | - |
| `deviceOsVersion` | `string` | no | - |
| `device_os_version` | `string` | no | - |
| `deviceAppVersion` | `string` | no | - |
| `device_app_version` | `string` | no | - |
| `organizationId` | `string` | no | - |
| `organization_id` | `string` | no | - |
| `responseMode` | `"json" \| "redirect"` | no | enum: json, redirect |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `client` | `{ clientId: string; name: string; description: undefined \| null \| string; clientType: string; appCategory: string; isFirstParty: boolean;...` | yes | - |
| `client.clientId` | `string` | yes | - |
| `client.name` | `string` | yes | - |
| `client.description` | `string` | yes | nullable |
| `client.clientType` | `string` | yes | - |
| `client.appCategory` | `string` | yes | - |
| `client.isFirstParty` | `boolean` | yes | - |
| `client.requireConsent` | `boolean` | yes | - |
| `organization` | `{ id: string; name: string; slug: string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `organizations` | `{ id: string; name: string; slug: string; role: string; }[]` | yes | - |
| `organizations.id` | `string` | yes | - |
| `organizations.name` | `string` | yes | - |
| `organizations.slug` | `string` | yes | - |
| `organizations.role` | `string` | yes | - |
| `activeOrganizationId` | `string` | yes | nullable |
| `requiresOrganizationSwitch` | `boolean` | yes | - |
| `redirectUri` | `string` | yes | - |
| `state` | `string` | yes | nullable |
| `scopes` | `string[]` | yes | - |
| `} \| { organizations` | `undefined` | no | - |
| `client` | `{ clientId: string; name: string; description: null \| string; clientType: "CONFIDENTIAL" \| "DEVICE_TERMINAL" \| "M2M_SERVICE" \| "PUBLIC_PK...` | yes | - |
| `client.clientId` | `string` | yes | - |
| `client.name` | `string` | yes | - |
| `client.description` | `string` | yes | nullable |
| `client.clientType` | `"CONFIDENTIAL" \| "DEVICE_TERMINAL" \| "M2M_SERVICE" \| "PUBLIC_PKCE"` | yes | enum: CONFIDENTIAL, DEVICE_TERMINAL, M2M_SERVICE, PUBLIC_PKCE |
| `client.appCategory` | `"ANDROID_MOBILE" \| "ERP_INTEGRATION" \| "OTHER" \| "POS_TERMINAL" \| "PRODUCTION_SYSTEM" \| "WEB_APP"` | yes | enum: ANDROID_MOBILE, ERP_INTEGRATION, OTHER, POS_TERMINAL, PRODUCTION_SYSTEM, WEB_APP |
| `client.isFirstParty` | `boolean` | yes | - |
| `client.requireConsent` | `boolean` | yes | - |
| `organization` | `{ id: string; name: string; slug: string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `activeOrganizationId` | `string` | yes | nullable |
| `requiresOrganizationSwitch` | `boolean` | yes | - |
| `redirectUri` | `string` | yes | - |
| `state` | `string` | yes | nullable |
| `scopes` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.authorizePreview({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/oauth/authorize/preview" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/oauth/authorize

### Authorize Get

- SDK Method: `sdk.auth.oauth.authorizeGet`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Query Parameters

`unknown`

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.authorizeGet({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/oauth/authorize"
```

## POST /api/v1/oauth/authorize

### Authorize Post

- SDK Method: `sdk.auth.oauth.authorizePost`
- Auth Mode: `organization`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Request Body

`unknown`

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.authorizePost();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/oauth/authorize" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/oauth/device/code

### Request Device Code

- SDK Method: `sdk.auth.oauth.requestDeviceCode`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Request Body

`Record<string, unknown>`

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `device_code` | `string` | yes | - |
| `user_code` | `string` | yes | - |
| `verification_uri` | `string` | yes | - |
| `verification_uri_complete` | `string` | yes | - |
| `expires_in` | `number` | yes | - |
| `interval` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.requestDeviceCode();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/oauth/device/code"
```

## POST /api/v1/oauth/device/verify

### Verify Device Code

- SDK Method: `sdk.auth.oauth.verifyDeviceCode`
- Auth Mode: `organization`
- Required Permissions: `device:[approve]`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `userCode` | `string` | no | - |
| `user_code` | `string` | no | - |
| `decision` | `"APPROVE" \| "DENY"` | no | enum: APPROVE, DENY |
| `locationId` | `string` | no | - |
| `deviceName` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `userCode` | `string` | yes | - |
| `status` | `"APPROVED" \| "CONSUMED" \| "DENIED" \| "EXPIRED" \| "PENDING"` | yes | enum: APPROVED, CONSUMED, DENIED, EXPIRED, PENDING |
| `deviceType` | `undefined` | no | - |
| `deviceName` | `undefined` | no | - |
| `locationId` | `undefined` | no | - |
| `} \| { id` | `string` | yes | - |
| `userCode` | `string` | yes | - |
| `status` | `"APPROVED" \| "CONSUMED" \| "DENIED" \| "EXPIRED" \| "PENDING"` | yes | enum: APPROVED, CONSUMED, DENIED, EXPIRED, PENDING |
| `deviceType` | `"ANDROID" \| "POS_TERMINAL" \| "PRODUCTION_KIOSK" \| "SCANNER" \| "SYSTEM_AGENT"` | yes | enum: ANDROID, POS_TERMINAL, PRODUCTION_KIOSK, SCANNER, SYSTEM_AGENT |
| `deviceName` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.verifyDeviceCode({
  "userCode": "string",
  "user_code": "string",
  "decision": "APPROVE",
  "locationId": "location_01J9XYZ",
  "deviceName": "Acme Operations"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/oauth/device/verify" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "userCode": "string",
  "user_code": "string",
  "decision": "APPROVE",
  "locationId": "location_01J9XYZ",
  "deviceName": "Acme Operations"
}'
```

## POST /api/v1/oauth/token

### Exchange Token

- SDK Method: `sdk.auth.oauth.exchangeToken`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Request Body

`Record<string, unknown>`

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token_type` | `string` | yes | - |
| `access_token` | `string` | yes | - |
| `expires_in` | `number` | yes | - |
| `scope` | `string` | yes | - |
| `refresh_token` | `string` | no | - |
| `id_token` | `string` | no | - |
| `device_id` | `string` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.exchangeToken();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/oauth/token"
```

## POST /api/v1/oauth/introspect

### Introspect Token

- SDK Method: `sdk.auth.oauth.introspectToken`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Request Body

`Record<string, unknown>`

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `active` | `boolean` | yes | - |
| `principal_type` | `undefined` | no | - |
| `location_id` | `undefined` | no | - |
| `jti` | `undefined` | no | - |
| `token_type` | `undefined` | no | - |
| `scope` | `undefined` | no | - |
| `client_id` | `undefined` | no | - |
| `sub` | `undefined` | no | - |
| `org_id` | `undefined` | no | - |
| `device_id` | `undefined` | no | - |
| `exp` | `undefined` | no | - |
| `} \| { active` | `boolean` | yes | - |
| `token_type` | `string` | yes | - |
| `scope` | `string` | yes | - |
| `client_id` | `string` | yes | - |
| `sub` | `string` | yes | - |
| `org_id` | `string` | yes | - |
| `principal_type` | `"DEVICE_TERMINAL" \| "SERVICE_PRINCIPAL" \| "USER"` | yes | enum: DEVICE_TERMINAL, SERVICE_PRINCIPAL, USER |
| `device_id` | `string` | yes | nullable |
| `location_id` | `string` | yes | nullable |
| `exp` | `number` | yes | - |
| `jti` | `string` | yes | - |
| `} \| { principal_type` | `undefined` | no | - |
| `location_id` | `undefined` | no | - |
| `jti` | `undefined` | no | - |
| `active` | `boolean` | yes | - |
| `token_type` | `string` | yes | - |
| `scope` | `string` | yes | - |
| `client_id` | `string` | yes | - |
| `sub` | `string` | yes | - |
| `org_id` | `string` | yes | - |
| `device_id` | `string` | yes | nullable |
| `exp` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.introspectToken();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/oauth/introspect"
```

## POST /api/v1/oauth/revoke

### Revoke Token

- SDK Method: `sdk.auth.oauth.revokeToken`
- Auth Mode: `public`
- Controller: `OAuthProviderController` (`apps/api/src/auth/oauth-provider.controller.ts`)

#### Request Body

`Record<string, unknown>`

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `revoked` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.oauth.revokeToken();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/oauth/revoke"
```
