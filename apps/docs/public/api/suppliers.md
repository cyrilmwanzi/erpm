# Suppliers API Reference

> Scace REST API namespace `sdk.suppliers` (Supply Chain & Production) — 9 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.suppliers`
- HTML URL: https://docs.scace.io/api/suppliers
- Markdown URL: https://docs.scace.io/api/suppliers.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/suppliers` | `sdk.suppliers.createSupplier` | organization |
| GET | `/api/v1/suppliers` | `sdk.suppliers.listSuppliers` | organization |
| GET | `/api/v1/suppliers/:supplierId` | `sdk.suppliers.getSupplier` | organization |
| PATCH | `/api/v1/suppliers/:supplierId` | `sdk.suppliers.updateSupplier` | organization |
| POST | `/api/v1/suppliers/:supplierId/archive` | `sdk.suppliers.archiveSupplier` | organization |
| POST | `/api/v1/suppliers/:supplierId/restore` | `sdk.suppliers.restoreSupplier` | organization |
| GET | `/api/v1/suppliers/:supplierId/items` | `sdk.suppliers.listSupplierItems` | organization |
| PUT | `/api/v1/suppliers/:supplierId/items` | `sdk.suppliers.upsertSupplierItem` | organization |
| DELETE | `/api/v1/suppliers/:supplierId/items/:itemId` | `sdk.suppliers.removeSupplierItem` | organization |

## POST /api/v1/suppliers

### Create Supplier

- SDK Method: `sdk.suppliers.createSupplier`
- Auth Mode: `organization`
- Required Permissions: `supplier:[create]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `status` | `"ACTIVE" \| "INACTIVE"` | no | enum: ACTIVE, INACTIVE |
| `email` | `string` | no | nullable |
| `phone` | `string` | no | nullable |
| `website` | `string` | no | nullable |
| `taxId` | `string` | no | nullable |
| `paymentTermsDays` | `number` | no | - |
| `currency` | `string` | no | - |
| `leadTimeDays` | `number` | no | - |
| `addressLine1` | `string` | no | nullable |
| `city` | `string` | no | nullable |
| `state` | `string` | no | nullable |
| `postalCode` | `string` | no | nullable |
| `country` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `website` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `paymentTermsDays` | `number` | yes | - |
| `currency` | `string` | yes | - |
| `leadTimeDays` | `number` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.suppliers.createSupplier({
  "code": "string",
  "name": "Acme Operations",
  "status": "ACTIVE",
  "email": "ops@acme.co.ke",
  "phone": "254712345678"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/suppliers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "status": "ACTIVE",
  "email": "ops@acme.co.ke",
  "phone": "254712345678"
}'
```

## GET /api/v1/suppliers

### List Suppliers

- SDK Method: `sdk.suppliers.listSuppliers`
- Auth Mode: `organization`
- Required Permissions: `supplier:[read]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | no | enum: ACTIVE, ARCHIVED, INACTIVE |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; code: string; name: string; status: "ACTIVE" \| "ARCHIVED" \| "INACTIVE"; email: null \| string; phon...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.code` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `items.email` | `string` | yes | nullable |
| `items.phone` | `string` | yes | nullable |
| `items.website` | `string` | yes | nullable |
| `items.taxId` | `string` | yes | nullable |
| `items.paymentTermsDays` | `number` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.leadTimeDays` | `number` | yes | - |
| `items.addressLine1` | `string` | yes | nullable |
| `items.city` | `string` | yes | nullable |
| `items.state` | `string` | yes | nullable |
| `items.postalCode` | `string` | yes | nullable |
| `items.country` | `string` | yes | nullable |
| `items.notes` | `string` | yes | nullable |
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
const result = await sdk.suppliers.listSuppliers({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/suppliers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/suppliers/:supplierId

### Get Supplier

- SDK Method: `sdk.suppliers.getSupplier`
- Auth Mode: `organization`
- Required Permissions: `supplier:[read]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `supplierId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `website` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `paymentTermsDays` | `number` | yes | - |
| `currency` | `string` | yes | - |
| `leadTimeDays` | `number` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.suppliers.getSupplier("supplierId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/suppliers/{supplierId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/suppliers/:supplierId

### Update Supplier

- SDK Method: `sdk.suppliers.updateSupplier`
- Auth Mode: `organization`
- Required Permissions: `supplier:[update]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `supplierId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | no | - |
| `status` | `"ACTIVE" \| "INACTIVE"` | no | enum: ACTIVE, INACTIVE |
| `email` | `string` | no | nullable |
| `phone` | `string` | no | nullable |
| `website` | `string` | no | nullable |
| `taxId` | `string` | no | nullable |
| `paymentTermsDays` | `number` | no | - |
| `currency` | `string` | no | - |
| `leadTimeDays` | `number` | no | - |
| `addressLine1` | `string` | no | nullable |
| `city` | `string` | no | nullable |
| `state` | `string` | no | nullable |
| `postalCode` | `string` | no | nullable |
| `country` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `website` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `paymentTermsDays` | `number` | yes | - |
| `currency` | `string` | yes | - |
| `leadTimeDays` | `number` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.suppliers.updateSupplier("supplierId", {
  "code": "string",
  "name": "Acme Operations",
  "status": "ACTIVE",
  "email": "ops@acme.co.ke",
  "phone": "254712345678"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/suppliers/{supplierId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "status": "ACTIVE",
  "email": "ops@acme.co.ke",
  "phone": "254712345678"
}'
```

