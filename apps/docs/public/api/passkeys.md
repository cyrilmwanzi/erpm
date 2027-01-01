# Passkeys API Reference

> Scace REST API namespace `sdk.passkeys` (API Reference) — 8 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.passkeys`
- HTML URL: https://docs.scace.io/api/passkeys
- Markdown URL: https://docs.scace.io/api/passkeys.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/auth/passkeys/android-config` | `sdk.passkeys.getAndroidConfig` | public |
| POST | `/api/v1/auth/passkeys/register/options` | `sdk.passkeys.createRegistrationOptions` | authenticated |
| POST | `/api/v1/auth/passkeys/register/verify` | `sdk.passkeys.verifyRegistration` | authenticated |
| POST | `/api/v1/auth/passkeys/authenticate/options` | `sdk.passkeys.createAuthenticationOptions` | public |
| POST | `/api/v1/auth/passkeys/authenticate/verify` | `sdk.passkeys.verifyAuthentication` | public |
| GET | `/api/v1/auth/passkeys` | `sdk.passkeys.listPasskeys` | authenticated |
| PATCH | `/api/v1/auth/passkeys/:passkeyId` | `sdk.passkeys.renamePasskey` | authenticated |
| DELETE | `/api/v1/auth/passkeys/:passkeyId` | `sdk.passkeys.deletePasskey` | authenticated |

## GET /api/v1/auth/passkeys/android-config

### Get Android Config

