# Customers API Reference

> Scace REST API namespace `sdk.customers` (Sales & Commerce) — 12 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.customers`
- HTML URL: https://docs.scace.io/api/customers
- Markdown URL: https://docs.scace.io/api/customers.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/customers` | `sdk.customers.createCustomer` | organization |
| GET | `/api/v1/customers` | `sdk.customers.listCustomers` | organization |
| POST | `/api/v1/customers/crm-import` | `sdk.customers.importCustomerFromCrm` | organization |
| GET | `/api/v1/customers/:customerId` | `sdk.customers.getCustomer` | organization |
| PATCH | `/api/v1/customers/:customerId` | `sdk.customers.updateCustomer` | organization |
| POST | `/api/v1/customers/:customerId/archive` | `sdk.customers.archiveCustomer` | organization |
| POST | `/api/v1/customers/:customerId/restore` | `sdk.customers.restoreCustomer` | organization |
| POST | `/api/v1/customers/:customerId/crm-link` | `sdk.customers.linkCustomerToCrm` | organization |
| GET | `/api/v1/customers/:customerId/portal-account` | `sdk.customers.getPortalAccounts` | organization |
| POST | `/api/v1/customers/:customerId/portal-account` | `sdk.customers.provisionPortalAccount` | organization |
| PATCH | `/api/v1/customers/:customerId/portal-account/:accountId/status` | `sdk.customers.updatePortalAccountStatus` | organization |
| POST | `/api/v1/customers/:customerId/portal-account/:accountId/revoke-sessions` | `sdk.customers.revokePortalAccountSessions` | organization |

## POST /api/v1/customers

### Create Customer

