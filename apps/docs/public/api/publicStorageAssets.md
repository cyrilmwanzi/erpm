# Public Storage Assets API Reference

> Scace REST API namespace `sdk.publicStorageAssets` (API Reference) — 1 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.publicStorageAssets`
- HTML URL: https://docs.scace.io/api/publicStorageAssets
- Markdown URL: https://docs.scace.io/api/publicStorageAssets.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/storage/assets/:objectId` | `sdk.publicStorageAssets.streamPublicAsset` | public |

## GET /api/v1/storage/assets/:objectId

### Stream Public Asset

- SDK Method: `sdk.publicStorageAssets.streamPublicAsset`
- Auth Mode: `public`
- Controller: `PublicStorageAssetsController` (`apps/api/src/storage/storage.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `objectId` | `string` |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.publicStorageAssets.streamPublicAsset("objectId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/storage/assets/{objectId}"
```
