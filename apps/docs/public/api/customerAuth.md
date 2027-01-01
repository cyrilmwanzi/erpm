# Customer Authentication API Reference

> Scace REST API namespace `sdk.customerAuth` (Customer Portal) — 15 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.customerAuth`
- HTML URL: https://docs.scace.io/api/customerAuth
- Markdown URL: https://docs.scace.io/api/customerAuth.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/customer-auth/tenant` | `sdk.customerAuth.getTenantContext` | public |
| POST | `/api/v1/customer-auth/register` | `sdk.customerAuth.register` | public |
| POST | `/api/v1/customer-auth/verify` | `sdk.customerAuth.verifyRegistration` | public |
| POST | `/api/v1/customer-auth/otp/request` | `sdk.customerAuth.requestOtp` | public |
| POST | `/api/v1/customer-auth/otp/verify` | `sdk.customerAuth.verifyOtpSignIn` | public |
| POST | `/api/v1/customer-auth/login` | `sdk.customerAuth.loginWithPassword` | public |
| POST | `/api/v1/customer-auth/password/forgot` | `sdk.customerAuth.forgotPassword` | public |
| POST | `/api/v1/customer-auth/password/reset` | `sdk.customerAuth.resetPassword` | public |
| POST | `/api/v1/customer-auth/refresh` | `sdk.customerAuth.refresh` | optional |
| POST | `/api/v1/customer-auth/logout` | `sdk.customerAuth.logout` | optional |
| POST | `/api/v1/customer-auth/logout-all` | `sdk.customerAuth.logoutAll` | customer |
| GET | `/api/v1/customer-auth/sessions` | `sdk.customerAuth.listSessions` | customer |
| DELETE | `/api/v1/customer-auth/sessions/:sessionId` | `sdk.customerAuth.revokeSession` | customer |
| POST | `/api/v1/customer-auth/exchange/issue` | `sdk.customerAuth.issueExchangeCode` | customer |
| POST | `/api/v1/customer-auth/exchange/redeem` | `sdk.customerAuth.redeemExchangeCode` | public |

## GET /api/v1/customer-auth/tenant

### Get Tenant Context

- SDK Method: `sdk.customerAuth.getTenantContext`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `slug` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `organizationId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `slug` | `string` | yes | - |
| `name` | `string` | yes | - |
| `logo` | `string` | yes | nullable |
| `companyLegalName` | `string` | yes | nullable |
| `defaultCurrency` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.getTenantContext({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-auth/tenant"
```

## POST /api/v1/customer-auth/register

### Register

- SDK Method: `sdk.customerAuth.register`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `email` | `string` | no | - |
| `phone` | `string` | no | - |
| `password` | `string` | no | - |
| `name` | `string` | yes | - |
| `companyName` | `string` | no | nullable |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | no | enum: BUSINESS, INDIVIDUAL |
| `channel` | `"EMAIL" \| "PHONE"` | no | enum: EMAIL, PHONE |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `organizationSlug` | `string` | yes | - |
| `accountId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `verificationRequired` | `boolean` | yes | - |
| `challengeId` | `string` | yes | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `destinationMasked` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.register({
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "email": "ops@acme.co.ke",
  "phone": "254712345678",
  "password": "string",
  "name": "Acme Operations"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/register" \
  -H "Content-Type: application/json" \
  -d '{
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "email": "ops@acme.co.ke",
  "phone": "254712345678",
  "password": "string",
  "name": "Acme Operations"
}'
```

## POST /api/v1/customer-auth/verify

### Verify Registration

