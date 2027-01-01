# Object Storage API Reference

> Scace REST API namespace `sdk.storage` (Platform & Observability) — 11 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.storage`
- HTML URL: https://docs.scace.io/api/storage
- Markdown URL: https://docs.scace.io/api/storage.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/storage/quota` | `sdk.storage.getQuota` | organization |
| PATCH | `/api/v1/storage/quota` | `sdk.storage.updateQuota` | organization |
| POST | `/api/v1/storage/uploads/presign` | `sdk.storage.createPresignedUpload` | organization |
| POST | `/api/v1/storage/objects` | `sdk.storage.uploadDirect` | organization |
| POST | `/api/v1/storage/objects/:objectId/complete` | `sdk.storage.completeUpload` | organization |
| GET | `/api/v1/storage/objects` | `sdk.storage.listObjects` | organization |
| GET | `/api/v1/storage/objects/:objectId` | `sdk.storage.getObjectMetadata` | organization |
| GET | `/api/v1/storage/objects/:objectId/download-url` | `sdk.storage.getPresignedDownloadUrl` | organization |
| GET | `/api/v1/storage/objects/:objectId/content` | `sdk.storage.downloadDirect` | organization |
| PATCH | `/api/v1/storage/objects/:objectId` | `sdk.storage.updateObject` | organization |
| DELETE | `/api/v1/storage/objects/:objectId` | `sdk.storage.deleteObject` | organization |

## GET /api/v1/storage/quota

### Get Quota

- SDK Method: `sdk.storage.getQuota`
- Auth Mode: `organization`
- Required Permissions: `storage:[read]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `bucket` | `string` | yes | - |
| `quotaBytes` | `number` | yes | - |
| `usedBytes` | `number` | yes | - |
| `pendingBytes` | `number` | yes | - |
| `reservedBytes` | `number` | yes | - |
| `remainingBytes` | `number` | yes | - |
| `objectCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.getQuota();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/storage/quota" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/storage/quota

### Update Quota

- SDK Method: `sdk.storage.updateQuota`
- Auth Mode: `organization`
- Required Permissions: `storage:[manage]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `storageQuotaBytes` | `number` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `bucket` | `string` | yes | - |
| `quotaBytes` | `number` | yes | - |
| `usedBytes` | `number` | yes | - |
| `pendingBytes` | `number` | yes | - |
| `reservedBytes` | `number` | yes | - |
| `remainingBytes` | `number` | yes | - |
| `objectCount` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.updateQuota({
  "storageQuotaBytes": 1
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/storage/quota" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "storageQuotaBytes": 1
}'
```

## POST /api/v1/storage/uploads/presign

### Create Presigned Upload

- SDK Method: `sdk.storage.createPresignedUpload`
- Auth Mode: `organization`
- Required Permissions: `storage:[upload]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `filename` | `string` | yes | - |
| `mimeType` | `string` | yes | - |
| `sizeBytes` | `number` | yes | - |
| `entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | no | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `entityId` | `string` | no | nullable |
| `tags` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `object` | `{ id: string; organizationId: string; bucket: string; objectKey: string; originalName: string; mimeType: string; sizeBytes: number; etag:...` | yes | - |
| `object.id` | `string` | yes | - |
| `object.organizationId` | `string` | yes | - |
| `object.bucket` | `string` | yes | - |
| `object.objectKey` | `string` | yes | - |
| `object.originalName` | `string` | yes | - |
| `object.mimeType` | `string` | yes | - |
| `object.sizeBytes` | `number` | yes | - |
| `object.etag` | `string` | yes | nullable |
| `object.status` | `"DELETED" \| "PENDING" \| "READY"` | yes | enum: DELETED, PENDING, READY |
| `object.entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | yes | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, REPORT_RUN, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `object.entityId` | `string` | yes | nullable |
| `object.uploadedByUserId` | `string` | yes | nullable |
| `object.tags` | `string[]` | yes | - |
| `object.metadata` | `unknown` | yes | - |
| `object.completedAt` | `string` | yes | nullable |
| `object.deletedAt` | `string` | yes | nullable |
| `object.createdAt` | `string` | yes | - |
| `object.updatedAt` | `string` | yes | - |
| `upload` | `{ method: "PUT"; url: string; expiresInSeconds: number; headers: { "Content-Type": string; }; }` | yes | - |
| `upload.method` | `"PUT"` | yes | - |
| `upload.url` | `string` | yes | - |
| `upload.expiresInSeconds` | `number` | yes | - |
| `upload.headers` | `{ "Content-Type": string; }` | yes | - |
| `upload.headers.Content-Type` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.createPresignedUpload({
  "filename": "Acme Operations",
  "mimeType": "string",
  "sizeBytes": 1,
  "entityType": "CUSTOMER",
  "entityId": "entity_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/storage/uploads/presign" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "filename": "Acme Operations",
  "mimeType": "string",
  "sizeBytes": 1,
  "entityType": "CUSTOMER",
  "entityId": "entity_01J9XYZ"
}'
```

## POST /api/v1/storage/objects

### Upload Direct

