# Enterprise SSO API Reference

> Scace REST API namespace `sdk.auth.sso` (Identity & Access) — 7 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.auth.sso`
- HTML URL: https://docs.scace.io/api/auth-sso
- Markdown URL: https://docs.scace.io/api/auth-sso.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/auth/sso/providers` | `sdk.auth.sso.listPublicProviders` | public |
| GET | `/api/v1/auth/sso/url/:providerKey` | `sdk.auth.sso.getAuthorizationUrl` | public |
| GET | `/api/v1/auth/sso/callback/:providerKey` | `sdk.auth.sso.handleCallback` | public |
| GET | `/api/v1/auth/sso/config` | `sdk.auth.sso.listOrganizationConfig` | organization |
| POST | `/api/v1/auth/sso/config` | `sdk.auth.sso.createOrganizationConfig` | organization |
| PATCH | `/api/v1/auth/sso/config/:idOrKey` | `sdk.auth.sso.updateOrganizationConfig` | organization |
| DELETE | `/api/v1/auth/sso/config/:idOrKey` | `sdk.auth.sso.deleteOrganizationConfig` | organization |

## GET /api/v1/auth/sso/providers

### List Public Providers

- SDK Method: `sdk.auth.sso.listPublicProviders`
- Auth Mode: `public`
- Controller: `SsoController` (`apps/api/src/auth/sso.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orgSlug` | `string` | no | - |
| `emailDomain` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `providers` | `({ providerKey: string; providerType: string; displayName: string; scope: string; organizationId: null \| string; authUrlEndpoint: string;...` | yes | - |
| `providers.providerKey` | `string` | yes | - |
| `providers.providerType` | `string` | yes | - |
| `providers.displayName` | `string` | yes | - |
| `providers.scope` | `string` | yes | - |
| `providers.organizationId` | `string` | yes | nullable |
| `providers.authUrlEndpoint` | `string` | yes | - |
| `providers.callbackUrl` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.sso.listPublicProviders({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/sso/providers"
```

## GET /api/v1/auth/sso/url/:providerKey

### Get Authorization Url

- SDK Method: `sdk.auth.sso.getAuthorizationUrl`
- Auth Mode: `public`
- Controller: `SsoController` (`apps/api/src/auth/sso.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `providerKey` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `orgSlug` | `string` | no | - |
| `mode` | `"android_pkce" \| "popup" \| "redirect"` | no | enum: android_pkce, popup, redirect |
| `redirectAfter` | `string` | no | - |
| `androidClientId` | `string` | no | - |
| `androidRedirectUri` | `string` | no | - |
| `androidCodeChallenge` | `string` | no | - |
| `androidState` | `string` | no | - |
| `androidScope` | `string` | no | - |
| `androidDeviceIdentifier` | `string` | no | - |
| `androidDeviceName` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `url` | `string` | yes | - |
| `providerKey` | `string` | yes | - |
| `providerType` | `"GOOGLE" \| "MICROSOFT_ENTRA" \| "OIDC" \| "OKTA"` | yes | enum: GOOGLE, MICROSOFT_ENTRA, OIDC, OKTA |
| `displayName` | `string` | yes | - |
| `callbackUrl` | `string` | yes | - |
| `state` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.sso.getAuthorizationUrl("providerKey", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/sso/url/{providerKey}"
```

## GET /api/v1/auth/sso/callback/:providerKey

### Handle Callback

- SDK Method: `sdk.auth.sso.handleCallback`
- Auth Mode: `public`
- Controller: `SsoController` (`apps/api/src/auth/sso.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `providerKey` | `string` |

#### Query Parameters

`unknown`

#### Response Type

```ts
undefined | string | { mode: "android_pkce"; redirectUrl: string; user: { id: string; email: string; name: string; emailVerified?: undefined; }; organizationId: string; sessionToken?: undefined; expiresAt?: undefined; redirectAfter?: undefined; } | { redirectUrl?: undefined; mode: "android_pkce" | "popup" | "redirect"; sessionToken: string; expiresAt: string; user: { id: string; email: string; name: string; emailVerified: boolean; }; organizationId: null | string; redirectAfter: string; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.auth.sso.handleCallback("providerKey", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/sso/callback/{providerKey}"
```

## GET /api/v1/auth/sso/config

### List Organization Config

- SDK Method: `sdk.auth.sso.listOrganizationConfig`
- Auth Mode: `organization`
- Required Permissions: `ssoConfig:[read]`
- Controller: `SsoController` (`apps/api/src/auth/sso.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ callbackUrl: string; allowedDomains: string[]; authorizationEndpoint: null \| string; autoProvisionRole: string; clientId: string; clie...` | yes | - |
| `items.callbackUrl` | `string` | yes | - |
| `items.allowedDomains` | `string[]` | yes | - |
| `items.authorizationEndpoint` | `string` | yes | nullable |
| `items.autoProvisionRole` | `string` | yes | - |
| `items.clientId` | `string` | yes | - |
| `items.clientSecretLast4` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.displayName` | `string` | yes | - |
| `items.enabled` | `boolean` | yes | - |
| `items.enforceSsoOnly` | `boolean` | yes | - |
| `items.id` | `string` | yes | - |
| `items.issuerUrl` | `string` | yes | nullable |
| `items.jwksUri` | `string` | yes | nullable |
| `items.providerKey` | `string` | yes | - |
| `items.providerType` | `"GOOGLE" \| "MICROSOFT_ENTRA" \| "OIDC" \| "OKTA"` | yes | enum: GOOGLE, MICROSOFT_ENTRA, OIDC, OKTA |
| `items.scopes` | `string[]` | yes | - |
| `items.tokenEndpoint` | `string` | yes | nullable |
| `items.updatedAt` | `string` | yes | - |
| `items.userinfoEndpoint` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.sso.listOrganizationConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/sso/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/auth/sso/config

### Create Organization Config

- SDK Method: `sdk.auth.sso.createOrganizationConfig`
- Auth Mode: `organization`
- Required Permissions: `ssoConfig:[configure]`
- Controller: `SsoController` (`apps/api/src/auth/sso.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `providerKey` | `string` | yes | - |
| `providerType` | `"GOOGLE" \| "MICROSOFT_ENTRA" \| "OIDC" \| "OKTA"` | yes | enum: GOOGLE, MICROSOFT_ENTRA, OIDC, OKTA |
| `displayName` | `string` | yes | - |
| `issuerUrl` | `string` | no | - |
| `authorizationEndpoint` | `string` | no | - |
| `tokenEndpoint` | `string` | no | - |
| `userinfoEndpoint` | `string` | no | - |
| `jwksUri` | `string` | no | - |
| `clientId` | `string` | yes | - |
| `clientSecret` | `string` | no | - |
| `scopes` | `string[]` | no | - |
| `allowedDomains` | `string[]` | no | - |
| `autoProvisionRole` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | no | enum: admin, manager, member, owner, viewer |
| `enforceSsoOnly` | `boolean` | no | - |
| `enabled` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `callbackUrl` | `string` | yes | - |
| `allowedDomains` | `string[]` | yes | - |
| `authorizationEndpoint` | `string` | yes | nullable |
| `autoProvisionRole` | `string` | yes | - |
| `clientId` | `string` | yes | - |
| `clientSecretLast4` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `displayName` | `string` | yes | - |
| `enabled` | `boolean` | yes | - |
| `enforceSsoOnly` | `boolean` | yes | - |
| `id` | `string` | yes | - |
| `issuerUrl` | `string` | yes | nullable |
| `jwksUri` | `string` | yes | nullable |
| `providerKey` | `string` | yes | - |
| `providerType` | `"GOOGLE" \| "MICROSOFT_ENTRA" \| "OIDC" \| "OKTA"` | yes | enum: GOOGLE, MICROSOFT_ENTRA, OIDC, OKTA |
| `scopes` | `string[]` | yes | - |
| `tokenEndpoint` | `string` | yes | nullable |
| `userinfoEndpoint` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.sso.createOrganizationConfig({
  "providerKey": "string",
  "providerType": "GOOGLE",
  "displayName": "Acme Operations",
  "issuerUrl": "https://api.scace.io/webhooks/scace",
  "authorizationEndpoint": "https://api.scace.io/webhooks/scace"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/sso/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "providerKey": "string",
  "providerType": "GOOGLE",
  "displayName": "Acme Operations",
  "issuerUrl": "https://api.scace.io/webhooks/scace",
  "authorizationEndpoint": "https://api.scace.io/webhooks/scace"
}'
```

## PATCH /api/v1/auth/sso/config/:idOrKey

### Update Organization Config

- SDK Method: `sdk.auth.sso.updateOrganizationConfig`
- Auth Mode: `organization`
- Required Permissions: `ssoConfig:[configure]`
- Controller: `SsoController` (`apps/api/src/auth/sso.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `idOrKey` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `displayName` | `string` | no | - |
| `issuerUrl` | `string` | no | - |
| `authorizationEndpoint` | `string` | no | - |
| `tokenEndpoint` | `string` | no | - |
| `userinfoEndpoint` | `string` | no | - |
| `jwksUri` | `string` | no | - |
| `clientId` | `string` | no | - |
| `clientSecret` | `string` | no | - |
| `scopes` | `string[]` | no | - |
| `allowedDomains` | `string[]` | no | - |
| `autoProvisionRole` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | no | enum: admin, manager, member, owner, viewer |
| `enforceSsoOnly` | `boolean` | no | - |
| `enabled` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `allowedDomains` | `string[]` | yes | - |
| `autoProvisionRole` | `string` | yes | - |
| `clientId` | `string` | yes | - |
| `clientSecretLast4` | `string` | yes | nullable |
| `displayName` | `string` | yes | - |
| `enabled` | `boolean` | yes | - |
| `enforceSsoOnly` | `boolean` | yes | - |
| `id` | `string` | yes | - |
| `issuerUrl` | `string` | yes | nullable |
| `providerKey` | `string` | yes | - |
| `providerType` | `"GOOGLE" \| "MICROSOFT_ENTRA" \| "OIDC" \| "OKTA"` | yes | enum: GOOGLE, MICROSOFT_ENTRA, OIDC, OKTA |
| `scopes` | `string[]` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.sso.updateOrganizationConfig("idOrKey", {
  "displayName": "Acme Operations",
  "issuerUrl": "https://api.scace.io/webhooks/scace",
  "authorizationEndpoint": "https://api.scace.io/webhooks/scace",
  "tokenEndpoint": "https://api.scace.io/webhooks/scace",
  "userinfoEndpoint": "https://api.scace.io/webhooks/scace"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/auth/sso/config/{idOrKey}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "displayName": "Acme Operations",
  "issuerUrl": "https://api.scace.io/webhooks/scace",
  "authorizationEndpoint": "https://api.scace.io/webhooks/scace",
  "tokenEndpoint": "https://api.scace.io/webhooks/scace",
  "userinfoEndpoint": "https://api.scace.io/webhooks/scace"
}'
```

## DELETE /api/v1/auth/sso/config/:idOrKey

### Delete Organization Config

- SDK Method: `sdk.auth.sso.deleteOrganizationConfig`
- Auth Mode: `organization`
- Required Permissions: `ssoConfig:[configure]`
- Controller: `SsoController` (`apps/api/src/auth/sso.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `idOrKey` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `deleted` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.sso.deleteOrganizationConfig("idOrKey");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/auth/sso/config/{idOrKey}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
