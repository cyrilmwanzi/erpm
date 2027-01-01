# Locations & Warehouses API Reference

> Scace REST API namespace `sdk.locations` (Catalog & Inventory) — 6 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.locations`
- HTML URL: https://docs.scace.io/api/locations
- Markdown URL: https://docs.scace.io/api/locations.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/locations` | `sdk.locations.createLocation` | organization |
| GET | `/api/v1/locations` | `sdk.locations.listLocations` | organization |
| GET | `/api/v1/locations/:locationId` | `sdk.locations.getLocation` | organization |
| PATCH | `/api/v1/locations/:locationId` | `sdk.locations.updateLocation` | organization |
| POST | `/api/v1/locations/:locationId/archive` | `sdk.locations.archiveLocation` | organization |
| POST | `/api/v1/locations/:locationId/restore` | `sdk.locations.restoreLocation` | organization |

## POST /api/v1/locations

### Create Location

- SDK Method: `sdk.locations.createLocation`
- Auth Mode: `organization`
- Required Permissions: `location:[create]`
- Controller: `LocationsController` (`apps/api/src/locations/locations.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `status` | `"ACTIVE" \| "INACTIVE"` | no | enum: ACTIVE, INACTIVE |
| `isDefault` | `boolean` | no | - |
| `addressLine1` | `string` | no | nullable |
| `addressLine2` | `string` | no | nullable |
| `city` | `string` | no | nullable |
| `state` | `string` | no | nullable |
| `postalCode` | `string` | no | nullable |
| `country` | `string` | no | nullable |
| `timezone` | `string` | no | nullable |
| `latitude` | `number` | no | nullable |
| `longitude` | `number` | no | nullable |
| `geofenceRadiusMeters` | `number` | no | nullable |
| `phone` | `string` | no | nullable |
| `email` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `isDefault` | `boolean` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `addressLine2` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `timezone` | `string` | yes | nullable |
| `latitude` | `number` | yes | nullable |
| `longitude` | `number` | yes | nullable |
| `geofenceRadiusMeters` | `number` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.locations.createLocation({
  "code": "string",
  "name": "Acme Operations",
  "type": "RETAIL_STORE",
  "status": "ACTIVE",
  "isDefault": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/locations" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "type": "RETAIL_STORE",
  "status": "ACTIVE",
  "isDefault": true
}'
```

## GET /api/v1/locations

### List Locations

- SDK Method: `sdk.locations.listLocations`
- Auth Mode: `organization`
- Required Permissions: `location:[read]`
- Controller: `LocationsController` (`apps/api/src/locations/locations.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `type` | `"RETAIL_STORE" \| "WAREHOUSE"` | no | enum: RETAIL_STORE, WAREHOUSE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | no | enum: ACTIVE, ARCHIVED, INACTIVE |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; code: string; name: string; type: "RETAIL_STORE" \| "WAREHOUSE"; status: "ACTIVE" \| "ARCHIVED" \| "I...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.code` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `items.status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `items.isDefault` | `boolean` | yes | - |
| `items.addressLine1` | `string` | yes | nullable |
| `items.addressLine2` | `string` | yes | nullable |
| `items.city` | `string` | yes | nullable |
| `items.state` | `string` | yes | nullable |
| `items.postalCode` | `string` | yes | nullable |
| `items.country` | `string` | yes | nullable |
| `items.timezone` | `string` | yes | nullable |
| `items.latitude` | `number` | yes | nullable |
| `items.longitude` | `number` | yes | nullable |
| `items.geofenceRadiusMeters` | `number` | yes | nullable |
| `items.phone` | `string` | yes | nullable |
| `items.email` | `string` | yes | nullable |
| `items.metadata` | `JsonValue` | yes | - |
| `items.createdByUserId` | `string` | yes | nullable |
| `items.updatedByUserId` | `string` | yes | nullable |
| `items.archivedAt` | `string` | yes | nullable |
| `items.archivedByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.locations.listLocations({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/locations" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/locations/:locationId

### Get Location

- SDK Method: `sdk.locations.getLocation`
- Auth Mode: `organization`
- Required Permissions: `location:[read]`
- Controller: `LocationsController` (`apps/api/src/locations/locations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `locationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `isDefault` | `boolean` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `addressLine2` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `timezone` | `string` | yes | nullable |
| `latitude` | `number` | yes | nullable |
| `longitude` | `number` | yes | nullable |
| `geofenceRadiusMeters` | `number` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.locations.getLocation("locationId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/locations/{locationId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/locations/:locationId

### Update Location

- SDK Method: `sdk.locations.updateLocation`
- Auth Mode: `organization`
- Required Permissions: `location:[update]`
- Controller: `LocationsController` (`apps/api/src/locations/locations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `locationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | no | - |
| `type` | `"RETAIL_STORE" \| "WAREHOUSE"` | no | enum: RETAIL_STORE, WAREHOUSE |
| `status` | `"ACTIVE" \| "INACTIVE"` | no | enum: ACTIVE, INACTIVE |
| `isDefault` | `boolean` | no | - |
| `addressLine1` | `string` | no | nullable |
| `addressLine2` | `string` | no | nullable |
| `city` | `string` | no | nullable |
| `state` | `string` | no | nullable |
| `postalCode` | `string` | no | nullable |
| `country` | `string` | no | nullable |
| `timezone` | `string` | no | nullable |
| `latitude` | `number` | no | nullable |
| `longitude` | `number` | no | nullable |
| `geofenceRadiusMeters` | `number` | no | nullable |
| `phone` | `string` | no | nullable |
| `email` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `isDefault` | `boolean` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `addressLine2` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `timezone` | `string` | yes | nullable |
| `latitude` | `number` | yes | nullable |
| `longitude` | `number` | yes | nullable |
| `geofenceRadiusMeters` | `number` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.locations.updateLocation("locationId", {
  "code": "string",
  "name": "Acme Operations",
  "type": "RETAIL_STORE",
  "status": "ACTIVE",
  "isDefault": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/locations/{locationId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "type": "RETAIL_STORE",
  "status": "ACTIVE",
  "isDefault": true
}'
```

## POST /api/v1/locations/:locationId/archive

### Archive Location

- SDK Method: `sdk.locations.archiveLocation`
- Auth Mode: `organization`
- Required Permissions: `location:[archive]`
- Controller: `LocationsController` (`apps/api/src/locations/locations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `locationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `isDefault` | `boolean` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `addressLine2` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `timezone` | `string` | yes | nullable |
| `latitude` | `number` | yes | nullable |
| `longitude` | `number` | yes | nullable |
| `geofenceRadiusMeters` | `number` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.locations.archiveLocation("locationId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/locations/{locationId}/archive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/locations/:locationId/restore

### Restore Location

- SDK Method: `sdk.locations.restoreLocation`
- Auth Mode: `organization`
- Required Permissions: `location:[archive]`
- Controller: `LocationsController` (`apps/api/src/locations/locations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `locationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "INACTIVE"` | no | enum: ACTIVE, INACTIVE |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `type` | `"RETAIL_STORE" \| "WAREHOUSE"` | yes | enum: RETAIL_STORE, WAREHOUSE |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `isDefault` | `boolean` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `addressLine2` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `timezone` | `string` | yes | nullable |
| `latitude` | `number` | yes | nullable |
| `longitude` | `number` | yes | nullable |
| `geofenceRadiusMeters` | `number` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.locations.restoreLocation("locationId", {
  "status": "ACTIVE",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/locations/{locationId}/restore" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ACTIVE",
  "reason": "string"
}'
```
