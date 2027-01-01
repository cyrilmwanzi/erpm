# Erp Auth API Reference

> Scace REST API namespace `sdk.erpAuth` (API Reference) — 3 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.erpAuth`
- HTML URL: https://docs.scace.io/api/erpAuth
- Markdown URL: https://docs.scace.io/api/erpAuth.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/erp/sign-in/password-otp/start` | `sdk.erpAuth.startPasswordOtp` | public |
| POST | `/api/v1/auth/erp/sign-in/password-otp/resend` | `sdk.erpAuth.resendPasswordOtp` | public |
| POST | `/api/v1/auth/erp/sign-in/password-otp/verify` | `sdk.erpAuth.verifyPasswordOtp` | public |

## POST /api/v1/auth/erp/sign-in/password-otp/start

### Start Password Otp

- SDK Method: `sdk.erpAuth.startPasswordOtp`
- Auth Mode: `public`
- Controller: `ErpAuthController` (`apps/api/src/auth/erp-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | `string` | yes | - |
| `password` | `string` | yes | - |
| `rememberMe` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeId` | `string` | yes | - |
| `email` | `string` | yes | - |
| `expiresInSeconds` | `number` | yes | - |
| `resendCooldownSeconds` | `number` | yes | - |
| `rememberMe` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.erpAuth.startPasswordOtp({
  "email": "ops@acme.co.ke",
  "password": "string",
  "rememberMe": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/erp/sign-in/password-otp/start" \
  -H "Content-Type: application/json" \
  -d '{
  "email": "ops@acme.co.ke",
  "password": "string",
  "rememberMe": true
}'
```

## POST /api/v1/auth/erp/sign-in/password-otp/resend

### Resend Password Otp

- SDK Method: `sdk.erpAuth.resendPasswordOtp`
- Auth Mode: `public`
- Controller: `ErpAuthController` (`apps/api/src/auth/erp-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeId` | `string` | yes | - |
| `email` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeId` | `string` | yes | - |
| `email` | `string` | yes | - |
| `expiresInSeconds` | `number` | yes | - |
| `resendCooldownSeconds` | `number` | yes | - |
| `rememberMe` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.erpAuth.resendPasswordOtp({
  "challengeId": "challenge_01J9XYZ",
  "email": "ops@acme.co.ke"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/erp/sign-in/password-otp/resend" \
  -H "Content-Type: application/json" \
  -d '{
  "challengeId": "challenge_01J9XYZ",
  "email": "ops@acme.co.ke"
}'
```

## POST /api/v1/auth/erp/sign-in/password-otp/verify

### Verify Password Otp

- SDK Method: `sdk.erpAuth.verifyPasswordOtp`
- Auth Mode: `public`
- Controller: `ErpAuthController` (`apps/api/src/auth/erp-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeId` | `string` | yes | - |
| `email` | `string` | yes | - |
| `otp` | `string` | yes | - |
| `rememberMe` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `user` | `{ id: string; name: string; email: string; emailVerified: boolean; image: null \| string; }` | yes | - |
| `user.id` | `string` | yes | - |
| `user.name` | `string` | yes | - |
| `user.email` | `string` | yes | - |
| `user.emailVerified` | `boolean` | yes | - |
| `user.image` | `string` | yes | nullable |
| `activeOrganizationId` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.erpAuth.verifyPasswordOtp({
  "challengeId": "challenge_01J9XYZ",
  "email": "ops@acme.co.ke",
  "otp": "string",
  "rememberMe": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/auth/erp/sign-in/password-otp/verify" \
  -H "Content-Type: application/json" \
  -d '{
  "challengeId": "challenge_01J9XYZ",
  "email": "ops@acme.co.ke",
  "otp": "string",
  "rememberMe": true
}'
```