- SDK Method: `sdk.passkeys.getAndroidConfig`
- Auth Mode: `public`
- Controller: `PasskeysController` (`apps/api/src/auth/passkeys.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `namespace` | `string` | yes | - |
| `packageName` | `string` | yes | - |
| `rpId` | `string` | yes | - |
| `rpName` | `string` | yes | - |
| `assetLinksPath` | `string` | yes | - |
| `assetLinksUrl` | `string` | yes | - |
| `assetLinksConfigured` | `boolean` | yes | - |
| `sha256CertFingerprints` | `string[]` | yes | - |
| `configuredFingerprintsCount` | `number` | yes | - |
| `androidOriginsCount` | `number` | yes | - |
| `allowedOriginsCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.passkeys.getAndroidConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/passkeys/android-config"
```

## POST /api/v1/auth/passkeys/register/options

### Create Registration Options

- SDK Method: `sdk.passkeys.createRegistrationOptions`
- Auth Mode: `authenticated`
- Controller: `PasskeysController` (`apps/api/src/auth/passkeys.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `authenticatorAttachment` | `"cross-platform" \| "platform"` | no | enum: cross-platform, platform |
| `name` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeToken` | `string` | yes | - |
| `expiresInSeconds` | `number` | yes | - |
| `rpId` | `string` | yes | - |
| `options` | `{ rp: { id?: string; name: string; }; user: { id: string; name: string; displayName: string; }; challenge: string; pubKeyCredParams: { al...` | yes | - |
| `options.rp` | `{ id?: string; name: string; }` | yes | - |
| `options.rp.id` | `string` | no | - |
| `options.rp.name` | `string` | yes | - |
| `options.user` | `{ id: string; name: string; displayName: string; }` | yes | - |
| `options.user.id` | `string` | yes | - |
| `options.user.name` | `string` | yes | - |
| `options.user.displayName` | `string` | yes | - |
| `options.challenge` | `string` | yes | - |
| `options.pubKeyCredParams` | `{ alg: number; type: "public-key"; }[]` | yes | - |
| `options.pubKeyCredParams.alg` | `number` | yes | - |
| `options.pubKeyCredParams.type` | `"public-key"` | yes | - |
| `options.timeout` | `number` | no | - |
| `options.excludeCredentials` | `{ id: string; type: "public-key"; transports?: JsonValue[]; }[]` | no | - |
| `options.excludeCredentials.id` | `string` | yes | - |
| `options.excludeCredentials.type` | `"public-key"` | yes | - |
| `options.excludeCredentials.transports` | `JsonValue[]` | no | - |
| `options.authenticatorSelection` | `{ authenticatorAttachment?: "cross-platform" \| "platform"; requireResidentKey?: boolean; residentKey?: "discouraged" \| "preferred" \| "req...` | no | - |
| `options.authenticatorSelection.authenticatorAttachment` | `"cross-platform" \| "platform"` | no | enum: cross-platform, platform |
| `options.authenticatorSelection.requireResidentKey` | `boolean` | no | - |
| `options.authenticatorSelection.residentKey` | `"discouraged" \| "preferred" \| "required"` | no | enum: discouraged, preferred, required |
| `options.authenticatorSelection.userVerification` | `"discouraged" \| "preferred" \| "required"` | no | enum: discouraged, preferred, required |
| `options.hints` | `("client-device" \| "hybrid" \| "security-key")[]` | no | - |
| `options.attestation` | `"direct" \| "enterprise" \| "indirect" \| "none"` | no | enum: direct, enterprise, indirect, none |
| `options.attestationFormats` | `("android-key" \| "android-safetynet" \| "apple" \| "fido-u2f" \| "none" \| "packed" \| "tpm")[]` | no | - |
| `options.extensions` | `{ appid?: string; credProps?: boolean; hmacCreateSecret?: boolean; minPinLength?: boolean; }` | no | - |
| `options.extensions.appid` | `string` | no | - |
| `options.extensions.credProps` | `boolean` | no | - |
| `options.extensions.hmacCreateSecret` | `boolean` | no | - |
| `options.extensions.minPinLength` | `boolean` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.passkeys.createRegistrationOptions({
  "authenticatorAttachment": "cross-platform",
  "name": "Acme Operations"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/passkeys/register/options" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "authenticatorAttachment": "cross-platform",
  "name": "Acme Operations"
}'
```

## POST /api/v1/auth/passkeys/register/verify

### Verify Registration

- SDK Method: `sdk.passkeys.verifyRegistration`
- Auth Mode: `authenticated`
- Controller: `PasskeysController` (`apps/api/src/auth/passkeys.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeToken` | `string` | yes | - |
| `response` | `{ [key: string]: unknown; }` | yes | - |
| `name` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `passkey` | `{ aaguid: null \| string; backedUp: boolean; createdAt: null \| string; credentialID: string; deviceType: string; id: string; name: null \| ...` | yes | - |
| `passkey.aaguid` | `string` | yes | nullable |
| `passkey.backedUp` | `boolean` | yes | - |
| `passkey.createdAt` | `string` | yes | nullable |
| `passkey.credentialID` | `string` | yes | - |
| `passkey.deviceType` | `string` | yes | - |
| `passkey.id` | `string` | yes | - |
| `passkey.name` | `string` | yes | nullable |
| `passkey.transports` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.passkeys.verifyRegistration({
  "challengeToken": "string",
  "response": {},
  "name": "Acme Operations"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/passkeys/register/verify" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "challengeToken": "string",
  "response": {},
  "name": "Acme Operations"
}'
```

## POST /api/v1/auth/passkeys/authenticate/options

### Create Authentication Options

- SDK Method: `sdk.passkeys.createAuthenticationOptions`
- Auth Mode: `public`
- Controller: `PasskeysController` (`apps/api/src/auth/passkeys.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeToken` | `string` | yes | - |
| `expiresInSeconds` | `number` | yes | - |
| `rpId` | `string` | yes | - |
| `options` | `{ challenge: string; timeout?: number; rpId?: string; allowCredentials?: { id: string; type: "public-key"; transports?: JsonValue[]; }[];...` | yes | - |
| `options.challenge` | `string` | yes | - |
| `options.timeout` | `number` | no | - |
| `options.rpId` | `string` | no | - |
| `options.allowCredentials` | `{ id: string; type: "public-key"; transports?: JsonValue[]; }[]` | no | - |
| `options.allowCredentials.id` | `string` | yes | - |
| `options.allowCredentials.type` | `"public-key"` | yes | - |
| `options.allowCredentials.transports` | `JsonValue[]` | no | - |
| `options.userVerification` | `"discouraged" \| "preferred" \| "required"` | no | enum: discouraged, preferred, required |
| `options.hints` | `("client-device" \| "hybrid" \| "security-key")[]` | no | - |
| `options.extensions` | `{ appid?: string; credProps?: boolean; hmacCreateSecret?: boolean; minPinLength?: boolean; }` | no | - |
| `options.extensions.appid` | `string` | no | - |
| `options.extensions.credProps` | `boolean` | no | - |
| `options.extensions.hmacCreateSecret` | `boolean` | no | - |
| `options.extensions.minPinLength` | `boolean` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.passkeys.createAuthenticationOptions({
  "email": "ops@acme.co.ke"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/passkeys/authenticate/options" \
  -H "Content-Type: application/json" \
  -d '{
  "email": "ops@acme.co.ke"
}'
```

## POST /api/v1/auth/passkeys/authenticate/verify

### Verify Authentication

- SDK Method: `sdk.passkeys.verifyAuthentication`
- Auth Mode: `public`
- Controller: `PasskeysController` (`apps/api/src/auth/passkeys.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeToken` | `string` | yes | - |
| `response` | `{ [key: string]: unknown; }` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token` | `string` | yes | - |
| `sessionId` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `activeOrganizationId` | `string` | yes | nullable |
| `user` | `{ email: string; emailVerified: boolean; id: string; image: null \| string; name: string; platformRole: "SYSTEM_ADMIN" \| "USER"; }` | yes | - |
| `user.email` | `string` | yes | - |
| `user.emailVerified` | `boolean` | yes | - |
| `user.id` | `string` | yes | - |
| `user.image` | `string` | yes | nullable |
| `user.name` | `string` | yes | - |
| `user.platformRole` | `"SYSTEM_ADMIN" \| "USER"` | yes | enum: SYSTEM_ADMIN, USER |
| `organizations` | `({ memberId: string; role: string; id: string; logo: null \| string; name: string; slug: string; })[]` | yes | - |
| `organizations.memberId` | `string` | yes | - |
| `organizations.role` | `string` | yes | - |
| `organizations.id` | `string` | yes | - |
| `organizations.logo` | `string` | yes | nullable |
| `organizations.name` | `string` | yes | - |
| `organizations.slug` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.passkeys.verifyAuthentication({
  "challengeToken": "string",
  "response": {}
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/passkeys/authenticate/verify" \
  -H "Content-Type: application/json" \
  -d '{
  "challengeToken": "string",
  "response": {}
}'
```

## GET /api/v1/auth/passkeys

### List Passkeys

- SDK Method: `sdk.passkeys.listPasskeys`
- Auth Mode: `authenticated`
- Controller: `PasskeysController` (`apps/api/src/auth/passkeys.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `passkeys` | `({ aaguid: null \| string; backedUp: boolean; createdAt: null \| string; credentialID: string; deviceType: string; id: string; name: null \|...` | yes | - |
| `passkeys.aaguid` | `string` | yes | nullable |
| `passkeys.backedUp` | `boolean` | yes | - |
| `passkeys.createdAt` | `string` | yes | nullable |
| `passkeys.credentialID` | `string` | yes | - |
| `passkeys.deviceType` | `string` | yes | - |
| `passkeys.id` | `string` | yes | - |
| `passkeys.name` | `string` | yes | nullable |
| `passkeys.transports` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.passkeys.listPasskeys();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/auth/passkeys" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PATCH /api/v1/auth/passkeys/:passkeyId

### Rename Passkey

- SDK Method: `sdk.passkeys.renamePasskey`
- Auth Mode: `authenticated`
- Controller: `PasskeysController` (`apps/api/src/auth/passkeys.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `passkeyId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `passkey` | `{ aaguid: null \| string; backedUp: boolean; createdAt: null \| string; credentialID: string; deviceType: string; id: string; name: null \| ...` | yes | - |
| `passkey.aaguid` | `string` | yes | nullable |
| `passkey.backedUp` | `boolean` | yes | - |
| `passkey.createdAt` | `string` | yes | nullable |
| `passkey.credentialID` | `string` | yes | - |
| `passkey.deviceType` | `string` | yes | - |
| `passkey.id` | `string` | yes | - |
| `passkey.name` | `string` | yes | nullable |
| `passkey.transports` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.passkeys.renamePasskey("passkeyId", {
  "name": "Acme Operations"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/auth/passkeys/{passkeyId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations"
}'
```

## DELETE /api/v1/auth/passkeys/:passkeyId

### Delete Passkey

- SDK Method: `sdk.passkeys.deletePasskey`
- Auth Mode: `authenticated`
- Controller: `PasskeysController` (`apps/api/src/auth/passkeys.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `passkeyId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.passkeys.deletePasskey("passkeyId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/auth/passkeys/{passkeyId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```
