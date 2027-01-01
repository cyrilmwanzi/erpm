# Health Probes API Reference

> Scace REST API namespace `sdk.health` (Platform & Observability) — 3 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.health`
- HTML URL: https://docs.scace.io/api/health
- Markdown URL: https://docs.scace.io/api/health.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/health/live` | `sdk.health.live` | public |
| GET | `/api/v1/health/ready` | `sdk.health.ready` | public |
| GET | `/api/v1/health` | `sdk.health.check` | public |

## GET /api/v1/health/live

### Live

- SDK Method: `sdk.health.live`
- Auth Mode: `public`
- Controller: `HealthController` (`apps/api/src/health/health.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `string` | yes | - |
| `timestamp` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.health.live();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/health/live"
```

## GET /api/v1/health/ready

### Ready

- SDK Method: `sdk.health.ready`
- Auth Mode: `public`
- Controller: `HealthController` (`apps/api/src/health/health.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"degraded" \| "ok"` | yes | enum: degraded, ok |
| `message` | `string` | yes | - |
| `timestamp` | `string` | yes | - |
| `services` | `{ postgres: "down" \| "up"; redis: "down" \| "up"; rustfs: "down" \| "up"; temporal: "disabled" \| "down" \| "up"; }` | yes | - |
| `services.postgres` | `"down" \| "up"` | yes | enum: down, up |
| `services.redis` | `"down" \| "up"` | yes | enum: down, up |
| `services.rustfs` | `"down" \| "up"` | yes | enum: down, up |
| `services.temporal` | `"disabled" \| "down" \| "up"` | yes | enum: disabled, down, up |
| `errors` | `Record<string, string>` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.health.ready();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/health/ready"
```

## GET /api/v1/health

### Check

- SDK Method: `sdk.health.check`
- Auth Mode: `public`
- Controller: `HealthController` (`apps/api/src/health/health.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"degraded" \| "ok"` | yes | enum: degraded, ok |
| `message` | `string` | yes | - |
| `timestamp` | `string` | yes | - |
| `services` | `{ postgres: "down" \| "up"; redis: "down" \| "up"; rustfs: "down" \| "up"; temporal: "disabled" \| "down" \| "up"; }` | yes | - |
| `services.postgres` | `"down" \| "up"` | yes | enum: down, up |
| `services.redis` | `"down" \| "up"` | yes | enum: down, up |
| `services.rustfs` | `"down" \| "up"` | yes | enum: down, up |
| `services.temporal` | `"disabled" \| "down" \| "up"` | yes | enum: disabled, down, up |
| `errors` | `Record<string, string>` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.health.check();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/health"
```