- SDK Method: `sdk.customers.createCustomer`
- Auth Mode: `organization`
- Required Permissions: `customer:[create]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | no | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "INACTIVE"` | no | enum: ACTIVE, INACTIVE |
| `name` | `string` | yes | - |
| `companyName` | `string` | no | nullable |
| `email` | `string` | no | nullable |
| `phone` | `string` | no | nullable |
| `taxId` | `string` | no | nullable |
| `customerSegment` | `string` | no | nullable |
| `currency` | `string` | no | - |
| `paymentTermsDays` | `number` | no | - |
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
| `externalContactId` | `string` | no | nullable |
| `externalCompanyId` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `name` | `string` | yes | - |
| `companyName` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `customerSegment` | `string` | yes | nullable |
| `currency` | `string` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `creditLimitCents` | `number` | yes | nullable |
| `creditHold` | `boolean` | yes | - |
| `billingAddressLine1` | `string` | yes | nullable |
| `billingAddressLine2` | `string` | yes | nullable |
| `billingCity` | `string` | yes | nullable |
| `billingState` | `string` | yes | nullable |
| `billingPostalCode` | `string` | yes | nullable |
| `billingCountry` | `string` | yes | nullable |
| `shippingAddressLine1` | `string` | yes | nullable |
| `shippingAddressLine2` | `string` | yes | nullable |
| `shippingCity` | `string` | yes | nullable |
| `shippingState` | `string` | yes | nullable |
| `shippingPostalCode` | `string` | yes | nullable |
| `shippingCountry` | `string` | yes | nullable |
| `crmProvider` | `"CUSTOMERMATES"` | yes | nullable |
| `externalContactId` | `string` | yes | nullable |
| `externalCompanyId` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `crmLastSyncedAt` | `string` | yes | nullable |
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
const result = await sdk.customers.createCustomer({
  "code": "string",
  "type": "BUSINESS",
  "status": "ACTIVE",
  "name": "Acme Operations",
  "companyName": "Acme Operations"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "type": "BUSINESS",
  "status": "ACTIVE",
  "name": "Acme Operations",
  "companyName": "Acme Operations"
}'
```

## GET /api/v1/customers

### List Customers

- SDK Method: `sdk.customers.listCustomers`
- Auth Mode: `organization`
- Required Permissions: `customer:[read]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | no | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | no | enum: ACTIVE, ARCHIVED, INACTIVE |
| `customerSegment` | `string` | no | - |
| `hasCrmLink` | `"false" \| "true"` | no | enum: false, true |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ _count: { invoices: number; orders: number; payments: number; }; } & ({ id: string; organizationId: string; code: string; type: "BUSIN...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.customers.listCustomers({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/customers/crm-import

### Import Customer From Crm

- SDK Method: `sdk.customers.importCustomerFromCrm`
- Auth Mode: `organization`
- Required Permissions: `customer:[create]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `externalContactId` | `string` | no | - |
| `externalCompanyId` | `string` | no | - |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | no | enum: BUSINESS, INDIVIDUAL |
| `customerSegment` | `string` | no | nullable |
| `paymentTermsDays` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `name` | `string` | yes | - |
| `companyName` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `customerSegment` | `string` | yes | nullable |
| `currency` | `string` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `creditLimitCents` | `number` | yes | nullable |
| `creditHold` | `boolean` | yes | - |
| `billingAddressLine1` | `string` | yes | nullable |
| `billingAddressLine2` | `string` | yes | nullable |
| `billingCity` | `string` | yes | nullable |
| `billingState` | `string` | yes | nullable |
| `billingPostalCode` | `string` | yes | nullable |
| `billingCountry` | `string` | yes | nullable |
| `shippingAddressLine1` | `string` | yes | nullable |
| `shippingAddressLine2` | `string` | yes | nullable |
| `shippingCity` | `string` | yes | nullable |
| `shippingState` | `string` | yes | nullable |
| `shippingPostalCode` | `string` | yes | nullable |
| `shippingCountry` | `string` | yes | nullable |
| `crmProvider` | `"CUSTOMERMATES"` | yes | nullable |
| `externalContactId` | `string` | yes | nullable |
| `externalCompanyId` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `crmLastSyncedAt` | `string` | yes | nullable |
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
const result = await sdk.customers.importCustomerFromCrm({
  "externalContactId": "externalcontact_01J9XYZ",
  "externalCompanyId": "externalcompany_01J9XYZ",
  "type": "BUSINESS",
  "customerSegment": "string",
  "paymentTermsDays": 7
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customers/crm-import" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "externalContactId": "externalcontact_01J9XYZ",
  "externalCompanyId": "externalcompany_01J9XYZ",
  "type": "BUSINESS",
  "customerSegment": "string",
  "paymentTermsDays": 7
}'
```

## GET /api/v1/customers/:customerId

### Get Customer

- SDK Method: `sdk.customers.getCustomer`
- Auth Mode: `organization`
- Required Permissions: `customer:[read]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |

#### Response Type

```ts
{ _count: { invoices: number; orders: number; payments: number; receipts: number; }; } & ({ id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingState: null | string; billingPost...
```

#### TypeScript SDK Example

```ts
const result = await sdk.customers.getCustomer("customerId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customers/{customerId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/customers/:customerId

### Update Customer

- SDK Method: `sdk.customers.updateCustomer`
- Auth Mode: `organization`
- Required Permissions: `customer:[update]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | no | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "INACTIVE"` | no | enum: ACTIVE, INACTIVE |
| `name` | `string` | no | - |
| `companyName` | `string` | no | nullable |
| `email` | `string` | no | nullable |
| `phone` | `string` | no | nullable |
| `taxId` | `string` | no | nullable |
| `customerSegment` | `string` | no | nullable |
| `currency` | `string` | no | - |
| `paymentTermsDays` | `number` | no | - |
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
| `externalContactId` | `string` | no | nullable |
| `externalCompanyId` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `metadata` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `name` | `string` | yes | - |
| `companyName` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `customerSegment` | `string` | yes | nullable |
| `currency` | `string` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `creditLimitCents` | `number` | yes | nullable |
| `creditHold` | `boolean` | yes | - |
| `billingAddressLine1` | `string` | yes | nullable |
| `billingAddressLine2` | `string` | yes | nullable |
| `billingCity` | `string` | yes | nullable |
| `billingState` | `string` | yes | nullable |
| `billingPostalCode` | `string` | yes | nullable |
| `billingCountry` | `string` | yes | nullable |
| `shippingAddressLine1` | `string` | yes | nullable |
| `shippingAddressLine2` | `string` | yes | nullable |
| `shippingCity` | `string` | yes | nullable |
| `shippingState` | `string` | yes | nullable |
| `shippingPostalCode` | `string` | yes | nullable |
| `shippingCountry` | `string` | yes | nullable |
| `crmProvider` | `"CUSTOMERMATES"` | yes | nullable |
| `externalContactId` | `string` | yes | nullable |
| `externalCompanyId` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `crmLastSyncedAt` | `string` | yes | nullable |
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
const result = await sdk.customers.updateCustomer("customerId", {
  "type": "BUSINESS",
  "status": "ACTIVE",
  "name": "Acme Operations",
  "companyName": "Acme Operations",
  "email": "ops@acme.co.ke"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/customers/{customerId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "type": "BUSINESS",
  "status": "ACTIVE",
  "name": "Acme Operations",
  "companyName": "Acme Operations",
  "email": "ops@acme.co.ke"
}'
```

## POST /api/v1/customers/:customerId/archive

### Archive Customer

- SDK Method: `sdk.customers.archiveCustomer`
- Auth Mode: `organization`
- Required Permissions: `customer:[archive]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `name` | `string` | yes | - |
| `companyName` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `customerSegment` | `string` | yes | nullable |
| `currency` | `string` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `creditLimitCents` | `number` | yes | nullable |
| `creditHold` | `boolean` | yes | - |
| `billingAddressLine1` | `string` | yes | nullable |
| `billingAddressLine2` | `string` | yes | nullable |
| `billingCity` | `string` | yes | nullable |
| `billingState` | `string` | yes | nullable |
| `billingPostalCode` | `string` | yes | nullable |
| `billingCountry` | `string` | yes | nullable |
| `shippingAddressLine1` | `string` | yes | nullable |
| `shippingAddressLine2` | `string` | yes | nullable |
| `shippingCity` | `string` | yes | nullable |
| `shippingState` | `string` | yes | nullable |
| `shippingPostalCode` | `string` | yes | nullable |
| `shippingCountry` | `string` | yes | nullable |
| `crmProvider` | `"CUSTOMERMATES"` | yes | nullable |
| `externalContactId` | `string` | yes | nullable |
| `externalCompanyId` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `crmLastSyncedAt` | `string` | yes | nullable |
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
const result = await sdk.customers.archiveCustomer("customerId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customers/{customerId}/archive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/customers/:customerId/restore

### Restore Customer

- SDK Method: `sdk.customers.restoreCustomer`
- Auth Mode: `organization`
- Required Permissions: `customer:[archive]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "INACTIVE"` | no | enum: ACTIVE, INACTIVE |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `name` | `string` | yes | - |
| `companyName` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `customerSegment` | `string` | yes | nullable |
| `currency` | `string` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `creditLimitCents` | `number` | yes | nullable |
| `creditHold` | `boolean` | yes | - |
| `billingAddressLine1` | `string` | yes | nullable |
| `billingAddressLine2` | `string` | yes | nullable |
| `billingCity` | `string` | yes | nullable |
| `billingState` | `string` | yes | nullable |
| `billingPostalCode` | `string` | yes | nullable |
| `billingCountry` | `string` | yes | nullable |
| `shippingAddressLine1` | `string` | yes | nullable |
| `shippingAddressLine2` | `string` | yes | nullable |
| `shippingCity` | `string` | yes | nullable |
| `shippingState` | `string` | yes | nullable |
| `shippingPostalCode` | `string` | yes | nullable |
| `shippingCountry` | `string` | yes | nullable |
| `crmProvider` | `"CUSTOMERMATES"` | yes | nullable |
| `externalContactId` | `string` | yes | nullable |
| `externalCompanyId` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `crmLastSyncedAt` | `string` | yes | nullable |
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
const result = await sdk.customers.restoreCustomer("customerId", {
  "status": "ACTIVE"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customers/{customerId}/restore" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ACTIVE"
}'
```

## POST /api/v1/customers/:customerId/crm-link

### Link Customer To Crm

- SDK Method: `sdk.customers.linkCustomerToCrm`
- Auth Mode: `organization`
- Required Permissions: `customer:[update]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `externalContactId` | `string` | no | nullable |
| `externalCompanyId` | `string` | no | nullable |
| `externalAccountId` | `string` | no | nullable |
| `pushToCrm` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `type` | `"BUSINESS" \| "INDIVIDUAL"` | yes | enum: BUSINESS, INDIVIDUAL |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "INACTIVE"` | yes | enum: ACTIVE, ARCHIVED, INACTIVE |
| `name` | `string` | yes | - |
| `companyName` | `string` | yes | nullable |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `taxId` | `string` | yes | nullable |
| `customerSegment` | `string` | yes | nullable |
| `currency` | `string` | yes | - |
| `paymentTermsDays` | `number` | yes | - |
| `creditLimitCents` | `number` | yes | nullable |
| `creditHold` | `boolean` | yes | - |
| `billingAddressLine1` | `string` | yes | nullable |
| `billingAddressLine2` | `string` | yes | nullable |
| `billingCity` | `string` | yes | nullable |
| `billingState` | `string` | yes | nullable |
| `billingPostalCode` | `string` | yes | nullable |
| `billingCountry` | `string` | yes | nullable |
| `shippingAddressLine1` | `string` | yes | nullable |
| `shippingAddressLine2` | `string` | yes | nullable |
| `shippingCity` | `string` | yes | nullable |
| `shippingState` | `string` | yes | nullable |
| `shippingPostalCode` | `string` | yes | nullable |
| `shippingCountry` | `string` | yes | nullable |
| `crmProvider` | `"CUSTOMERMATES"` | yes | nullable |
| `externalContactId` | `string` | yes | nullable |
| `externalCompanyId` | `string` | yes | nullable |
| `externalAccountId` | `string` | yes | nullable |
| `crmLastSyncedAt` | `string` | yes | nullable |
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
const result = await sdk.customers.linkCustomerToCrm("customerId", {
  "externalContactId": "externalcontact_01J9XYZ",
  "externalCompanyId": "externalcompany_01J9XYZ",
  "externalAccountId": "externalaccount_01J9XYZ",
  "pushToCrm": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customers/{customerId}/crm-link" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "externalContactId": "externalcontact_01J9XYZ",
  "externalCompanyId": "externalcompany_01J9XYZ",
  "externalAccountId": "externalaccount_01J9XYZ",
  "pushToCrm": true
}'
```

## GET /api/v1/customers/:customerId/portal-account

### Get Portal Accounts

- SDK Method: `sdk.customers.getPortalAccounts`
- Auth Mode: `organization`
- Required Permissions: `customer:[read]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `items` | `({ _count: { sessions: number; }; createdAt: string; customerId: string; email: null \| string; emailVerified: boolean; failedLoginAttempt...` | yes | - |
| `items._count` | `{ sessions: number; }` | yes | - |
| `items._count.sessions` | `number` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.customerId` | `string` | yes | - |
| `items.email` | `string` | yes | nullable |
| `items.emailVerified` | `boolean` | yes | - |
| `items.failedLoginAttempts` | `number` | yes | - |
| `items.id` | `string` | yes | - |
| `items.invitedByUserId` | `string` | yes | nullable |
| `items.lastLoginAt` | `string` | yes | nullable |
| `items.lastLoginIp` | `string` | yes | nullable |
| `items.lockedUntil` | `string` | yes | nullable |
| `items.organizationId` | `string` | yes | - |
| `items.phone` | `string` | yes | nullable |
| `items.phoneVerified` | `boolean` | yes | - |
| `items.status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `items.suspendedAt` | `string` | yes | nullable |
| `items.suspendedByUserId` | `string` | yes | nullable |
| `items.suspendedReason` | `string` | yes | nullable |
| `items.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customers.getPortalAccounts("customerId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/customers/{customerId}/portal-account" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/customers/:customerId/portal-account

### Provision Portal Account

- SDK Method: `sdk.customers.provisionPortalAccount`
- Auth Mode: `organization`
- Required Permissions: `customer:[update]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | `string` | no | nullable |
| `phone` | `string` | no | nullable |
| `password` | `string` | no | - |
| `preVerified` | `boolean` | no | - |
| `sendOtp` | `boolean` | no | - |
| `channel` | `"EMAIL" \| "PHONE"` | no | enum: EMAIL, PHONE |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `customerId` | `string` | yes | - |
| `email` | `string` | yes | nullable |
| `phone` | `string` | yes | nullable |
| `emailVerified` | `boolean` | yes | - |
| `phoneVerified` | `boolean` | yes | - |
| `status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `invitedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `otpDispatched` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customers.provisionPortalAccount("customerId", {
  "email": "ops@acme.co.ke",
  "phone": "254712345678",
  "password": "string",
  "preVerified": true,
  "sendOtp": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customers/{customerId}/portal-account" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "email": "ops@acme.co.ke",
  "phone": "254712345678",
  "password": "string",
  "preVerified": true,
  "sendOtp": true
}'
```

## PATCH /api/v1/customers/:customerId/portal-account/:accountId/status

### Update Portal Account Status

- SDK Method: `sdk.customers.updatePortalAccountStatus`
- Auth Mode: `organization`
- Required Permissions: `customer:[update]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |
| `accountId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "SUSPENDED"` | yes | enum: ACTIVE, SUSPENDED |
| `reason` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `revokedSessions` | `number` | yes | - |
| `customerId` | `string` | yes | - |
| `email` | `string` | yes | nullable |
| `emailVerified` | `boolean` | yes | - |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `phone` | `string` | yes | nullable |
| `phoneVerified` | `boolean` | yes | - |
| `status` | `"ACTIVE" \| "LOCKED" \| "PENDING_VERIFICATION" \| "SUSPENDED"` | yes | enum: ACTIVE, LOCKED, PENDING_VERIFICATION, SUSPENDED |
| `suspendedAt` | `string` | yes | nullable |
| `suspendedReason` | `string` | yes | nullable |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customers.updatePortalAccountStatus("customerId", "accountId", {
  "status": "ACTIVE",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/customers/{customerId}/portal-account/{accountId}/status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ACTIVE",
  "reason": "string"
}'
```

## POST /api/v1/customers/:customerId/portal-account/:accountId/revoke-sessions

### Revoke Portal Account Sessions

- SDK Method: `sdk.customers.revokePortalAccountSessions`
- Auth Mode: `organization`
- Required Permissions: `customer:[update]`
- Controller: `CustomersController` (`apps/api/src/customers/customers.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customerId` | `string` |
| `accountId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `revoked` | `boolean` | yes | - |
| `accountId` | `string` | yes | - |
| `revokedSessions` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.customers.revokePortalAccountSessions("customerId", "accountId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/customers/{customerId}/portal-account/{accountId}/revoke-sessions" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
