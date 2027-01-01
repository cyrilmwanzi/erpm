# Observability API Reference

> Scace REST API namespace `sdk.observability` (Platform & Observability) — 3 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.observability`
- HTML URL: https://docs.scace.io/api/observability
- Markdown URL: https://docs.scace.io/api/observability.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/observability/status` | `sdk.observability.getStatus` | organization |
| GET | `/api/v1/observability/feature-flags` | `sdk.observability.getAllFeatureFlags` | organization |
| GET | `/api/v1/observability/feature-flags/:key` | `sdk.observability.getFeatureFlag` | organization |

## GET /api/v1/observability/status

### Get Status

- SDK Method: `sdk.observability.getStatus`
- Auth Mode: `organization`
- Required Permissions: `organizationSettings:[read]`
- Controller: `ObservabilityController` (`apps/api/src/observability/observability.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `requestId` | `string` | yes | nullable |
| `sentry` | `{ enabled: boolean; environment: string; release: null \| string; capture4xx: boolean; tracesSampleRate: number; }` | yes | - |
| `sentry.enabled` | `boolean` | yes | - |
| `sentry.environment` | `string` | yes | - |
| `sentry.release` | `string` | yes | nullable |
| `sentry.capture4xx` | `boolean` | yes | - |
| `sentry.tracesSampleRate` | `number` | yes | - |
| `posthog` | `{ enabled: boolean; host: string; localEvaluationConfigured: boolean; }` | yes | - |
| `posthog.enabled` | `boolean` | yes | - |
| `posthog.host` | `string` | yes | - |
| `posthog.localEvaluationConfigured` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.observability.getStatus();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/observability/status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/observability/feature-flags

### Get All Feature Flags

- SDK Method: `sdk.observability.getAllFeatureFlags`
- Auth Mode: `organization`
- Controller: `ObservabilityController` (`apps/api/src/observability/observability.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `keys` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `enabled` | `boolean` | yes | - |
| `flags` | `Record<string, string \| boolean>` | yes | - |
| `payloads` | `Record<string, unknown>` | yes | - |
| `organizationId` | `string` | yes | - |
| `userId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.observability.getAllFeatureFlags({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/observability/feature-flags" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/observability/feature-flags/:key

### Get Feature Flag

- SDK Method: `sdk.observability.getFeatureFlag`
- Auth Mode: `organization`
- Controller: `ObservabilityController` (`apps/api/src/observability/observability.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `key` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `key` | `string` | yes | - |
| `enabled` | `boolean` | yes | - |
| `variant` | `string` | yes | nullable |
| `payload` | `unknown` | yes | - |
| `evaluated` | `boolean` | yes | - |
| `source` | `"noop" \| "posthog"` | yes | enum: noop, posthog |
| `organizationId` | `string` | yes | - |
| `userId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.observability.getFeatureFlag("key");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/observability/feature-flags/{key}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