- SDK Method: `sdk.storage.uploadDirect`
- Auth Mode: `organization`
- Required Permissions: `storage:[upload]`
- Content Type: `multipart/form-data`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `file` | `BinaryFile` | yes | - |
| `filename` | `string` | no | - |
| `mimeType` | `string` | no | - |
| `entityType` | `"ORGANIZATION" \| "ITEM" \| "VENDOR_BILL" \| "PURCHASE_ORDER" \| "GOODS_RECEIPT" \| "STOCK_LOT" \| "PRODUCTION_BATCH" \| "SUPPLIER" \| "CUSTOMER"...` | no | enum: ORGANIZATION, ITEM, VENDOR_BILL, PURCHASE_ORDER, GOODS_RECEIPT, STOCK_LOT, PRODUCTION_BATCH, SUPPLIER, CUSTOMER, ORDER, SALES_INVOICE, PAYMENT_RECEIPT, DELIVERY_PROOF, THIRD_PARTY_SHIPMENT |
| `entityId` | `string` | no | nullable |
| `tags` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `bucket` | `string` | yes | - |
| `objectKey` | `string` | yes | - |
| `originalName` | `string` | yes | - |
| `mimeType` | `string` | yes | - |
| `sizeBytes` | `number` | yes | - |
| `etag` | `string` | yes | nullable |
| `status` | `"DELETED" \| "PENDING" \| "READY"` | yes | enum: DELETED, PENDING, READY |
| `entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | yes | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, REPORT_RUN, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `entityId` | `string` | yes | nullable |
| `uploadedByUserId` | `string` | yes | nullable |
| `tags` | `string[]` | yes | - |
| `metadata` | `unknown` | yes | - |
| `completedAt` | `string` | yes | nullable |
| `deletedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.uploadDirect();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/storage/objects" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/storage/objects/:objectId/complete

### Complete Upload