- SDK Method: `sdk.customerAuth.verifyRegistration`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `identifier` | `string` | yes | - |
| `code` | `string` | yes | - |
| `challengeId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `tokenType` | `"Bearer"` | yes | - |
| `accessToken` | `string` | yes | - |
| `expiresIn` | `number` | yes | - |
| `expiresAt` | `string` | yes | - |
| `refreshToken` | `string` | yes | - |
| `refreshExpiresAt` | `string` | yes | - |
| `refreshMaxAgeSeconds` | `number` | yes | - |
| `organization` | `{ id: string; slug: string; name: string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `account` | `{ id: string; status: "ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"; email: null \| string; phone: null \| string; emailVerifi...` | yes | - |
| `account.id` | `string` | yes | - |
| `account.status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `account.email` | `string` | yes | nullable |
| `account.phone` | `string` | yes | nullable |
| `account.emailVerified` | `boolean` | yes | - |
| `account.phoneVerified` | `boolean` | yes | - |
| `account.lastLoginAt` | `string` | yes | nullable |
| `customer` | `{ id: string; code: string; name: string; companyName: null \| string; type: "BUSINESS" \| "INDIVIDUAL"; currency: string; }` | yes | - |
| `customer.id` | `string` | yes | - |
| `customer.code` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.currency` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.verifyRegistration({
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string",
  "code": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/verify" \
  -H "Content-Type: application/json" \
  -d '{
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string",
  "code": "string"
}'
```

## POST /api/v1/customer-auth/otp/request

### Request Otp

- SDK Method: `sdk.customerAuth.requestOtp`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `identifier` | `string` | yes | - |
| `purpose` | `"PASSWORD_RESET" \| "REGISTER_VERIFY" \| "SIGN_IN"` | no | enum: PASSWORD_RESET, REGISTER_VERIFY, SIGN_IN |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `sent` | `boolean` | yes | - |
| `organizationId` | `string` | yes | - |
| `organizationSlug` | `string` | yes | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `purpose` | `"PASSWORD_RESET" \| "REGISTER_VERIFY" \| "SIGN_IN"` | yes | enum: PASSWORD_RESET, REGISTER_VERIFY, SIGN_IN |
| `destinationMasked` | `string` | yes | - |
| `expiresInSeconds` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.requestOtp({
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string",
  "purpose": "PASSWORD_RESET"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/otp/request" \
  -H "Content-Type: application/json" \
  -d '{
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string",
  "purpose": "PASSWORD_RESET"
}'
```

## POST /api/v1/customer-auth/otp/verify

### Verify Otp Sign In

- SDK Method: `sdk.customerAuth.verifyOtpSignIn`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `identifier` | `string` | yes | - |
| `code` | `string` | yes | - |
| `purpose` | `"REGISTER_VERIFY" \| "SIGN_IN"` | no | enum: REGISTER_VERIFY, SIGN_IN |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `tokenType` | `"Bearer"` | yes | - |
| `accessToken` | `string` | yes | - |
| `expiresIn` | `number` | yes | - |
| `expiresAt` | `string` | yes | - |
| `refreshToken` | `string` | yes | - |
| `refreshExpiresAt` | `string` | yes | - |
| `refreshMaxAgeSeconds` | `number` | yes | - |
| `organization` | `{ id: string; slug: string; name: string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `account` | `{ id: string; status: "ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"; email: null \| string; phone: null \| string; emailVerifi...` | yes | - |
| `account.id` | `string` | yes | - |
| `account.status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `account.email` | `string` | yes | nullable |
| `account.phone` | `string` | yes | nullable |
| `account.emailVerified` | `boolean` | yes | - |
| `account.phoneVerified` | `boolean` | yes | - |
| `account.lastLoginAt` | `string` | yes | nullable |
| `customer` | `{ id: string; code: string; name: string; companyName: null \| string; type: "BUSINESS" \| "INDIVIDUAL"; currency: string; }` | yes | - |
| `customer.id` | `string` | yes | - |
| `customer.code` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.currency` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.verifyOtpSignIn({
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string",
  "code": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/otp/verify" \
  -H "Content-Type: application/json" \
  -d '{
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string",
  "code": "string"
}'
```

## POST /api/v1/customer-auth/login

### Login With Password

- SDK Method: `sdk.customerAuth.loginWithPassword`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `identifier` | `string` | no | - |
| `email` | `string` | no | - |
| `phone` | `string` | no | - |
| `password` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `tokenType` | `"Bearer"` | yes | - |
| `accessToken` | `string` | yes | - |
| `expiresIn` | `number` | yes | - |
| `expiresAt` | `string` | yes | - |
| `refreshToken` | `string` | yes | - |
| `refreshExpiresAt` | `string` | yes | - |
| `refreshMaxAgeSeconds` | `number` | yes | - |
| `organization` | `{ id: string; slug: string; name: string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `account` | `{ id: string; status: "ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"; email: null \| string; phone: null \| string; emailVerifi...` | yes | - |
| `account.id` | `string` | yes | - |
| `account.status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `account.email` | `string` | yes | nullable |
| `account.phone` | `string` | yes | nullable |
| `account.emailVerified` | `boolean` | yes | - |
| `account.phoneVerified` | `boolean` | yes | - |
| `account.lastLoginAt` | `string` | yes | nullable |
| `customer` | `{ id: string; code: string; name: string; companyName: null \| string; type: "BUSINESS" \| "INDIVIDUAL"; currency: string; }` | yes | - |
| `customer.id` | `string` | yes | - |
| `customer.code` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.currency` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.loginWithPassword({
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "identifier": "string",
  "email": "ops@acme.co.ke",
  "phone": "254712345678",
  "password": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/login" \
  -H "Content-Type: application/json" \
  -d '{
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "identifier": "string",
  "email": "ops@acme.co.ke",
  "phone": "254712345678",
  "password": "string"
}'
```

## POST /api/v1/customer-auth/password/forgot

### Forgot Password

- SDK Method: `sdk.customerAuth.forgotPassword`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `identifier` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `sent` | `boolean` | yes | - |
| `organizationId` | `string` | yes | - |
| `organizationSlug` | `string` | yes | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `purpose` | `"PASSWORD_RESET" \| "REGISTER_VERIFY" \| "SIGN_IN"` | yes | enum: PASSWORD_RESET, REGISTER_VERIFY, SIGN_IN |
| `destinationMasked` | `string` | yes | - |
| `expiresInSeconds` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.forgotPassword({
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/password/forgot" \
  -H "Content-Type: application/json" \
  -d '{
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string"
}'
```

## POST /api/v1/customer-auth/password/reset

### Reset Password

- SDK Method: `sdk.customerAuth.resetPassword`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `identifier` | `string` | yes | - |
| `code` | `string` | yes | - |
| `newPassword` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reset` | `boolean` | yes | - |
| `organizationId` | `string` | yes | - |
| `accountId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.resetPassword({
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string",
  "code": "string",
  "newPassword": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/password/reset" \
  -H "Content-Type: application/json" \
  -d '{
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "channel": "EMAIL",
  "identifier": "string",
  "code": "string",
  "newPassword": "string"
}'
```

## POST /api/v1/customer-auth/refresh

### Refresh

- SDK Method: `sdk.customerAuth.refresh`
- Auth Mode: `optional`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `refreshToken` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `tokenType` | `"Bearer"` | yes | - |
| `accessToken` | `string` | yes | - |
| `expiresIn` | `number` | yes | - |
| `expiresAt` | `string` | yes | - |
| `refreshToken` | `string` | yes | - |
| `refreshExpiresAt` | `string` | yes | - |
| `refreshMaxAgeSeconds` | `number` | yes | - |
| `organization` | `{ id: string; slug: string; name: string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `account` | `{ id: string; status: "ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"; email: null \| string; phone: null \| string; emailVerifi...` | yes | - |
| `account.id` | `string` | yes | - |
| `account.status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `account.email` | `string` | yes | nullable |
| `account.phone` | `string` | yes | nullable |
| `account.emailVerified` | `boolean` | yes | - |
| `account.phoneVerified` | `boolean` | yes | - |
| `account.lastLoginAt` | `string` | yes | nullable |
| `customer` | `{ id: string; code: string; name: string; companyName: null \| string; type: "BUSINESS" \| "INDIVIDUAL"; currency: string; }` | yes | - |
| `customer.id` | `string` | yes | - |
| `customer.code` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.currency` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.refresh({
  "refreshToken": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/refresh" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "refreshToken": "string"
}'
```

## POST /api/v1/customer-auth/logout

### Logout

- SDK Method: `sdk.customerAuth.logout`
- Auth Mode: `optional`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `refreshToken` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `loggedOut` | `boolean` | yes | - |
| `revokedSessions` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.logout({
  "refreshToken": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/logout" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "refreshToken": "string"
}'
```

## POST /api/v1/customer-auth/logout-all

### Logout All

- SDK Method: `sdk.customerAuth.logoutAll`
- Auth Mode: `customer`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `loggedOutAll` | `boolean` | yes | - |
| `revokedSessions` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.logoutAll();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/logout-all" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-auth/sessions

### List Sessions

- SDK Method: `sdk.customerAuth.listSessions`
- Auth Mode: `customer`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `customerAccountId` | `string` | yes | - |
| `items` | `({ isCurrent: boolean; createdAt: string; expiresAt: string; id: string; ipAddress: null \| string; lastUsedAt: string; userAgent: null \| ...` | yes | - |
| `items.isCurrent` | `boolean` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.expiresAt` | `string` | yes | - |
| `items.id` | `string` | yes | - |
| `items.ipAddress` | `string` | yes | nullable |
| `items.lastUsedAt` | `string` | yes | - |
| `items.userAgent` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.listSessions();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-auth/sessions" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## DELETE /api/v1/customer-auth/sessions/:sessionId

### Revoke Session

- SDK Method: `sdk.customerAuth.revokeSession`
- Auth Mode: `customer`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `sessionId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `revoked` | `boolean` | yes | - |
| `sessionId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.revokeSession("sessionId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/customer-auth/sessions/{sessionId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/customer-auth/exchange/issue

### Issue Exchange Code

- SDK Method: `sdk.customerAuth.issueExchangeCode`
- Auth Mode: `customer`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `redirectTo` | `string` | yes | - |
| `state` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `expiresIn` | `number` | yes | - |
| `redirectUrl` | `string` | yes | - |
| `redirectOrigin` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.issueExchangeCode({
  "redirectTo": "string",
  "state": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/exchange/issue" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "redirectTo": "string",
  "state": "string"
}'
```

## POST /api/v1/customer-auth/exchange/redeem

### Redeem Exchange Code

- SDK Method: `sdk.customerAuth.redeemExchangeCode`
- Auth Mode: `public`
- Controller: `CustomerAuthController` (`apps/api/src/customer-auth/customer-auth.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `organizationSlug` | `string` | no | - |
| `code` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `tokenType` | `"Bearer"` | yes | - |
| `accessToken` | `string` | yes | - |
| `expiresIn` | `number` | yes | - |
| `expiresAt` | `string` | yes | - |
| `refreshToken` | `string` | yes | - |
| `refreshExpiresAt` | `string` | yes | - |
| `refreshMaxAgeSeconds` | `number` | yes | - |
| `organization` | `{ id: string; slug: string; name: string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `account` | `{ id: string; status: "ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"; email: null \| string; phone: null \| string; emailVerifi...` | yes | - |
| `account.id` | `string` | yes | - |
| `account.status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `account.email` | `string` | yes | nullable |
| `account.phone` | `string` | yes | nullable |
| `account.emailVerified` | `boolean` | yes | - |
| `account.phoneVerified` | `boolean` | yes | - |
| `account.lastLoginAt` | `string` | yes | nullable |
| `customer` | `{ id: string; code: string; name: string; companyName: null \| string; type: "BUSINESS" \| "INDIVIDUAL"; currency: string; }` | yes | - |
| `customer.id` | `string` | yes | - |
| `customer.code` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.currency` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerAuth.redeemExchangeCode({
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "code": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-auth/exchange/redeem" \
  -H "Content-Type: application/json" \
  -d '{
  "organizationId": "organization_01J9XYZ",
  "organizationSlug": "acme-roasters",
  "code": "string"
}'
```