## POST /api/v1/suppliers/:supplierId/archive

### Archive Supplier

- SDK Method: `sdk.suppliers.archiveSupplier`
- Auth Mode: `organization`
- Required Permissions: `supplier:[archive]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `supplierId` | `string` |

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
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `website` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `paymentTermsDays` | `number` | yes | - |
| `currency` | `string` | yes | - |
| `leadTimeDays` | `number` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.suppliers.archiveSupplier("supplierId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/suppliers/{supplierId}/archive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/suppliers/:supplierId/restore

### Restore Supplier

- SDK Method: `sdk.suppliers.restoreSupplier`
- Auth Mode: `organization`
- Required Permissions: `supplier:[archive]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `supplierId` | `string` |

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
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `website` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `paymentTermsDays` | `number` | yes | - |
| `currency` | `string` | yes | - |
| `leadTimeDays` | `number` | yes | - |
| `addressLine1` | `string` | yes | nullable |
| `city` | `string` | yes | nullable |
| `state` | `string` | yes | nullable |
| `postalCode` | `string` | yes | nullable |
| `country` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `archivedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.suppliers.restoreSupplier("supplierId", {
  "status": "ACTIVE",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/suppliers/{supplierId}/restore" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ACTIVE",
  "reason": "string"
}'
```

## GET /api/v1/suppliers/:supplierId/items

### List Supplier Items

- SDK Method: `sdk.suppliers.listSupplierItems`
- Auth Mode: `organization`
- Required Permissions: `supplier:[read]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `supplierId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `supplier` | `{ code: string; currency: string; id: string; name: string; }` | yes | - |
| `supplier.code` | `string` | yes | - |
| `supplier.currency` | `string` | yes | - |
| `supplier.id` | `string` | yes | - |
| `supplier.name` | `string` | yes | - |
| `items` | `(({ item: { id: string; name: string; sku: string; status: "ACTIVE" \| "ARCHIVED" \| "DRAFT"; type: "CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL"...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.suppliers.listSupplierItems("supplierId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/suppliers/{supplierId}/items" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/suppliers/:supplierId/items

### Upsert Supplier Item

- SDK Method: `sdk.suppliers.upsertSupplierItem`
- Auth Mode: `organization`
- Required Permissions: `supplier:[update]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `supplierId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `itemId` | `string` | yes | - |
| `packId` | `string` | no | nullable |
| `supplierSku` | `string` | no | nullable |
| `unitCostCents` | `number` | yes | - |
| `currency` | `string` | no | - |
| `minOrderQty` | `number` | no | - |
| `leadTimeDays` | `number` | no | nullable |
| `isPreferred` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ item: { id: string; name: string; sku: string; unitOfMeasure: string; }; pack: null | { code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }; }) & ({ id: string; organizationId: string; supplierId: string; itemId: string; packId: null | string; supplierSku: null | string; unitCostCents: number; currency: string; minOrderQty: number; leadTimeDays: null | number; isPreferred: boolean; isActive: boolean; notes: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.suppliers.upsertSupplierItem("supplierId", {
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "supplierSku": "ESP-250G",
  "unitCostCents": 25000,
  "currency": "KES"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/suppliers/{supplierId}/items" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "itemId": "item_01J9XYZ",
  "packId": "pack_01J9XYZ",
  "supplierSku": "ESP-250G",
  "unitCostCents": 25000,
  "currency": "KES"
}'
```

## DELETE /api/v1/suppliers/:supplierId/items/:itemId

### Remove Supplier Item

- SDK Method: `sdk.suppliers.removeSupplierItem`
- Auth Mode: `organization`
- Required Permissions: `supplier:[update]`
- Controller: `SuppliersController` (`apps/api/src/procurement/suppliers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `supplierId` | `string` |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.suppliers.removeSupplierItem("supplierId", "itemId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/suppliers/{supplierId}/items/{itemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