- SDK Method: `sdk.storage.completeUpload`
- Auth Mode: `organization`
- Required Permissions: `storage:[upload]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `objectId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `bucket` | `string` | yes | - |
| `objectKey` | `string` | yes | - |
| `originalName` | `string` | yes | - |
| `mimeType` | `string` | yes | - |
| `sizeBytes` | `number` | yes | - |
| `etag` | `string` | yes | nullable |
| `status` | `"DELETED" \| "PENDING" \| "READY"` | yes | enum: DELETED, PENDING, READY |
| `entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | yes | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, REPORT_RUN, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `entityId` | `string` | yes | nullable |
| `uploadedByUserId` | `string` | yes | nullable |
| `tags` | `string[]` | yes | - |
| `metadata` | `unknown` | yes | - |
| `completedAt` | `string` | yes | nullable |
| `deletedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.completeUpload("objectId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/storage/objects/{objectId}/complete" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/storage/objects

### List Objects

- SDK Method: `sdk.storage.listObjects`
- Auth Mode: `organization`
- Required Permissions: `storage:[read]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | no | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `entityId` | `string` | no | - |
| `status` | `"DELETED" \| "PENDING" \| "READY"` | no | enum: DELETED, PENDING, READY |
| `mimeType` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; organizationId: string; bucket: string; objectKey: string; originalName: string; mimeType: string; sizeBytes: number; etag...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.bucket` | `string` | yes | - |
| `items.objectKey` | `string` | yes | - |
| `items.originalName` | `string` | yes | - |
| `items.mimeType` | `string` | yes | - |
| `items.sizeBytes` | `number` | yes | - |
| `items.etag` | `string` | yes | nullable |
| `items.status` | `"DELETED" \| "PENDING" \| "READY"` | yes | enum: DELETED, PENDING, READY |
| `items.entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | yes | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, REPORT_RUN, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `items.entityId` | `string` | yes | nullable |
| `items.uploadedByUserId` | `string` | yes | nullable |
| `items.tags` | `string[]` | yes | - |
| `items.metadata` | `unknown` | yes | - |
| `items.completedAt` | `string` | yes | nullable |
| `items.deletedAt` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.listObjects({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/storage/objects" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/storage/objects/:objectId

### Get Object Metadata

- SDK Method: `sdk.storage.getObjectMetadata`
- Auth Mode: `organization`
- Required Permissions: `storage:[read]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `objectId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `bucket` | `string` | yes | - |
| `objectKey` | `string` | yes | - |
| `originalName` | `string` | yes | - |
| `mimeType` | `string` | yes | - |
| `sizeBytes` | `number` | yes | - |
| `etag` | `string` | yes | nullable |
| `status` | `"DELETED" \| "PENDING" \| "READY"` | yes | enum: DELETED, PENDING, READY |
| `entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | yes | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, REPORT_RUN, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `entityId` | `string` | yes | nullable |
| `uploadedByUserId` | `string` | yes | nullable |
| `tags` | `string[]` | yes | - |
| `metadata` | `unknown` | yes | - |
| `completedAt` | `string` | yes | nullable |
| `deletedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.getObjectMetadata("objectId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/storage/objects/{objectId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/storage/objects/:objectId/download-url

### Get Presigned Download Url

- SDK Method: `sdk.storage.getPresignedDownloadUrl`
- Auth Mode: `organization`
- Required Permissions: `storage:[read]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `objectId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `disposition` | `"attachment" \| "inline"` | no | enum: attachment, inline |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `url` | `string` | yes | - |
| `expiresInSeconds` | `number` | yes | - |
| `object` | `{ id: string; organizationId: string; bucket: string; objectKey: string; originalName: string; mimeType: string; sizeBytes: number; etag:...` | yes | - |
| `object.id` | `string` | yes | - |
| `object.organizationId` | `string` | yes | - |
| `object.bucket` | `string` | yes | - |
| `object.objectKey` | `string` | yes | - |
| `object.originalName` | `string` | yes | - |
| `object.mimeType` | `string` | yes | - |
| `object.sizeBytes` | `number` | yes | - |
| `object.etag` | `string` | yes | nullable |
| `object.status` | `"DELETED" \| "PENDING" \| "READY"` | yes | enum: DELETED, PENDING, READY |
| `object.entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | yes | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, REPORT_RUN, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `object.entityId` | `string` | yes | nullable |
| `object.uploadedByUserId` | `string` | yes | nullable |
| `object.tags` | `string[]` | yes | - |
| `object.metadata` | `unknown` | yes | - |
| `object.completedAt` | `string` | yes | nullable |
| `object.deletedAt` | `string` | yes | nullable |
| `object.createdAt` | `string` | yes | - |
| `object.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.getPresignedDownloadUrl("objectId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/storage/objects/{objectId}/download-url" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/storage/objects/:objectId/content

### Download Direct

- SDK Method: `sdk.storage.downloadDirect`
- Auth Mode: `organization`
- Required Permissions: `storage:[read]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `objectId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `disposition` | `"attachment" \| "inline"` | no | enum: attachment, inline |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.storage.downloadDirect("objectId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/storage/objects/{objectId}/content" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/storage/objects/:objectId

### Update Object

- SDK Method: `sdk.storage.updateObject`
- Auth Mode: `organization`
- Required Permissions: `storage:[upload]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `objectId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | no | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `entityId` | `string` | no | nullable |
| `tags` | `string[]` | no | - |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `bucket` | `string` | yes | - |
| `objectKey` | `string` | yes | - |
| `originalName` | `string` | yes | - |
| `mimeType` | `string` | yes | - |
| `sizeBytes` | `number` | yes | - |
| `etag` | `string` | yes | nullable |
| `status` | `"DELETED" \| "PENDING" \| "READY"` | yes | enum: DELETED, PENDING, READY |
| `entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | yes | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, REPORT_RUN, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `entityId` | `string` | yes | nullable |
| `uploadedByUserId` | `string` | yes | nullable |
| `tags` | `string[]` | yes | - |
| `metadata` | `unknown` | yes | - |
| `completedAt` | `string` | yes | nullable |
| `deletedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.updateObject("objectId", {
  "entityType": "CUSTOMER",
  "entityId": "entity_01J9XYZ",
  "tags": [
    "string"
  ],
  "metadata": {}
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/storage/objects/{objectId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "entityType": "CUSTOMER",
  "entityId": "entity_01J9XYZ",
  "tags": [
    "string"
  ],
  "metadata": {}
}'
```

## DELETE /api/v1/storage/objects/:objectId

### Delete Object

- SDK Method: `sdk.storage.deleteObject`
- Auth Mode: `organization`
- Required Permissions: `storage:[delete]`
- Controller: `StorageController` (`apps/api/src/storage/storage.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `objectId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `bucket` | `string` | yes | - |
| `objectKey` | `string` | yes | - |
| `originalName` | `string` | yes | - |
| `mimeType` | `string` | yes | - |
| `sizeBytes` | `number` | yes | - |
| `etag` | `string` | yes | nullable |
| `status` | `"DELETED" \| "PENDING" \| "READY"` | yes | enum: DELETED, PENDING, READY |
| `entityType` | `"CUSTOMER" \| "DELIVERY_PROOF" \| "GOODS_RECEIPT" \| "GOODS_RECEIPT_LINE" \| "ITEM" \| "ORDER" \| "ORGANIZATION" \| "PAYMENT_RECEIPT" \| "PRODUCT...` | yes | enum: CUSTOMER, DELIVERY_PROOF, GOODS_RECEIPT, GOODS_RECEIPT_LINE, ITEM, ORDER, ORGANIZATION, PAYMENT_RECEIPT, PRODUCTION_BATCH, PRODUCTION_OPERATION, PRODUCTION_QC_CHECKPOINT, PURCHASE_ORDER, REPORT_RUN, SALES_INVOICE, STOCK_LOT, SUPPLIER, THIRD_PARTY_SHIPMENT, VENDOR_BILL |
| `entityId` | `string` | yes | nullable |
| `uploadedByUserId` | `string` | yes | nullable |
| `tags` | `string[]` | yes | - |
| `metadata` | `unknown` | yes | - |
| `completedAt` | `string` | yes | nullable |
| `deletedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.storage.deleteObject("objectId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/storage/objects/{objectId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
