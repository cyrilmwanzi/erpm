# Customer Self-Service Portal API Reference

> Scace REST API namespace `sdk.customerPortal` (Customer Portal) — 29 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.customerPortal`
- HTML URL: https://docs.scace.io/api/customerPortal
- Markdown URL: https://docs.scace.io/api/customerPortal.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/customer-portal/catalog` | `sdk.customerPortal.listCatalog` | customer |
| GET | `/api/v1/customer-portal/catalog/:itemId` | `sdk.customerPortal.getCatalogItem` | customer |
| GET | `/api/v1/customer-portal/profile` | `sdk.customerPortal.getProfile` | customer |
| PATCH | `/api/v1/customer-portal/profile` | `sdk.customerPortal.updateProfile` | customer |
| POST | `/api/v1/customer-portal/profile/change-password` | `sdk.customerPortal.changePassword` | customer |
| POST | `/api/v1/customer-portal/profile/contact/request-otp` | `sdk.customerPortal.requestContactOtp` | customer |
| POST | `/api/v1/customer-portal/profile/contact/verify-otp` | `sdk.customerPortal.verifyContactOtp` | customer |
| GET | `/api/v1/customer-portal/orders` | `sdk.customerPortal.listOrders` | customer |
| GET | `/api/v1/customer-portal/orders/:orderId` | `sdk.customerPortal.getOrder` | customer |
| GET | `/api/v1/customer-portal/invoices` | `sdk.customerPortal.listInvoices` | customer |
| GET | `/api/v1/customer-portal/invoices/:invoiceId` | `sdk.customerPortal.getInvoice` | customer |
| GET | `/api/v1/customer-portal/invoices/:invoiceId/html` | `sdk.customerPortal.getInvoiceHtml` | customer |
| GET | `/api/v1/customer-portal/invoices/:invoiceId/pdf` | `sdk.customerPortal.getInvoicePdf` | customer |
| GET | `/api/v1/customer-portal/receipts` | `sdk.customerPortal.listReceipts` | customer |
| GET | `/api/v1/customer-portal/receipts/:receiptId` | `sdk.customerPortal.getReceipt` | customer |
| GET | `/api/v1/customer-portal/receipts/:receiptId/html` | `sdk.customerPortal.getReceiptHtml` | customer |
| GET | `/api/v1/customer-portal/receipts/:receiptId/pdf` | `sdk.customerPortal.getReceiptPdf` | customer |
| GET | `/api/v1/customer-portal/orders/:orderId/receipt/html` | `sdk.customerPortal.getOrderReceiptHtml` | customer |
| GET | `/api/v1/customer-portal/orders/:orderId/receipt/pdf` | `sdk.customerPortal.getOrderReceiptPdf` | customer |
| GET | `/api/v1/customer-portal/deliveries` | `sdk.customerPortal.listDeliveries` | customer |
| GET | `/api/v1/customer-portal/deliveries/:fulfillmentId` | `sdk.customerPortal.getDelivery` | customer |
| GET | `/api/v1/customer-portal/purchase-orders` | `sdk.customerPortal.listPurchaseOrders` | customer |
| GET | `/api/v1/customer-portal/purchase-orders/:poId` | `sdk.customerPortal.getPurchaseOrder` | customer |
| POST | `/api/v1/customer-portal/purchase-orders` | `sdk.customerPortal.submitPurchaseOrder` | customer |
| POST | `/api/v1/customer-portal/purchase-orders/:poId/cancel` | `sdk.customerPortal.cancelPurchaseOrder` | customer |
| POST | `/api/v1/customer-portal/availability` | `sdk.customerPortal.checkAvailability` | customer |
| GET | `/api/v1/customer-portal/slots` | `sdk.customerPortal.listAvailableSlots` | customer |
| POST | `/api/v1/customer-portal/orders` | `sdk.customerPortal.submitCustomOrPreorder` | customer |
| GET | `/api/v1/customer-portal/orders/:orderId/tracking` | `sdk.customerPortal.getOrderTracking` | customer |

## GET /api/v1/customer-portal/catalog

### List Catalog

- SDK Method: `sdk.customerPortal.listCatalog`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `type` | `"CONSUMABLE" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | no | enum: CONSUMABLE, RAW_MATERIAL, SELLABLE, SERVICE |
| `variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | no | enum: STANDARD, TEMPLATE, VARIANT |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ currency: string; description: null \| string; id: string; name: string; parentItemId: null \| string; salePriceCents: number; sku: stri...` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.description` | `string` | yes | nullable |
| `items.id` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.parentItemId` | `string` | yes | nullable |
| `items.salePriceCents` | `number` | yes | - |
| `items.sku` | `string` | yes | - |
| `items.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `items.unitOfMeasure` | `string` | yes | - |
| `items.variantAttributes` | `{ option: { code: string; id: string; name: string; }; optionValue: { code: string; id: string; label: string; swatchHex: JsonValue; }; }[]` | yes | - |
| `items.variantAttributes.option` | `{ code: string; id: string; name: string; }` | yes | - |
| `items.variantAttributes.option.code` | `string` | yes | - |
| `items.variantAttributes.option.id` | `string` | yes | - |
| `items.variantAttributes.option.name` | `string` | yes | - |
| `items.variantAttributes.optionValue` | `{ code: string; id: string; label: string; swatchHex: JsonValue; }` | yes | - |
| `items.variantAttributes.optionValue.code` | `string` | yes | - |
| `items.variantAttributes.optionValue.id` | `string` | yes | - |
| `items.variantAttributes.optionValue.label` | `string` | yes | - |
| `items.variantAttributes.optionValue.swatchHex` | `JsonValue` | yes | - |
| `items.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `items.variants` | `{ currency: string; id: string; name: string; salePriceCents: number; sku: string; variantAttributes: { option: JsonValue; optionValue: J...` | yes | - |
| `items.variants.currency` | `string` | yes | - |
| `items.variants.id` | `string` | yes | - |
| `items.variants.name` | `string` | yes | - |
| `items.variants.salePriceCents` | `number` | yes | - |
| `items.variants.sku` | `string` | yes | - |
| `items.variants.variantAttributes` | `{ option: JsonValue; optionValue: JsonValue; }[]` | yes | - |
| `items.variants.variantAttributes.option` | `JsonValue` | yes | - |
| `items.variants.variantAttributes.optionValue` | `JsonValue` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.listCatalog({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/catalog" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/catalog/:itemId

### Get Catalog Item

- SDK Method: `sdk.customerPortal.getCatalogItem`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `itemId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `item` | `{ addonGroups: ({ id: string; code: string; name: string; description: null \| string; selectionMode: "MULTIPLE" \| "SINGLE"; minSelections...` | yes | - |
| `item.addonGroups` | `({ id: string; code: string; name: string; description: null \| string; selectionMode: "MULTIPLE" \| "SINGLE"; minSelections: number; maxSe...` | yes | - |
| `item.addonGroups.id` | `string` | yes | - |
| `item.addonGroups.code` | `string` | yes | - |
| `item.addonGroups.name` | `string` | yes | - |
| `item.addonGroups.description` | `string` | yes | nullable |
| `item.addonGroups.selectionMode` | `"MULTIPLE" \| "SINGLE"` | yes | enum: MULTIPLE, SINGLE |
| `item.addonGroups.minSelections` | `number` | yes | - |
| `item.addonGroups.maxSelections` | `number` | yes | nullable |
| `item.addonGroups.isRequired` | `boolean` | yes | - |
| `item.addonGroups.includedFreeSelections` | `number` | yes | - |
| `item.addonGroups.sortOrder` | `number` | yes | - |
| `item.addonGroups.options` | `{ id: string; code: string; name: string; description: JsonValue; priceDeltaCents: number; chargeScope: JsonValue; maxQuantity: number; i...` | yes | - |
| `item.addonGroups.options.id` | `string` | yes | - |
| `item.addonGroups.options.code` | `string` | yes | - |
| `item.addonGroups.options.name` | `string` | yes | - |
| `item.addonGroups.options.description` | `JsonValue` | yes | - |
| `item.addonGroups.options.priceDeltaCents` | `number` | yes | - |
| `item.addonGroups.options.chargeScope` | `JsonValue` | yes | - |
| `item.addonGroups.options.maxQuantity` | `number` | yes | - |
| `item.addonGroups.options.isDefault` | `boolean` | yes | - |
| `item.addonGroups.options.sortOrder` | `number` | yes | - |
| `item.currency` | `string` | yes | - |
| `item.description` | `string` | yes | nullable |
| `item.id` | `string` | yes | - |
| `item.name` | `string` | yes | - |
| `item.packs` | `{ code: string; id: string; name: string; unitOfMeasure: string; unitsPerPack: number; }[]` | yes | - |
| `item.packs.code` | `string` | yes | - |
| `item.packs.id` | `string` | yes | - |
| `item.packs.name` | `string` | yes | - |
| `item.packs.unitOfMeasure` | `string` | yes | - |
| `item.packs.unitsPerPack` | `number` | yes | - |
| `item.parentItem` | `{ id: string; name: string; salePriceCents: number; sku: string; }` | yes | nullable |
| `item.parentItem.id` | `string` | yes | - |
| `item.parentItem.name` | `string` | yes | - |
| `item.parentItem.salePriceCents` | `number` | yes | - |
| `item.parentItem.sku` | `string` | yes | - |
| `item.parentItemId` | `string` | yes | nullable |
| `item.salePriceCents` | `number` | yes | - |
| `item.sku` | `string` | yes | - |
| `item.type` | `"CONSUMABLE" \| "MERCH" \| "RAW_MATERIAL" \| "SELLABLE" \| "SERVICE"` | yes | enum: CONSUMABLE, MERCH, RAW_MATERIAL, SELLABLE, SERVICE |
| `item.unitOfMeasure` | `string` | yes | - |
| `item.variantAttributes` | `({ option: { code: string; id: string; name: string; }; optionValue: { code: string; id: string; label: string; swatchHex: null \| string;...` | yes | - |
| `item.variantAttributes.option` | `{ code: string; id: string; name: string; }` | yes | - |
| `item.variantAttributes.option.code` | `string` | yes | - |
| `item.variantAttributes.option.id` | `string` | yes | - |
| `item.variantAttributes.option.name` | `string` | yes | - |
| `item.variantAttributes.optionValue` | `{ code: string; id: string; label: string; swatchHex: null \| string; }` | yes | - |
| `item.variantAttributes.optionValue.code` | `string` | yes | - |
| `item.variantAttributes.optionValue.id` | `string` | yes | - |
| `item.variantAttributes.optionValue.label` | `string` | yes | - |
| `item.variantAttributes.optionValue.swatchHex` | `string` | yes | nullable |
| `item.variantKind` | `"STANDARD" \| "TEMPLATE" \| "VARIANT"` | yes | enum: STANDARD, TEMPLATE, VARIANT |
| `item.variants` | `{ currency: string; id: string; name: string; salePriceCents: number; sku: string; variantAttributes: { option: { code: JsonValue; id: Js...` | yes | - |
| `item.variants.currency` | `string` | yes | - |
| `item.variants.id` | `string` | yes | - |
| `item.variants.name` | `string` | yes | - |
| `item.variants.salePriceCents` | `number` | yes | - |
| `item.variants.sku` | `string` | yes | - |
| `item.variants.variantAttributes` | `{ option: { code: JsonValue; id: JsonValue; name: JsonValue; }; optionValue: { code: JsonValue; id: JsonValue; label: JsonValue; swatchHe...` | yes | - |
| `item.variants.variantAttributes.option` | `{ code: JsonValue; id: JsonValue; name: JsonValue; }` | yes | - |
| `item.variants.variantAttributes.optionValue` | `{ code: JsonValue; id: JsonValue; label: JsonValue; swatchHex: JsonValue; }` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getCatalogItem("itemId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/catalog/{itemId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/profile

### Get Profile

- SDK Method: `sdk.customerPortal.getProfile`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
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
| `account.hasPassword` | `boolean` | yes | - |
| `account.lastLoginAt` | `string` | yes | nullable |
| `account.createdAt` | `string` | yes | - |
| `account.updatedAt` | `string` | yes | - |
| `customer` | `{ billingAddressLine1: null \| string; billingAddressLine2: null \| string; billingCity: null \| string; billingCountry: null \| string; bill...` | yes | - |
| `customer.billingAddressLine1` | `string` | yes | nullable |
| `customer.billingAddressLine2` | `string` | yes | nullable |
| `customer.billingCity` | `string` | yes | nullable |
| `customer.billingCountry` | `string` | yes | nullable |
| `customer.billingPostalCode` | `string` | yes | nullable |
| `customer.billingState` | `string` | yes | nullable |
| `customer.code` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.createdAt` | `string` | yes | - |
| `customer.currency` | `string` | yes | - |
| `customer.email` | `string` | yes | nullable |
| `customer.id` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.paymentTermsDays` | `number` | yes | - |
| `customer.phone` | `string` | yes | nullable |
| `customer.shippingAddressLine1` | `string` | yes | nullable |
| `customer.shippingAddressLine2` | `string` | yes | nullable |
| `customer.shippingCity` | `string` | yes | nullable |
| `customer.shippingCountry` | `string` | yes | nullable |
| `customer.shippingPostalCode` | `string` | yes | nullable |
| `customer.shippingState` | `string` | yes | nullable |
| `customer.status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `customer.taxId` | `string` | yes | nullable |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getProfile();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/profile" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PATCH /api/v1/customer-portal/profile

### Update Profile

- SDK Method: `sdk.customerPortal.updateProfile`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `companyName` | `string` | no | nullable |
| `taxId` | `string` | no | nullable |
| `billingAddressLine1` | `string` | no | nullable |
| `billingAddressLine2` | `string` | no | nullable |
| `billingCity` | `string` | no | nullable |
| `billingState` | `string` | no | nullable |
| `billingPostalCode` | `string` | no | nullable |
| `billingCountry` | `string` | no | nullable |
| `shippingAddressLine1` | `string` | no | nullable |
| `shippingAddressLine2` | `string` | no | nullable |
| `shippingCity` | `string` | no | nullable |
| `shippingState` | `string` | no | nullable |
| `shippingPostalCode` | `string` | no | nullable |
| `shippingCountry` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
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
| `account.hasPassword` | `boolean` | yes | - |
| `account.lastLoginAt` | `string` | yes | nullable |
| `account.createdAt` | `string` | yes | - |
| `account.updatedAt` | `string` | yes | - |
| `customer` | `{ billingAddressLine1: null \| string; billingAddressLine2: null \| string; billingCity: null \| string; billingCountry: null \| string; bill...` | yes | - |
| `customer.billingAddressLine1` | `string` | yes | nullable |
| `customer.billingAddressLine2` | `string` | yes | nullable |
| `customer.billingCity` | `string` | yes | nullable |
| `customer.billingCountry` | `string` | yes | nullable |
| `customer.billingPostalCode` | `string` | yes | nullable |
| `customer.billingState` | `string` | yes | nullable |
| `customer.code` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.createdAt` | `string` | yes | - |
| `customer.currency` | `string` | yes | - |
| `customer.email` | `string` | yes | nullable |
| `customer.id` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.paymentTermsDays` | `number` | yes | - |
| `customer.phone` | `string` | yes | nullable |
| `customer.shippingAddressLine1` | `string` | yes | nullable |
| `customer.shippingAddressLine2` | `string` | yes | nullable |
| `customer.shippingCity` | `string` | yes | nullable |
| `customer.shippingCountry` | `string` | yes | nullable |
| `customer.shippingPostalCode` | `string` | yes | nullable |
| `customer.shippingState` | `string` | yes | nullable |
| `customer.status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `customer.taxId` | `string` | yes | nullable |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.updateProfile({
  "name": "Acme Operations",
  "companyName": "Acme Operations",
  "taxId": "tax_01J9XYZ",
  "billingAddressLine1": "string",
  "billingAddressLine2": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/customer-portal/profile" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "companyName": "Acme Operations",
  "taxId": "tax_01J9XYZ",
  "billingAddressLine1": "string",
  "billingAddressLine2": "string"
}'
```

## POST /api/v1/customer-portal/profile/change-password

### Change Password

- SDK Method: `sdk.customerPortal.changePassword`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `currentPassword` | `string` | no | - |
| `newPassword` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `changed` | `boolean` | yes | - |
| `revokedOtherSessions` | `number` | yes | - |
| `tokenType` | `string` | yes | - |
| `accessToken` | `string` | yes | - |
| `expiresIn` | `number` | yes | - |
| `expiresAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.changePassword({
  "currentPassword": "string",
  "newPassword": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-portal/profile/change-password" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "currentPassword": "string",
  "newPassword": "string"
}'
```

## POST /api/v1/customer-portal/profile/contact/request-otp

### Request Contact Otp

- SDK Method: `sdk.customerPortal.requestContactOtp`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `identifier` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `sent` | `boolean` | yes | - |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `destinationMasked` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `expiresInSeconds` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.requestContactOtp({
  "channel": "EMAIL",
  "identifier": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-portal/profile/contact/request-otp" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "channel": "EMAIL",
  "identifier": "string"
}'
```

## POST /api/v1/customer-portal/profile/contact/verify-otp

### Verify Contact Otp

- SDK Method: `sdk.customerPortal.verifyContactOtp`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `channel` | `"EMAIL" \| "PHONE"` | yes | enum: EMAIL, PHONE |
| `identifier` | `string` | yes | - |
| `code` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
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
| `account.hasPassword` | `boolean` | yes | - |
| `account.lastLoginAt` | `string` | yes | nullable |
| `account.createdAt` | `string` | yes | - |
| `account.updatedAt` | `string` | yes | - |
| `customer` | `{ billingAddressLine1: null \| string; billingAddressLine2: null \| string; billingCity: null \| string; billingCountry: null \| string; bill...` | yes | - |
| `customer.billingAddressLine1` | `string` | yes | nullable |
| `customer.billingAddressLine2` | `string` | yes | nullable |
| `customer.billingCity` | `string` | yes | nullable |
| `customer.billingCountry` | `string` | yes | nullable |
| `customer.billingPostalCode` | `string` | yes | nullable |
| `customer.billingState` | `string` | yes | nullable |
| `customer.code` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.createdAt` | `string` | yes | - |
| `customer.currency` | `string` | yes | - |
| `customer.email` | `string` | yes | nullable |
| `customer.id` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.paymentTermsDays` | `number` | yes | - |
| `customer.phone` | `string` | yes | nullable |
| `customer.shippingAddressLine1` | `string` | yes | nullable |
| `customer.shippingAddressLine2` | `string` | yes | nullable |
| `customer.shippingCity` | `string` | yes | nullable |
| `customer.shippingCountry` | `string` | yes | nullable |
| `customer.shippingPostalCode` | `string` | yes | nullable |
| `customer.shippingState` | `string` | yes | nullable |
| `customer.status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `customer.taxId` | `string` | yes | nullable |
| `customer.type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `customer.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.verifyContactOtp({
  "channel": "EMAIL",
  "identifier": "string",
  "code": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-portal/profile/contact/verify-otp" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "channel": "EMAIL",
  "identifier": "string",
  "code": "string"
}'
```

## GET /api/v1/customer-portal/orders

### List Orders

- SDK Method: `sdk.customerPortal.listOrders`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED"` | no | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `items` | `({ _count: { invoices: number; lines: number; }; cancelReason: null \| string; cancelledAt: null \| string; channel: "B2B" \| "PORTAL" \| "PO...` | yes | - |
| `items._count` | `{ invoices: number; lines: number; }` | yes | - |
| `items._count.invoices` | `number` | yes | - |
| `items._count.lines` | `number` | yes | - |
| `items.cancelReason` | `string` | yes | nullable |
| `items.cancelledAt` | `string` | yes | nullable |
| `items.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `items.completedAt` | `string` | yes | nullable |
| `items.confirmedAt` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.customerPoNumber` | `string` | yes | nullable |
| `items.discountTotalCents` | `number` | yes | - |
| `items.fulfilledAt` | `string` | yes | nullable |
| `items.id` | `string` | yes | - |
| `items.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.notes` | `string` | yes | nullable |
| `items.orderNumber` | `string` | yes | - |
| `items.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `items.paidAmountCents` | `number` | yes | - |
| `items.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `items.scheduledTargetAt` | `string` | yes | nullable |
| `items.slotWindowEnd` | `string` | yes | nullable |
| `items.slotWindowStart` | `string` | yes | nullable |
| `items.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `items.subtotalCents` | `number` | yes | - |
| `items.taxCents` | `number` | yes | - |
| `items.totalCents` | `number` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.listOrders({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/orders" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/orders/:orderId

### Get Order

- SDK Method: `sdk.customerPortal.getOrder`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cancelReason` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `completedAt` | `string` | yes | nullable |
| `confirmedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `currency` | `string` | yes | - |
| `customerPoNumber` | `string` | yes | nullable |
| `customerPurchaseOrderId` | `string` | yes | nullable |
| `discountTotalCents` | `number` | yes | - |
| `fulfilledAt` | `string` | yes | nullable |
| `fulfillment` | `{ deliveredAt: null \| string; deliveryMode: null \| "IN_HOUSE" \| "THIRD_PARTY"; deliveryStage: "ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED"...` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `fulfillment.deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | yes | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `fulfillment.deliveryWindowEnd` | `string` | yes | nullable |
| `fulfillment.deliveryWindowStart` | `string` | yes | nullable |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.outForDeliveryAt` | `string` | yes | nullable |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `id` | `string` | yes | - |
| `invoices` | `({ currency: string; dueAt: null \| string; id: string; invoiceNumber: string; issuedAt: null \| string; paidAmountCents: number; paidAt: n...` | yes | - |
| `invoices.currency` | `string` | yes | - |
| `invoices.dueAt` | `string` | yes | nullable |
| `invoices.id` | `string` | yes | - |
| `invoices.invoiceNumber` | `string` | yes | - |
| `invoices.issuedAt` | `string` | yes | nullable |
| `invoices.paidAmountCents` | `number` | yes | - |
| `invoices.paidAt` | `string` | yes | nullable |
| `invoices.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `invoices.totalCents` | `number` | yes | - |
| `lines` | `({ addons: ({ chargeScope: "FLAT_PER_LINE" \| "PER_UNIT"; groupCode: string; groupName: string; id: string; optionCode: string; optionName...` | yes | - |
| `lines.addons` | `({ chargeScope: "FLAT_PER_LINE" \| "PER_UNIT"; groupCode: string; groupName: string; id: string; optionCode: string; optionName: string; p...` | yes | - |
| `lines.addons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.addons.groupCode` | `string` | yes | - |
| `lines.addons.groupName` | `string` | yes | - |
| `lines.addons.id` | `string` | yes | - |
| `lines.addons.optionCode` | `string` | yes | - |
| `lines.addons.optionName` | `string` | yes | - |
| `lines.addons.productionInstructions` | `string` | yes | nullable |
| `lines.addons.quantity` | `number` | yes | - |
| `lines.addons.totalPriceDeltaCents` | `number` | yes | - |
| `lines.addons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.customNotes` | `string` | yes | nullable |
| `lines.customizationSpecs` | `JsonValue` | yes | - |
| `lines.description` | `string` | yes | nullable |
| `lines.discountCents` | `number` | yes | - |
| `lines.fulfilledQty` | `number` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.lineTotalCents` | `number` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.requestedDueAt` | `string` | yes | nullable |
| `lines.sku` | `string` | yes | - |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.unitPriceCents` | `number` | yes | - |
| `lines.unitsPerPack` | `number` | yes | - |
| `location` | `{ code: string; id: string; name: string; }` | yes | - |
| `location.code` | `string` | yes | - |
| `location.id` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `notes` | `string` | yes | nullable |
| `orderNumber` | `string` | yes | - |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `paidAmountCents` | `number` | yes | - |
| `planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `scheduledTargetAt` | `string` | yes | nullable |
| `slotWindowEnd` | `string` | yes | nullable |
| `slotWindowStart` | `string` | yes | nullable |
| `status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getOrder("orderId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/orders/{orderId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/invoices

### List Invoices

- SDK Method: `sdk.customerPortal.listInvoices`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | no | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `items` | `({ balanceDueCents: number; createdAt: string; currency: string; customerPoNumber: null \| string; customerPurchaseOrderId: null \| string;...` | yes | - |
| `items.balanceDueCents` | `number` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.customerPoNumber` | `string` | yes | nullable |
| `items.customerPurchaseOrderId` | `string` | yes | nullable |
| `items.discountTotalCents` | `number` | yes | - |
| `items.dueAt` | `string` | yes | nullable |
| `items.id` | `string` | yes | - |
| `items.invoiceNumber` | `string` | yes | - |
| `items.issuedAt` | `string` | yes | nullable |
| `items.order` | `{ id: string; orderNumber: string; }` | yes | nullable |
| `items.order.id` | `string` | yes | - |
| `items.order.orderNumber` | `string` | yes | - |
| `items.orderId` | `string` | yes | nullable |
| `items.paidAmountCents` | `number` | yes | - |
| `items.paidAt` | `string` | yes | nullable |
| `items.paymentTermsDays` | `number` | yes | - |
| `items.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `items.subtotalCents` | `number` | yes | - |
| `items.taxCents` | `number` | yes | - |
| `items.totalCents` | `number` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.voidedAt` | `string` | yes | nullable |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.listInvoices({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/invoices" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/invoices/:invoiceId

### Get Invoice

- SDK Method: `sdk.customerPortal.getInvoice`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `balanceDueCents` | `number` | yes | - |
| `createdAt` | `string` | yes | - |
| `currency` | `string` | yes | - |
| `customer` | `{ billingAddressLine1: null \| string; billingAddressLine2: null \| string; billingCity: null \| string; billingCountry: null \| string; bill...` | yes | nullable |
| `customer.billingAddressLine1` | `string` | yes | nullable |
| `customer.billingAddressLine2` | `string` | yes | nullable |
| `customer.billingCity` | `string` | yes | nullable |
| `customer.billingCountry` | `string` | yes | nullable |
| `customer.billingPostalCode` | `string` | yes | nullable |
| `customer.billingState` | `string` | yes | nullable |
| `customer.code` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.email` | `string` | yes | nullable |
| `customer.id` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.phone` | `string` | yes | nullable |
| `customer.taxId` | `string` | yes | nullable |
| `customerPoNumber` | `string` | yes | nullable |
| `customerPurchaseOrderId` | `string` | yes | nullable |
| `customerSnapshot` | `JsonValue` | yes | - |
| `discountTotalCents` | `number` | yes | - |
| `dueAt` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `invoiceNumber` | `string` | yes | - |
| `issuedAt` | `string` | yes | nullable |
| `lines` | `({ description: string; discountCents: number; id: string; lineTotalCents: number; quantity: number; sku: null \| string; unitOfMeasure: s...` | yes | - |
| `lines.description` | `string` | yes | - |
| `lines.discountCents` | `number` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.lineTotalCents` | `number` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.sku` | `string` | yes | nullable |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.unitPriceCents` | `number` | yes | - |
| `notes` | `string` | yes | nullable |
| `order` | `{ id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"; }` | yes | nullable |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `orderId` | `string` | yes | nullable |
| `organizationSnapshot` | `JsonValue` | yes | - |
| `paidAmountCents` | `number` | yes | - |
| `paidAt` | `string` | yes | nullable |
| `paymentTermsDays` | `number` | yes | - |
| `payments` | `({ amountAppliedCents: number; currency: string; id: string; method: "CASH" \| "MPESA"; paymentNumber: string; receipt: null \| { id: strin...` | yes | - |
| `payments.amountAppliedCents` | `number` | yes | - |
| `payments.currency` | `string` | yes | - |
| `payments.id` | `string` | yes | - |
| `payments.method` | `"CASH" \| "MPESA"` | yes | enum: CASH, MPESA |
| `payments.paymentNumber` | `string` | yes | - |
| `payments.receipt` | `{ id: string; issuedAt: string; receiptNumber: string; }` | yes | nullable |
| `payments.receipt.id` | `string` | yes | - |
| `payments.receipt.issuedAt` | `string` | yes | - |
| `payments.receipt.receiptNumber` | `string` | yes | - |
| `payments.receivedAt` | `string` | yes | - |
| `payments.status` | `"COMPLETED" \| "VOIDED"` | yes | enum: COMPLETED, VOIDED |
| `status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `updatedAt` | `string` | yes | - |
| `voidReason` | `string` | yes | nullable |
| `voidedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getInvoice("invoiceId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/invoices/{invoiceId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/invoices/:invoiceId/html

### Get Invoice Html

- SDK Method: `sdk.customerPortal.getInvoiceHtml`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getInvoiceHtml("invoiceId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/invoices/{invoiceId}/html" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/invoices/:invoiceId/pdf

### Get Invoice Pdf

- SDK Method: `sdk.customerPortal.getInvoicePdf`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getInvoicePdf("invoiceId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/invoices/{invoiceId}/pdf" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/receipts

### List Receipts

- SDK Method: `sdk.customerPortal.listReceipts`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `orderId` | `string` | no | - |
| `salesInvoiceId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `items` | `({ cashTenderedCents: number; changeGivenCents: number; channel: "B2B" \| "PORTAL" \| "POS"; currency: string; id: string; issuedAt: string...` | yes | - |
| `items.cashTenderedCents` | `number` | yes | - |
| `items.changeGivenCents` | `number` | yes | - |
| `items.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `items.currency` | `string` | yes | - |
| `items.id` | `string` | yes | - |
| `items.issuedAt` | `string` | yes | - |
| `items.order` | `{ id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"; }` | yes | nullable |
| `items.order.id` | `string` | yes | - |
| `items.order.orderNumber` | `string` | yes | - |
| `items.order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `items.payment` | `{ amountAppliedCents: number; id: string; method: "CASH" \| "MPESA"; paymentNumber: string; receivedAt: string; reference: null \| string; ...` | yes | - |
| `items.payment.amountAppliedCents` | `number` | yes | - |
| `items.payment.id` | `string` | yes | - |
| `items.payment.method` | `"CASH" \| "MPESA"` | yes | enum: CASH, MPESA |
| `items.payment.paymentNumber` | `string` | yes | - |
| `items.payment.receivedAt` | `string` | yes | - |
| `items.payment.reference` | `string` | yes | nullable |
| `items.payment.status` | `"COMPLETED" \| "VOIDED"` | yes | enum: COMPLETED, VOIDED |
| `items.receiptNumber` | `string` | yes | - |
| `items.salesInvoice` | `{ id: string; invoiceNumber: string; status: "DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"; }` | yes | nullable |
| `items.salesInvoice.id` | `string` | yes | - |
| `items.salesInvoice.invoiceNumber` | `string` | yes | - |
| `items.salesInvoice.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `items.totalCents` | `number` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.listReceipts({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/receipts" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/receipts/:receiptId

### Get Receipt

- SDK Method: `sdk.customerPortal.getReceipt`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `receiptId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cashTenderedCents` | `number` | yes | - |
| `changeGivenCents` | `number` | yes | - |
| `channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `currency` | `string` | yes | - |
| `customer` | `{ code: string; companyName: null \| string; email: null \| string; id: string; name: string; phone: null \| string; }` | yes | nullable |
| `customer.code` | `string` | yes | - |
| `customer.companyName` | `string` | yes | nullable |
| `customer.email` | `string` | yes | nullable |
| `customer.id` | `string` | yes | - |
| `customer.name` | `string` | yes | - |
| `customer.phone` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `issuedAt` | `string` | yes | - |
| `order` | `{ id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"; }` | yes | nullable |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `payment` | `{ amountAppliedCents: number; id: string; method: "CASH" \| "MPESA"; paymentNumber: string; receivedAt: string; reference: null \| string; ...` | yes | - |
| `payment.amountAppliedCents` | `number` | yes | - |
| `payment.id` | `string` | yes | - |
| `payment.method` | `"CASH" \| "MPESA"` | yes | enum: CASH, MPESA |
| `payment.paymentNumber` | `string` | yes | - |
| `payment.receivedAt` | `string` | yes | - |
| `payment.reference` | `string` | yes | nullable |
| `payment.status` | `"COMPLETED" \| "VOIDED"` | yes | enum: COMPLETED, VOIDED |
| `receiptNumber` | `string` | yes | - |
| `salesInvoice` | `{ id: string; invoiceNumber: string; status: "DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"; }` | yes | nullable |
| `salesInvoice.id` | `string` | yes | - |
| `salesInvoice.invoiceNumber` | `string` | yes | - |
| `salesInvoice.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `snapshot` | `JsonValue` | yes | - |
| `totalCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getReceipt("receiptId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/receipts/{receiptId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/receipts/:receiptId/html

### Get Receipt Html

- SDK Method: `sdk.customerPortal.getReceiptHtml`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `receiptId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getReceiptHtml("receiptId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/receipts/{receiptId}/html" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/receipts/:receiptId/pdf

### Get Receipt Pdf

- SDK Method: `sdk.customerPortal.getReceiptPdf`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `receiptId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getReceiptPdf("receiptId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/receipts/{receiptId}/pdf" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/orders/:orderId/receipt/html

### Get Order Receipt Html

- SDK Method: `sdk.customerPortal.getOrderReceiptHtml`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getOrderReceiptHtml("orderId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/orders/{orderId}/receipt/html" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/orders/:orderId/receipt/pdf

### Get Order Receipt Pdf

- SDK Method: `sdk.customerPortal.getOrderReceiptPdf`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `template` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |

#### Response Type

```ts
BinaryResponse
```

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getOrderReceiptPdf("orderId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/orders/{orderId}/receipt/pdf" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/deliveries

### List Deliveries

- SDK Method: `sdk.customerPortal.listDeliveries`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | no | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | no | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `items` | `({ attemptCount: number; cancelledAt: null \| string; completedAt: null \| string; courierName: null \| string; createdAt: string; delivered...` | yes | - |
| `items.attemptCount` | `number` | yes | - |
| `items.cancelledAt` | `string` | yes | nullable |
| `items.completedAt` | `string` | yes | nullable |
| `items.courierName` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.deliveredAt` | `string` | yes | nullable |
| `items.deliveryCity` | `string` | yes | nullable |
| `items.deliveryCountry` | `string` | yes | nullable |
| `items.deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `items.deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | yes | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `items.deliveryState` | `string` | yes | nullable |
| `items.deliveryWindowEnd` | `string` | yes | nullable |
| `items.deliveryWindowStart` | `string` | yes | nullable |
| `items.fulfillmentNumber` | `string` | yes | - |
| `items.id` | `string` | yes | - |
| `items.lastAttemptAt` | `string` | yes | nullable |
| `items.location` | `{ code: string; id: string; name: string; }` | yes | - |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.maxAttempts` | `number` | yes | - |
| `items.nextRetryAt` | `string` | yes | nullable |
| `items.order` | `{ id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"; }` | yes | - |
| `items.order.id` | `string` | yes | - |
| `items.order.orderNumber` | `string` | yes | - |
| `items.order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `items.orderId` | `string` | yes | - |
| `items.outForDeliveryAt` | `string` | yes | nullable |
| `items.parcelCount` | `number` | yes | - |
| `items.pickupWindowEnd` | `string` | yes | nullable |
| `items.pickupWindowStart` | `string` | yes | nullable |
| `items.readyAt` | `string` | yes | nullable |
| `items.scheduledFulfillmentAt` | `string` | yes | nullable |
| `items.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `items.trackingCode` | `string` | yes | nullable |
| `items.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `items.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.listDeliveries({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/deliveries" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/deliveries/:fulfillmentId

### Get Delivery

- SDK Method: `sdk.customerPortal.getDelivery`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `attemptCount` | `number` | yes | - |
| `cancelReason` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `codCollectedCents` | `number` | yes | - |
| `codExpectedCents` | `number` | yes | - |
| `codStatus` | `"COLLECTED" \| "NOT_APPLICABLE" \| "PARTIAL" \| "PENDING" \| "RECONCILED"` | yes | enum: COLLECTED, NOT_APPLICABLE, PARTIAL, PENDING, RECONCILED |
| `completedAt` | `string` | yes | nullable |
| `courierName` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `deliveredAt` | `string` | yes | nullable |
| `deliveryAddressLine1` | `string` | yes | nullable |
| `deliveryAddressLine2` | `string` | yes | nullable |
| `deliveryAttempts` | `({ attemptNumber: number; attemptedAt: string; failureReason: null \| "ACCESS_ISSUE" \| "CUSTOMER_REFUSED" \| "DAMAGED_GOODS" \| "NO_ANSWER" ...` | yes | - |
| `deliveryAttempts.attemptNumber` | `number` | yes | - |
| `deliveryAttempts.attemptedAt` | `string` | yes | - |
| `deliveryAttempts.failureReason` | `"ACCESS_ISSUE" \| "CUSTOMER_REFUSED" \| "DAMAGED_GOODS" \| "NO_ANSWER" \| "OTHER" \| "PAYMENT_UNAVAILABLE" \| "WEATHER_DELAY" \| "WRONG_ADDRESS"` | yes | nullable; enum: ACCESS_ISSUE, CUSTOMER_REFUSED, DAMAGED_GOODS, NO_ANSWER, OTHER, PAYMENT_UNAVAILABLE, WEATHER_DELAY, WRONG_ADDRESS |
| `deliveryAttempts.id` | `string` | yes | - |
| `deliveryAttempts.nextRetryAt` | `string` | yes | nullable |
| `deliveryAttempts.outcome` | `"FAILED" \| "SUCCEEDED"` | yes | enum: FAILED, SUCCEEDED |
| `deliveryCity` | `string` | yes | nullable |
| `deliveryCountry` | `string` | yes | nullable |
| `deliveryInstructions` | `string` | yes | nullable |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `deliveryPostalCode` | `string` | yes | nullable |
| `deliveryProofs` | `({ capturedAt: string; id: string; method: "COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"; otpVerified: boolean; recipientName: null...` | yes | - |
| `deliveryProofs.capturedAt` | `string` | yes | - |
| `deliveryProofs.id` | `string` | yes | - |
| `deliveryProofs.method` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | yes | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `deliveryProofs.otpVerified` | `boolean` | yes | - |
| `deliveryProofs.recipientName` | `string` | yes | nullable |
| `deliveryProofs.recipientRelation` | `string` | yes | nullable |
| `deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | yes | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `deliveryState` | `string` | yes | nullable |
| `deliveryWindowEnd` | `string` | yes | nullable |
| `deliveryWindowStart` | `string` | yes | nullable |
| `fulfillmentNumber` | `string` | yes | - |
| `handoffConfirmedAt` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `lastAttemptAt` | `string` | yes | nullable |
| `location` | `{ code: string; id: string; name: string; }` | yes | - |
| `location.code` | `string` | yes | - |
| `location.id` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `maxAttempts` | `number` | yes | - |
| `nextRetryAt` | `string` | yes | nullable |
| `order` | `{ currency: string; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY...` | yes | - |
| `order.currency` | `string` | yes | - |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `order.totalCents` | `number` | yes | - |
| `orderId` | `string` | yes | - |
| `outForDeliveryAt` | `string` | yes | nullable |
| `parcelCount` | `number` | yes | - |
| `pickupInstructions` | `string` | yes | nullable |
| `pickupWindowEnd` | `string` | yes | nullable |
| `pickupWindowStart` | `string` | yes | nullable |
| `podOtpVerifiedAt` | `string` | yes | nullable |
| `readyAt` | `string` | yes | nullable |
| `requiredPodMethod` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | yes | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `returnReason` | `string` | yes | nullable |
| `returnedAt` | `string` | yes | nullable |
| `runStops` | `({ arrivedAt: null \| string; completedAt: null \| string; etaAt: null \| string; id: string; sequence: number; status: "ARRIVED" \| "DELIVER...` | yes | - |
| `runStops.arrivedAt` | `string` | yes | nullable |
| `runStops.completedAt` | `string` | yes | nullable |
| `runStops.etaAt` | `string` | yes | nullable |
| `runStops.id` | `string` | yes | - |
| `runStops.sequence` | `number` | yes | - |
| `runStops.status` | `"ARRIVED" \| "DELIVERED" \| "EN_ROUTE" \| "FAILED" \| "PENDING" \| "SKIPPED"` | yes | enum: ARRIVED, DELIVERED, EN_ROUTE, FAILED, PENDING, SKIPPED |
| `scheduledFulfillmentAt` | `string` | yes | nullable |
| `status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `thirdPartyShipments` | `({ carrierNameSnapshot: string; deliveredAt: null \| string; dispatchedAt: null \| string; id: string; serviceLevel: null \| string; shipmen...` | yes | - |
| `thirdPartyShipments.carrierNameSnapshot` | `string` | yes | - |
| `thirdPartyShipments.deliveredAt` | `string` | yes | nullable |
| `thirdPartyShipments.dispatchedAt` | `string` | yes | nullable |
| `thirdPartyShipments.id` | `string` | yes | - |
| `thirdPartyShipments.serviceLevel` | `string` | yes | nullable |
| `thirdPartyShipments.shipmentNumber` | `string` | yes | - |
| `thirdPartyShipments.status` | `"ATTEMPT_FAILED" \| "CANCELLED" \| "CREATED" \| "DELIVERED" \| "DISPATCHED" \| "IN_TRANSIT" \| "LABEL_READY" \| "OUT_FOR_DELIVERY" \| "PICKED_UP"...` | yes | enum: ATTEMPT_FAILED, CANCELLED, CREATED, DELIVERED, DISPATCHED, IN_TRANSIT, LABEL_READY, OUT_FOR_DELIVERY, PICKED_UP, RETURNED |
| `thirdPartyShipments.trackingNumber` | `string` | yes | nullable |
| `thirdPartyShipments.trackingUrl` | `string` | yes | nullable |
| `thirdPartyShipments.waybillNumber` | `string` | yes | nullable |
| `totalWeightGrams` | `number` | yes | nullable |
| `trackingCode` | `string` | yes | nullable |
| `type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getDelivery("fulfillmentId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/deliveries/{fulfillmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/purchase-orders

### List Purchase Orders

- SDK Method: `sdk.customerPortal.listPurchaseOrders`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "INVOICED" \| "PARTIALLY_INVOICED" \| "RECEIVED" \| "REJECTED"` | no | enum: CANCELLED, COMPLETED, CONFIRMED, INVOICED, PARTIALLY_INVOICED, RECEIVED, REJECTED |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `items` | `({ _count: { invoices: number; lines: number; orders: number; }; cancelReason: null \| string; cancelledAt: null \| string; confirmedAt: nu...` | yes | - |
| `items._count` | `{ invoices: number; lines: number; orders: number; }` | yes | - |
| `items._count.invoices` | `number` | yes | - |
| `items._count.lines` | `number` | yes | - |
| `items._count.orders` | `number` | yes | - |
| `items.cancelReason` | `string` | yes | nullable |
| `items.cancelledAt` | `string` | yes | nullable |
| `items.confirmedAt` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.currency` | `string` | yes | - |
| `items.discountTotalCents` | `number` | yes | - |
| `items.expiryDate` | `string` | yes | nullable |
| `items.id` | `string` | yes | - |
| `items.internalRef` | `string` | yes | - |
| `items.invoicedAmountCents` | `number` | yes | - |
| `items.issueDate` | `string` | yes | - |
| `items.paymentTermsDays` | `number` | yes | - |
| `items.poNumber` | `string` | yes | - |
| `items.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "INVOICED" \| "PARTIALLY_INVOICED" \| "RECEIVED" \| "REJECTED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, INVOICED, PARTIALLY_INVOICED, RECEIVED, REJECTED |
| `items.subtotalCents` | `number` | yes | - |
| `items.taxCents` | `number` | yes | - |
| `items.totalCents` | `number` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.listPurchaseOrders({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/purchase-orders" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/customer-portal/purchase-orders/:poId

### Get Purchase Order

- SDK Method: `sdk.customerPortal.getPurchaseOrder`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cancelReason` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `confirmedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `currency` | `string` | yes | - |
| `discountTotalCents` | `number` | yes | - |
| `effectiveDate` | `string` | yes | nullable |
| `expiryDate` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `internalRef` | `string` | yes | - |
| `invoicedAmountCents` | `number` | yes | - |
| `invoices` | `({ dueAt: null \| string; id: string; invoiceNumber: string; issuedAt: null \| string; paidAmountCents: number; status: "DRAFT" \| "ISSUED" ...` | yes | - |
| `invoices.dueAt` | `string` | yes | nullable |
| `invoices.id` | `string` | yes | - |
| `invoices.invoiceNumber` | `string` | yes | - |
| `invoices.issuedAt` | `string` | yes | nullable |
| `invoices.paidAmountCents` | `number` | yes | - |
| `invoices.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `invoices.totalCents` | `number` | yes | - |
| `issueDate` | `string` | yes | - |
| `lines` | `({ description: null \| string; discountCents: number; id: string; invoicedQuantity: number; itemId: null \| string; lineTotalCents: number...` | yes | - |
| `lines.description` | `string` | yes | nullable |
| `lines.discountCents` | `number` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.invoicedQuantity` | `number` | yes | - |
| `lines.itemId` | `string` | yes | nullable |
| `lines.lineTotalCents` | `number` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.notes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.sku` | `string` | yes | nullable |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.unitPriceCents` | `number` | yes | - |
| `notes` | `string` | yes | nullable |
| `orders` | `({ createdAt: string; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIAL...` | yes | - |
| `orders.createdAt` | `string` | yes | - |
| `orders.id` | `string` | yes | - |
| `orders.orderNumber` | `string` | yes | - |
| `orders.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `orders.totalCents` | `number` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `poNumber` | `string` | yes | - |
| `status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "INVOICED" \| "PARTIALLY_INVOICED" \| "RECEIVED" \| "REJECTED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, INVOICED, PARTIALLY_INVOICED, RECEIVED, REJECTED |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getPurchaseOrder("poId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/purchase-orders/{poId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/customer-portal/purchase-orders

### Submit Purchase Order

- SDK Method: `sdk.customerPortal.submitPurchaseOrder`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `poNumber` | `string` | yes | - |
| `issueDate` | `string` | no | nullable |
| `expiryDate` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; description?: null \| string; unitOfMeasure?: null \| string; })[]` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.description` | `string` | no | nullable |
| `lines.unitOfMeasure` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cancelReason` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `confirmedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `currency` | `string` | yes | - |
| `discountTotalCents` | `number` | yes | - |
| `effectiveDate` | `string` | yes | nullable |
| `expiryDate` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `internalRef` | `string` | yes | - |
| `invoicedAmountCents` | `number` | yes | - |
| `invoices` | `({ dueAt: null \| string; id: string; invoiceNumber: string; issuedAt: null \| string; paidAmountCents: number; status: "DRAFT" \| "ISSUED" ...` | yes | - |
| `invoices.dueAt` | `string` | yes | nullable |
| `invoices.id` | `string` | yes | - |
| `invoices.invoiceNumber` | `string` | yes | - |
| `invoices.issuedAt` | `string` | yes | nullable |
| `invoices.paidAmountCents` | `number` | yes | - |
| `invoices.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `invoices.totalCents` | `number` | yes | - |
| `issueDate` | `string` | yes | - |
| `lines` | `({ description: null \| string; discountCents: number; id: string; invoicedQuantity: number; itemId: null \| string; lineTotalCents: number...` | yes | - |
| `lines.description` | `string` | yes | nullable |
| `lines.discountCents` | `number` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.invoicedQuantity` | `number` | yes | - |
| `lines.itemId` | `string` | yes | nullable |
| `lines.lineTotalCents` | `number` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.notes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.sku` | `string` | yes | nullable |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.unitPriceCents` | `number` | yes | - |
| `notes` | `string` | yes | nullable |
| `orders` | `({ createdAt: string; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIAL...` | yes | - |
| `orders.createdAt` | `string` | yes | - |
| `orders.id` | `string` | yes | - |
| `orders.orderNumber` | `string` | yes | - |
| `orders.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `orders.totalCents` | `number` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `poNumber` | `string` | yes | - |
| `status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "INVOICED" \| "PARTIALLY_INVOICED" \| "RECEIVED" \| "REJECTED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, INVOICED, PARTIALLY_INVOICED, RECEIVED, REJECTED |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.submitPurchaseOrder({
  "poNumber": "string",
  "issueDate": "2026-12-31T00:00:00.000Z",
  "expiryDate": "2026-12-31T00:00:00.000Z",
  "notes": "string",
  "lines": [
    {
      "itemId": "item_01J9XYZ",
      "quantity": 10,
      "description": "string",
      "unitOfMeasure": "string"
    }
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-portal/purchase-orders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "poNumber": "string",
  "issueDate": "2026-12-31T00:00:00.000Z",
  "expiryDate": "2026-12-31T00:00:00.000Z",
  "notes": "string",
  "lines": [
    {
      "itemId": "item_01J9XYZ",
      "quantity": 10,
      "description": "string",
      "unitOfMeasure": "string"
    }
  ]
}'
```

## POST /api/v1/customer-portal/purchase-orders/:poId/cancel

### Cancel Purchase Order

- SDK Method: `sdk.customerPortal.cancelPurchaseOrder`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `poId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cancelReason` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `confirmedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `currency` | `string` | yes | - |
| `discountTotalCents` | `number` | yes | - |
| `effectiveDate` | `string` | yes | nullable |
| `expiryDate` | `string` | yes | nullable |
| `id` | `string` | yes | - |
| `internalRef` | `string` | yes | - |
| `invoicedAmountCents` | `number` | yes | - |
| `invoices` | `({ dueAt: null \| string; id: string; invoiceNumber: string; issuedAt: null \| string; paidAmountCents: number; status: "DRAFT" \| "ISSUED" ...` | yes | - |
| `invoices.dueAt` | `string` | yes | nullable |
| `invoices.id` | `string` | yes | - |
| `invoices.invoiceNumber` | `string` | yes | - |
| `invoices.issuedAt` | `string` | yes | nullable |
| `invoices.paidAmountCents` | `number` | yes | - |
| `invoices.status` | `"DRAFT" \| "ISSUED" \| "PAID" \| "PARTIALLY_PAID" \| "VOID"` | yes | enum: DRAFT, ISSUED, PAID, PARTIALLY_PAID, VOID |
| `invoices.totalCents` | `number` | yes | - |
| `issueDate` | `string` | yes | - |
| `lines` | `({ description: null \| string; discountCents: number; id: string; invoicedQuantity: number; itemId: null \| string; lineTotalCents: number...` | yes | - |
| `lines.description` | `string` | yes | nullable |
| `lines.discountCents` | `number` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.invoicedQuantity` | `number` | yes | - |
| `lines.itemId` | `string` | yes | nullable |
| `lines.lineTotalCents` | `number` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.notes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.sku` | `string` | yes | nullable |
| `lines.unitOfMeasure` | `string` | yes | - |
| `lines.unitPriceCents` | `number` | yes | - |
| `notes` | `string` | yes | nullable |
| `orders` | `({ createdAt: string; id: string; orderNumber: string; status: "CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIAL...` | yes | - |
| `orders.createdAt` | `string` | yes | - |
| `orders.id` | `string` | yes | - |
| `orders.orderNumber` | `string` | yes | - |
| `orders.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `orders.totalCents` | `number` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `poNumber` | `string` | yes | - |
| `status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "INVOICED" \| "PARTIALLY_INVOICED" \| "RECEIVED" \| "REJECTED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, INVOICED, PARTIALLY_INVOICED, RECEIVED, REJECTED |
| `subtotalCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.cancelPurchaseOrder("poId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-portal/purchase-orders/{poId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/customer-portal/availability

### Check Availability

- SDK Method: `sdk.customerPortal.checkAvailability`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | no | enum: CUSTOM, PREORDER, STANDARD |
| `promoCodes` | `string[]` | no | - |
| `targetSlotStart` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; isCustom?: boolean; customizationSpecs?: null...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.isCustom` | `boolean` | no | - |
| `lines.customizationSpecs` | `Record<string, unknown>` | no | nullable |
| `lines.customNotes` | `string` | no | nullable |
| `lines.requestedDueAt` | `string` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `location` | `{ id: string; code: string; name: string; }` | yes | - |
| `location.id` | `string` | yes | - |
| `location.code` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `quote` | `{ currency: string; subtotalCents: number; addonsTotalCents: number; totalDiscountCents: number; totalCents: number; lines: { itemId: str...` | yes | - |
| `quote.currency` | `string` | yes | - |
| `quote.subtotalCents` | `number` | yes | - |
| `quote.addonsTotalCents` | `number` | yes | - |
| `quote.totalDiscountCents` | `number` | yes | - |
| `quote.totalCents` | `number` | yes | - |
| `quote.lines` | `{ itemId: string; sku: string; name: string; quantity: number; unitPriceCents: number; addonsTotalCents: number; discountCents: number; f...` | yes | - |
| `quote.lines.itemId` | `string` | yes | - |
| `quote.lines.sku` | `string` | yes | - |
| `quote.lines.name` | `string` | yes | - |
| `quote.lines.quantity` | `number` | yes | - |
| `quote.lines.unitPriceCents` | `number` | yes | - |
| `quote.lines.addonsTotalCents` | `number` | yes | - |
| `quote.lines.discountCents` | `number` | yes | - |
| `quote.lines.finalLineTotalCents` | `number` | yes | - |
| `quote.lines.selectedAddons` | `{ addonGroupId: string; addonOptionId: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: nu...` | yes | - |
| `quote.lines.selectedAddons.addonGroupId` | `string` | yes | - |
| `quote.lines.selectedAddons.addonOptionId` | `string` | yes | - |
| `quote.lines.selectedAddons.groupCode` | `string` | yes | - |
| `quote.lines.selectedAddons.groupName` | `string` | yes | - |
| `quote.lines.selectedAddons.optionCode` | `string` | yes | - |
| `quote.lines.selectedAddons.optionName` | `string` | yes | - |
| `quote.lines.selectedAddons.quantity` | `number` | yes | - |
| `quote.lines.selectedAddons.freeQuantity` | `number` | yes | - |
| `quote.lines.selectedAddons.billableQuantity` | `number` | yes | - |
| `quote.lines.selectedAddons.chargeScope` | `JsonValue` | yes | - |
| `quote.lines.selectedAddons.unitPriceDeltaCents` | `number` | yes | - |
| `quote.lines.selectedAddons.totalPriceDeltaCents` | `number` | yes | - |
| `summary` | `{ overallStatus: string; hasProductionNeeded: boolean; allMaterialsReady: boolean; slotBlocked: boolean; }` | yes | - |
| `summary.overallStatus` | `string` | yes | - |
| `summary.hasProductionNeeded` | `boolean` | yes | - |
| `summary.allMaterialsReady` | `boolean` | yes | - |
| `summary.slotBlocked` | `boolean` | yes | - |
| `lines` | `({ lineIndex: number; itemId: string; sku: string; name: string; isCustom: boolean; quantity: number; unitsPerPack: number; requestedBase...` | yes | - |
| `lines.lineIndex` | `number` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.unitsPerPack` | `number` | yes | - |
| `lines.requestedBaseQty` | `number` | yes | - |
| `lines.inStockQty` | `number` | yes | - |
| `lines.productionRequiredQty` | `number` | yes | - |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.selectedAddons` | `({ addonGroupId: string; addonOptionId: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: n...` | yes | - |
| `lines.selectedAddons.addonGroupId` | `string` | yes | - |
| `lines.selectedAddons.addonOptionId` | `string` | yes | - |
| `lines.selectedAddons.groupCode` | `string` | yes | - |
| `lines.selectedAddons.groupName` | `string` | yes | - |
| `lines.selectedAddons.optionCode` | `string` | yes | - |
| `lines.selectedAddons.optionName` | `string` | yes | - |
| `lines.selectedAddons.quantity` | `number` | yes | - |
| `lines.selectedAddons.freeQuantity` | `number` | yes | - |
| `lines.selectedAddons.billableQuantity` | `number` | yes | - |
| `lines.selectedAddons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.selectedAddons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.selectedAddons.totalPriceDeltaCents` | `number` | yes | - |
| `lines.readinessStatus` | `"MADE_TO_ORDER" \| "MATERIAL_CONSTRAINED" \| "NEEDS_REVIEW" \| "READY_FROM_STOCK"` | yes | enum: MADE_TO_ORDER, MATERIAL_CONSTRAINED, NEEDS_REVIEW, READY_FROM_STOCK |
| `lines.materialReady` | `boolean` | yes | - |
| `targetSlot` | `{ slotStart: string; slotEnd: string; state: "CUTOFF_PASSED" \| "FULL" \| "LIMITED" \| "OPEN"; }` | yes | nullable |
| `targetSlot.slotStart` | `string` | yes | - |
| `targetSlot.slotEnd` | `string` | yes | - |
| `targetSlot.state` | `"CUTOFF_PASSED" \| "FULL" \| "LIMITED" \| "OPEN"` | yes | enum: CUTOFF_PASSED, FULL, LIMITED, OPEN |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.checkAvailability({
  "locationId": "location_01J9XYZ",
  "orderType": "CUSTOM",
  "promoCodes": [
    "string"
  ],
  "targetSlotStart": "string",
  "lines": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-portal/availability" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "orderType": "CUSTOM",
  "promoCodes": [
    "string"
  ],
  "targetSlotStart": "string",
  "lines": "string"
}'
```

## GET /api/v1/customer-portal/slots

### List Available Slots

- SDK Method: `sdk.customerPortal.listAvailableSlots`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | no | enum: CUSTOM, PREORDER, STANDARD |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `requiredUnits` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `location` | `{ id: string; code: string; name: string; }` | yes | - |
| `location.id` | `string` | yes | - |
| `location.code` | `string` | yes | - |
| `location.name` | `string` | yes | - |
| `slotIntervalMinutes` | `number` | yes | - |
| `cutoffLeadMinutes` | `number` | yes | - |
| `slots` | `({ slotStart: string; slotEnd: string; state: "CUTOFF_PASSED" \| "FULL" \| "LIMITED" \| "OPEN"; })[]` | yes | - |
| `slots.slotStart` | `string` | yes | - |
| `slots.slotEnd` | `string` | yes | - |
| `slots.state` | `"CUTOFF_PASSED" \| "FULL" \| "LIMITED" \| "OPEN"` | yes | enum: CUTOFF_PASSED, FULL, LIMITED, OPEN |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.listAvailableSlots({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/slots" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/customer-portal/orders

### Submit Custom Or Preorder

- SDK Method: `sdk.customerPortal.submitCustomOrPreorder`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | yes | - |
| `orderType` | `"CUSTOM" \| "PREORDER"` | yes | enum: CUSTOM, PREORDER |
| `promoCodes` | `string[]` | no | - |
| `notes` | `string` | no | nullable |
| `scheduledTargetAt` | `string` | no | nullable |
| `slotWindowStart` | `string` | no | nullable |
| `slotWindowEnd` | `string` | no | nullable |
| `fulfillmentType` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | no | enum: DELIVERY, PICKUP, PREORDER |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | no | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `deliveryAddressLine1` | `string` | no | nullable |
| `deliveryAddressLine2` | `string` | no | nullable |
| `deliveryCity` | `string` | no | nullable |
| `deliveryState` | `string` | no | nullable |
| `deliveryPostalCode` | `string` | no | nullable |
| `deliveryCountry` | `string` | no | nullable |
| `deliveryInstructions` | `string` | no | nullable |
| `pickupInstructions` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; isCustom?: boolean; customizationSpecs?: null...` | yes | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.isCustom` | `boolean` | no | - |
| `lines.customizationSpecs` | `Record<string, unknown>` | no | nullable |
| `lines.customNotes` | `string` | no | nullable |
| `lines.requestedDueAt` | `string` | no | nullable |
| `lines.addonSelections` | `{ addonOptionId?: JsonValue; addonGroupId?: JsonValue; groupCode?: JsonValue; optionCode?: JsonValue; quantity?: JsonValue; customNote?: ...` | no | - |
| `lines.addonSelections.addonOptionId` | `JsonValue` | no | - |
| `lines.addonSelections.addonGroupId` | `JsonValue` | no | - |
| `lines.addonSelections.groupCode` | `JsonValue` | no | - |
| `lines.addonSelections.optionCode` | `JsonValue` | no | - |
| `lines.addonSelections.quantity` | `JsonValue` | no | - |
| `lines.addonSelections.customNote` | `JsonValue` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `order` | `{ id: string; orderNumber: string; channel: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_RESTOCK" \| "...` | yes | - |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.channel` | `string` | yes | - |
| `order.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `order.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `order.currency` | `string` | yes | - |
| `order.totalCents` | `number` | yes | - |
| `order.paidAmountCents` | `number` | yes | - |
| `order.depositRequiredCents` | `number` | yes | - |
| `order.scheduledTargetAt` | `string` | yes | nullable |
| `order.slotWindowStart` | `string` | yes | nullable |
| `order.slotWindowEnd` | `string` | yes | nullable |
| `order.location` | `{ id: string; code: string; name: string; }` | yes | - |
| `order.location.id` | `string` | yes | - |
| `order.location.code` | `string` | yes | - |
| `order.location.name` | `string` | yes | - |
| `order.customer` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `order.customer.id` | `string` | yes | - |
| `order.customer.code` | `string` | yes | - |
| `order.customer.name` | `string` | yes | - |
| `lines` | `({ id: string; sku: string; name: string; isCustom: boolean; customizationSpecs: unknown; customNotes: null \| string; quantity: number; o...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.customizationSpecs` | `unknown` | yes | - |
| `lines.customNotes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.reservedBaseQty` | `number` | yes | - |
| `lines.fulfilledBaseQty` | `number` | yes | - |
| `lines.productionRequiredBaseQty` | `number` | yes | - |
| `lines.requestedDueAt` | `string` | yes | nullable |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.addons` | `({ id: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; chargeScope: "FLAT_PER_LIN...` | yes | - |
| `lines.addons.id` | `string` | yes | - |
| `lines.addons.groupCode` | `string` | yes | - |
| `lines.addons.groupName` | `string` | yes | - |
| `lines.addons.optionCode` | `string` | yes | - |
| `lines.addons.optionName` | `string` | yes | - |
| `lines.addons.quantity` | `number` | yes | - |
| `lines.addons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.addons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.addons.totalPriceDeltaCents` | `number` | yes | - |
| `slotWindow` | `{ status: "ACTIVE" \| "CONSUMED" \| "RELEASED"; slotStart: string; slotEnd: string; }` | yes | nullable |
| `slotWindow.status` | `"ACTIVE" \| "CONSUMED" \| "RELEASED"` | yes | enum: ACTIVE, CONSUMED, RELEASED |
| `slotWindow.slotStart` | `string` | yes | - |
| `slotWindow.slotEnd` | `string` | yes | - |
| `production` | `{ totalBatches: number; completedBatches: number; qcHoldBatches: number; overallProgressPct: number; batches: ({ id: string; batchNumber:...` | yes | - |
| `production.totalBatches` | `number` | yes | - |
| `production.completedBatches` | `number` | yes | - |
| `production.qcHoldBatches` | `number` | yes | - |
| `production.overallProgressPct` | `number` | yes | - |
| `production.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `production.batches.id` | `string` | yes | - |
| `production.batches.batchNumber` | `string` | yes | - |
| `production.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `production.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `production.batches.plannedOutputQty` | `number` | yes | - |
| `production.batches.actualOutputQty` | `number` | yes | - |
| `production.batches.scheduledStartAt` | `string` | yes | nullable |
| `production.batches.scheduledEndAt` | `string` | yes | nullable |
| `production.batches.completedAt` | `string` | yes | nullable |
| `production.batches.qcReleasedAt` | `string` | yes | nullable |
| `production.batches.progressPct` | `number` | yes | - |
| `production.batches.operationsCount` | `number` | yes | - |
| `production.batches.completedOperationsCount` | `number` | yes | - |
| `fulfillment` | `{ id: string; fulfillmentNumber: string; type: "DELIVERY" \| "PICKUP" \| "PREORDER"; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "P...` | yes | nullable |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.deliveryStage` | `string` | yes | - |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.depositRequiredCents` | `number` | yes | - |
| `fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.readyAt` | `string` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.completedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.submitCustomOrPreorder({
  "locationId": "location_01J9XYZ",
  "orderType": "CUSTOM",
  "promoCodes": [
    "string"
  ],
  "notes": "string",
  "scheduledTargetAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customer-portal/orders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "locationId": "location_01J9XYZ",
  "orderType": "CUSTOM",
  "promoCodes": [
    "string"
  ],
  "notes": "string",
  "scheduledTargetAt": "2026-12-31T00:00:00.000Z"
}'
```

## GET /api/v1/customer-portal/orders/:orderId/tracking

### Get Order Tracking

- SDK Method: `sdk.customerPortal.getOrderTracking`
- Auth Mode: `customer`
- Controller: `CustomerPortalController` (`apps/api/src/customer-auth/customer-portal.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `orderId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `order` | `{ id: string; orderNumber: string; channel: string; orderType: "CUSTOM" \| "PREORDER" \| "STANDARD"; planningStatus: "AWAITING_RESTOCK" \| "...` | yes | - |
| `order.id` | `string` | yes | - |
| `order.orderNumber` | `string` | yes | - |
| `order.channel` | `string` | yes | - |
| `order.orderType` | `"CUSTOM" \| "PREORDER" \| "STANDARD"` | yes | enum: CUSTOM, PREORDER, STANDARD |
| `order.planningStatus` | `"AWAITING_RESTOCK" \| "CANCELLED" \| "IN_PRODUCTION" \| "PENDING_REVIEW" \| "READY" \| "SCHEDULED" \| "UNPLANNED"` | yes | enum: AWAITING_RESTOCK, CANCELLED, IN_PRODUCTION, PENDING_REVIEW, READY, SCHEDULED, UNPLANNED |
| `order.status` | `"CANCELLED" \| "COMPLETED" \| "CONFIRMED" \| "DRAFT" \| "FULFILLED" \| "PARTIALLY_FULFILLED"` | yes | enum: CANCELLED, COMPLETED, CONFIRMED, DRAFT, FULFILLED, PARTIALLY_FULFILLED |
| `order.currency` | `string` | yes | - |
| `order.totalCents` | `number` | yes | - |
| `order.paidAmountCents` | `number` | yes | - |
| `order.depositRequiredCents` | `number` | yes | - |
| `order.scheduledTargetAt` | `string` | yes | nullable |
| `order.slotWindowStart` | `string` | yes | nullable |
| `order.slotWindowEnd` | `string` | yes | nullable |
| `order.location` | `{ id: string; code: string; name: string; }` | yes | - |
| `order.location.id` | `string` | yes | - |
| `order.location.code` | `string` | yes | - |
| `order.location.name` | `string` | yes | - |
| `order.customer` | `{ id: string; code: string; name: string; }` | yes | nullable |
| `order.customer.id` | `string` | yes | - |
| `order.customer.code` | `string` | yes | - |
| `order.customer.name` | `string` | yes | - |
| `lines` | `({ id: string; sku: string; name: string; isCustom: boolean; customizationSpecs: unknown; customNotes: null \| string; quantity: number; o...` | yes | - |
| `lines.id` | `string` | yes | - |
| `lines.sku` | `string` | yes | - |
| `lines.name` | `string` | yes | - |
| `lines.isCustom` | `boolean` | yes | - |
| `lines.customizationSpecs` | `unknown` | yes | - |
| `lines.customNotes` | `string` | yes | nullable |
| `lines.quantity` | `number` | yes | - |
| `lines.orderedBaseQty` | `number` | yes | - |
| `lines.reservedBaseQty` | `number` | yes | - |
| `lines.fulfilledBaseQty` | `number` | yes | - |
| `lines.productionRequiredBaseQty` | `number` | yes | - |
| `lines.requestedDueAt` | `string` | yes | nullable |
| `lines.addonsTotalCents` | `number` | yes | - |
| `lines.addons` | `({ id: string; groupCode: string; groupName: string; optionCode: string; optionName: string; quantity: number; chargeScope: "FLAT_PER_LIN...` | yes | - |
| `lines.addons.id` | `string` | yes | - |
| `lines.addons.groupCode` | `string` | yes | - |
| `lines.addons.groupName` | `string` | yes | - |
| `lines.addons.optionCode` | `string` | yes | - |
| `lines.addons.optionName` | `string` | yes | - |
| `lines.addons.quantity` | `number` | yes | - |
| `lines.addons.chargeScope` | `"FLAT_PER_LINE" \| "PER_UNIT"` | yes | enum: FLAT_PER_LINE, PER_UNIT |
| `lines.addons.unitPriceDeltaCents` | `number` | yes | - |
| `lines.addons.totalPriceDeltaCents` | `number` | yes | - |
| `slotWindow` | `{ status: "ACTIVE" \| "CONSUMED" \| "RELEASED"; slotStart: string; slotEnd: string; }` | yes | nullable |
| `slotWindow.status` | `"ACTIVE" \| "CONSUMED" \| "RELEASED"` | yes | enum: ACTIVE, CONSUMED, RELEASED |
| `slotWindow.slotStart` | `string` | yes | - |
| `slotWindow.slotEnd` | `string` | yes | - |
| `production` | `{ totalBatches: number; completedBatches: number; qcHoldBatches: number; overallProgressPct: number; batches: ({ id: string; batchNumber:...` | yes | - |
| `production.totalBatches` | `number` | yes | - |
| `production.completedBatches` | `number` | yes | - |
| `production.qcHoldBatches` | `number` | yes | - |
| `production.overallProgressPct` | `number` | yes | - |
| `production.batches` | `({ id: string; batchNumber: string; status: "CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"; qc...` | yes | - |
| `production.batches.id` | `string` | yes | - |
| `production.batches.batchNumber` | `string` | yes | - |
| `production.batches.status` | `"CANCELLED" \| "CLOSED" \| "COMPLETED" \| "IN_PROGRESS" \| "PLANNED" \| "QC_HOLD" \| "RELEASED"` | yes | enum: CANCELLED, CLOSED, COMPLETED, IN_PROGRESS, PLANNED, QC_HOLD, RELEASED |
| `production.batches.qcStatus` | `"FAILED" \| "NOT_REQUIRED" \| "PASSED" \| "PENDING" \| "WAIVED"` | yes | enum: FAILED, NOT_REQUIRED, PASSED, PENDING, WAIVED |
| `production.batches.plannedOutputQty` | `number` | yes | - |
| `production.batches.actualOutputQty` | `number` | yes | - |
| `production.batches.scheduledStartAt` | `string` | yes | nullable |
| `production.batches.scheduledEndAt` | `string` | yes | nullable |
| `production.batches.completedAt` | `string` | yes | nullable |
| `production.batches.qcReleasedAt` | `string` | yes | nullable |
| `production.batches.progressPct` | `number` | yes | - |
| `production.batches.operationsCount` | `number` | yes | - |
| `production.batches.completedOperationsCount` | `number` | yes | - |
| `fulfillment` | `{ id: string; fulfillmentNumber: string; type: "DELIVERY" \| "PICKUP" \| "PREORDER"; status: "CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "P...` | yes | nullable |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.deliveryStage` | `string` | yes | - |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.depositRequiredCents` | `number` | yes | - |
| `fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.readyAt` | `string` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.completedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customerPortal.getOrderTracking("orderId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customer-portal/orders/{orderId}/tracking" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```
