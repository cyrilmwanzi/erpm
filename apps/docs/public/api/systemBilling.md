# System Billing Admin API Reference

> Scace REST API namespace `sdk.systemBilling` (Billing & Payments) — 23 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.systemBilling`
- HTML URL: https://docs.scace.io/api/systemBilling
- Markdown URL: https://docs.scace.io/api/systemBilling.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/system/billing/config` | `sdk.systemBilling.getPlatformConfig` | systemAdmin |
| PUT | `/api/v1/system/billing/config` | `sdk.systemBilling.updatePlatformConfig` | systemAdmin |
| PUT | `/api/v1/system/billing/mpesa-config` | `sdk.systemBilling.upsertPlatformMpesaConfig` | systemAdmin |
| POST | `/api/v1/system/billing/mpesa-config/rotate-token` | `sdk.systemBilling.rotatePlatformMpesaToken` | systemAdmin |
| POST | `/api/v1/system/billing/mpesa-config/test` | `sdk.systemBilling.testPlatformMpesaConnection` | systemAdmin |
| GET | `/api/v1/system/billing/plans` | `sdk.systemBilling.listPlans` | systemAdmin |
| POST | `/api/v1/system/billing/plans` | `sdk.systemBilling.createPlan` | systemAdmin |
| PATCH | `/api/v1/system/billing/plans/:planId` | `sdk.systemBilling.updatePlan` | systemAdmin |
| GET | `/api/v1/system/billing/organizations` | `sdk.systemBilling.listOrganizations` | systemAdmin |
| GET | `/api/v1/system/billing/organizations/:organizationId` | `sdk.systemBilling.getOrganizationBilling` | systemAdmin |
| PUT | `/api/v1/system/billing/organizations/:organizationId/subscription` | `sdk.systemBilling.updateOrganizationSubscription` | systemAdmin |
| PUT | `/api/v1/system/billing/organizations/:organizationId/override` | `sdk.systemBilling.upsertOrganizationOverride` | systemAdmin |
| DELETE | `/api/v1/system/billing/organizations/:organizationId/override` | `sdk.systemBilling.clearOrganizationOverride` | systemAdmin |
| POST | `/api/v1/system/billing/organizations/:organizationId/extend-trial` | `sdk.systemBilling.extendOrganizationTrial` | systemAdmin |
| POST | `/api/v1/system/billing/organizations/:organizationId/suspend` | `sdk.systemBilling.suspendOrganization` | systemAdmin |
| POST | `/api/v1/system/billing/organizations/:organizationId/reactivate` | `sdk.systemBilling.reactivateOrganization` | systemAdmin |
| POST | `/api/v1/system/billing/organizations/:organizationId/invoices` | `sdk.systemBilling.createAdminInvoice` | systemAdmin |
| POST | `/api/v1/system/billing/invoices/:invoiceId/mark-paid` | `sdk.systemBilling.markInvoicePaid` | systemAdmin |
| POST | `/api/v1/system/billing/invoices/:invoiceId/waive` | `sdk.systemBilling.waiveInvoice` | systemAdmin |
| POST | `/api/v1/system/billing/invoices/:invoiceId/void` | `sdk.systemBilling.voidInvoice` | systemAdmin |
| GET | `/api/v1/system/billing/audit-logs` | `sdk.systemBilling.listAuditLogs` | systemAdmin |
| GET | `/api/v1/system/billing/admins` | `sdk.systemBilling.listSystemAdmins` | systemAdmin |
| POST | `/api/v1/system/billing/admins/:userId/role` | `sdk.systemBilling.setUserPlatformRole` | systemAdmin |

## GET /api/v1/system/billing/config

### Get Platform Config

- SDK Method: `sdk.systemBilling.getPlatformConfig`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `billingConfig` | `{ id: string; autoTrialEnabled: boolean; defaultTrialDays: number; defaultGracePeriodDays: number; defaultCurrency: string; taxRateBps: n...` | yes | - |
| `billingConfig.id` | `string` | yes | - |
| `billingConfig.autoTrialEnabled` | `boolean` | yes | - |
| `billingConfig.defaultTrialDays` | `number` | yes | - |
| `billingConfig.defaultGracePeriodDays` | `number` | yes | - |
| `billingConfig.defaultCurrency` | `string` | yes | - |
| `billingConfig.taxRateBps` | `number` | yes | - |
| `billingConfig.mpesaEnabled` | `boolean` | yes | - |
| `billingConfig.allowMonthlyBilling` | `boolean` | yes | - |
| `billingConfig.allowAnnualBilling` | `boolean` | yes | - |
| `billingConfig.lockoutAfterGrace` | `boolean` | yes | - |
| `billingConfig.enforceQuotas` | `boolean` | yes | - |
| `billingConfig.enforceFeatureFlags` | `boolean` | yes | - |
| `billingConfig.billingSupportEmail` | `string` | yes | nullable |
| `billingConfig.updatedByUserId` | `string` | yes | nullable |
| `billingConfig.createdAt` | `string` | yes | - |
| `billingConfig.updatedAt` | `string` | yes | - |
| `mpesaConfig` | `{ id: string; isEnabled: boolean; environment: "LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"; shortcodeType: "PAYBILL" \| "TILL"; businessS...` | yes | - |
| `mpesaConfig.id` | `string` | yes | - |
| `mpesaConfig.isEnabled` | `boolean` | yes | - |
| `mpesaConfig.environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `mpesaConfig.shortcodeType` | `"PAYBILL" \| "TILL"` | yes | enum: PAYBILL, TILL |
| `mpesaConfig.businessShortCode` | `string` | yes | - |
| `mpesaConfig.partyB` | `string` | yes | nullable |
| `mpesaConfig.hasConsumerKey` | `boolean` | yes | - |
| `mpesaConfig.maskedConsumerKey` | `string` | yes | nullable |
| `mpesaConfig.hasConsumerSecret` | `boolean` | yes | - |
| `mpesaConfig.maskedConsumerSecret` | `string` | yes | nullable |
| `mpesaConfig.hasPasskey` | `boolean` | yes | - |
| `mpesaConfig.maskedPasskey` | `string` | yes | nullable |
| `mpesaConfig.callbackIpAllowlist` | `string[]` | yes | - |
| `mpesaConfig.accountReferencePrefix` | `string` | yes | nullable |
| `mpesaConfig.transactionDescTemplate` | `string` | yes | nullable |
| `mpesaConfig.stkCallbackTemplateUrl` | `string` | yes | - |
| `mpesaConfig.lastTestedAt` | `string` | yes | nullable |
| `mpesaConfig.lastTestStatus` | `string` | yes | nullable |
| `mpesaConfig.createdAt` | `string` | yes | - |
| `mpesaConfig.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.getPlatformConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/billing/config" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PUT /api/v1/system/billing/config

### Update Platform Config

- SDK Method: `sdk.systemBilling.updatePlatformConfig`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `autoTrialEnabled` | `boolean` | no | - |
| `defaultTrialDays` | `number` | no | - |
| `defaultGracePeriodDays` | `number` | no | - |
| `defaultCurrency` | `string` | no | - |
| `taxRateBps` | `number` | no | - |
| `mpesaEnabled` | `boolean` | no | - |
| `allowMonthlyBilling` | `boolean` | no | - |
| `allowAnnualBilling` | `boolean` | no | - |
| `lockoutAfterGrace` | `boolean` | no | - |
| `enforceQuotas` | `boolean` | no | - |
| `enforceFeatureFlags` | `boolean` | no | - |
| `billingSupportEmail` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `autoTrialEnabled` | `boolean` | yes | - |
| `defaultTrialDays` | `number` | yes | - |
| `defaultGracePeriodDays` | `number` | yes | - |
| `defaultCurrency` | `string` | yes | - |
| `taxRateBps` | `number` | yes | - |
| `mpesaEnabled` | `boolean` | yes | - |
| `allowMonthlyBilling` | `boolean` | yes | - |
| `allowAnnualBilling` | `boolean` | yes | - |
| `lockoutAfterGrace` | `boolean` | yes | - |
| `enforceQuotas` | `boolean` | yes | - |
| `enforceFeatureFlags` | `boolean` | yes | - |
| `billingSupportEmail` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.updatePlatformConfig({
  "autoTrialEnabled": true,
  "defaultTrialDays": 7,
  "defaultGracePeriodDays": 7,
  "defaultCurrency": "KES",
  "taxRateBps": 1
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/system/billing/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "autoTrialEnabled": true,
  "defaultTrialDays": 7,
  "defaultGracePeriodDays": 7,
  "defaultCurrency": "KES",
  "taxRateBps": 1
}'
```

## PUT /api/v1/system/billing/mpesa-config

### Upsert Platform Mpesa Config

- SDK Method: `sdk.systemBilling.upsertPlatformMpesaConfig`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isEnabled` | `boolean` | no | - |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | no | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `shortcodeType` | `"PAYBILL" \| "TILL"` | no | enum: PAYBILL, TILL |
| `businessShortCode` | `string` | yes | - |
| `partyB` | `string` | no | nullable |
| `consumerKey` | `string` | no | nullable |
| `consumerSecret` | `string` | no | nullable |
| `passkey` | `string` | no | nullable |
| `callbackIpAllowlist` | `string[]` | no | - |
| `accountReferencePrefix` | `string` | no | nullable |
| `transactionDescTemplate` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `shortcodeType` | `"PAYBILL" \| "TILL"` | yes | enum: PAYBILL, TILL |
| `businessShortCode` | `string` | yes | - |
| `partyB` | `string` | yes | nullable |
| `hasConsumerKey` | `boolean` | yes | - |
| `maskedConsumerKey` | `string` | yes | nullable |
| `hasConsumerSecret` | `boolean` | yes | - |
| `maskedConsumerSecret` | `string` | yes | nullable |
| `hasPasskey` | `boolean` | yes | - |
| `maskedPasskey` | `string` | yes | nullable |
| `callbackIpAllowlist` | `string[]` | yes | - |
| `accountReferencePrefix` | `string` | yes | nullable |
| `transactionDescTemplate` | `string` | yes | nullable |
| `stkCallbackTemplateUrl` | `string` | yes | - |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.upsertPlatformMpesaConfig({
  "isEnabled": true,
  "environment": "LOCAL_SIMULATOR",
  "shortcodeType": "PAYBILL",
  "businessShortCode": "174379",
  "partyB": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/system/billing/mpesa-config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "isEnabled": true,
  "environment": "LOCAL_SIMULATOR",
  "shortcodeType": "PAYBILL",
  "businessShortCode": "174379",
  "partyB": "string"
}'
```

## POST /api/v1/system/billing/mpesa-config/rotate-token

### Rotate Platform Mpesa Token

- SDK Method: `sdk.systemBilling.rotatePlatformMpesaToken`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `shortcodeType` | `"PAYBILL" \| "TILL"` | yes | enum: PAYBILL, TILL |
| `businessShortCode` | `string` | yes | - |
| `partyB` | `string` | yes | nullable |
| `hasConsumerKey` | `boolean` | yes | - |
| `maskedConsumerKey` | `string` | yes | nullable |
| `hasConsumerSecret` | `boolean` | yes | - |
| `maskedConsumerSecret` | `string` | yes | nullable |
| `hasPasskey` | `boolean` | yes | - |
| `maskedPasskey` | `string` | yes | nullable |
| `callbackIpAllowlist` | `string[]` | yes | - |
| `accountReferencePrefix` | `string` | yes | nullable |
| `transactionDescTemplate` | `string` | yes | nullable |
| `stkCallbackTemplateUrl` | `string` | yes | - |
| `lastTestedAt` | `string` | yes | nullable |
| `lastTestStatus` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.rotatePlatformMpesaToken();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/mpesa-config/rotate-token" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/system/billing/mpesa-config/test

### Test Platform Mpesa Connection

- SDK Method: `sdk.systemBilling.testPlatformMpesaConnection`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `status` | `string` | yes | - |
| `simulated` | `boolean` | yes | - |
| `testedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.testPlatformMpesaConnection();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/mpesa-config/test" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/system/billing/plans

### List Plans

- SDK Method: `sdk.systemBilling.listPlans`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; so...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.listPlans();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/billing/plans" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/system/billing/plans

### Create Plan

- SDK Method: `sdk.systemBilling.createPlan`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `isActive` | `boolean` | no | - |
| `isPublic` | `boolean` | no | - |
| `isDefaultTrial` | `boolean` | no | - |
| `sortOrder` | `number` | no | - |
| `currency` | `string` | no | - |
| `monthlyPriceCents` | `number` | yes | - |
| `annualPriceCents` | `number` | yes | - |
| `trialDays` | `number` | no | - |
| `gracePeriodDays` | `number` | no | - |
| `maxMembers` | `number` | no | nullable |
| `maxLocations` | `number` | no | nullable |
| `maxItems` | `number` | no | nullable |
| `maxMonthlyOrders` | `number` | no | nullable |
| `maxStorageBytes` | `number` | no | nullable |
| `features` | `Record<string, boolean>` | no | - |

#### Response Type

```ts
({ id: string; code: string; name: string; description: null | string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sortOrder: number; currency: string; monthlyPriceCents: number; annualPriceCents: number; trialDays: number; gracePeriodDays: number; maxMembers: null | number; maxLocations: null | number; maxItems: null | number; maxMonthlyOrders: null | number; maxStorageBytes: null | number; features: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; createdAt: string; updatedAt: string; }) & ({ maxStorageBytes: null | number; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.createPlan({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "isActive": true,
  "isPublic": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/plans" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "isActive": true,
  "isPublic": true
}'
```

## PATCH /api/v1/system/billing/plans/:planId

### Update Plan

- SDK Method: `sdk.systemBilling.updatePlan`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `planId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `isActive` | `boolean` | no | - |
| `isPublic` | `boolean` | no | - |
| `isDefaultTrial` | `boolean` | no | - |
| `sortOrder` | `number` | no | - |
| `currency` | `string` | no | - |
| `monthlyPriceCents` | `number` | no | - |
| `annualPriceCents` | `number` | no | - |
| `trialDays` | `number` | no | - |
| `gracePeriodDays` | `number` | no | - |
| `maxMembers` | `number` | no | nullable |
| `maxLocations` | `number` | no | nullable |
| `maxItems` | `number` | no | nullable |
| `maxMonthlyOrders` | `number` | no | nullable |
| `maxStorageBytes` | `number` | no | nullable |
| `features` | `Record<string, boolean>` | no | - |

#### Response Type

```ts
({ id: string; code: string; name: string; description: null | string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sortOrder: number; currency: string; monthlyPriceCents: number; annualPriceCents: number; trialDays: number; gracePeriodDays: number; maxMembers: null | number; maxLocations: null | number; maxItems: null | number; maxMonthlyOrders: null | number; maxStorageBytes: null | number; features: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; createdAt: string; updatedAt: string; }) & ({ maxStorageBytes: null | number; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.updatePlan("planId", {
  "name": "Acme Operations",
  "description": "string",
  "isActive": true,
  "isPublic": true,
  "isDefaultTrial": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/system/billing/plans/{planId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "description": "string",
  "isActive": true,
  "isPublic": true,
  "isDefaultTrial": true
}'
```

## GET /api/v1/system/billing/organizations

### List Organizations

- SDK Method: `sdk.systemBilling.listOrganizations`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `search` | `string` | no | - |
| `status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | no | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `hasOverride` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ organization: { id: string; name: string; slug: string; createdAt: string; counts: { items: number; locations: number; members: number...` | yes | - |
| `items.organization` | `{ id: string; name: string; slug: string; createdAt: string; counts: { items: number; locations: number; members: number; }; }` | yes | - |
| `items.organization.id` | `string` | yes | - |
| `items.organization.name` | `string` | yes | - |
| `items.organization.slug` | `string` | yes | - |
| `items.organization.createdAt` | `string` | yes | - |
| `items.organization.counts` | `{ items: number; locations: number; members: number; }` | yes | - |
| `items.organization.counts.items` | `number` | yes | - |
| `items.organization.counts.locations` | `number` | yes | - |
| `items.organization.counts.members` | `number` | yes | - |
| `items.entitlement` | `{ organizationId: string; subscriptionId: string; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \|...` | yes | - |
| `items.entitlement.organizationId` | `string` | yes | - |
| `items.entitlement.subscriptionId` | `string` | yes | - |
| `items.entitlement.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `items.entitlement.persistedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `items.entitlement.isLockedOut` | `boolean` | yes | - |
| `items.entitlement.inGracePeriod` | `boolean` | yes | - |
| `items.entitlement.isExempt` | `boolean` | yes | - |
| `items.entitlement.exemptUntil` | `string` | yes | nullable |
| `items.entitlement.hasActiveOverride` | `boolean` | yes | - |
| `items.entitlement.overrideReason` | `string` | yes | nullable |
| `items.entitlement.planId` | `string` | yes | - |
| `items.entitlement.planCode` | `string` | yes | - |
| `items.entitlement.planName` | `string` | yes | - |
| `items.entitlement.billingCycle` | `string` | yes | - |
| `items.entitlement.trialStartsAt` | `string` | yes | nullable |
| `items.entitlement.trialEndsAt` | `string` | yes | nullable |
| `items.entitlement.currentPeriodStart` | `string` | yes | nullable |
| `items.entitlement.currentPeriodEnd` | `string` | yes | nullable |
| `items.entitlement.gracePeriodEndsAt` | `string` | yes | nullable |
| `items.entitlement.daysRemainingInTrial` | `number` | yes | nullable |
| `items.entitlement.daysRemainingInGrace` | `number` | yes | nullable |
| `items.entitlement.limits` | `{ maxMembers: null \| number; maxLocations: null \| number; maxItems: null \| number; maxMonthlyOrders: null \| number; maxStorageBytes: null...` | yes | - |
| `items.entitlement.limits.maxMembers` | `number` | yes | nullable |
| `items.entitlement.limits.maxLocations` | `number` | yes | nullable |
| `items.entitlement.limits.maxItems` | `number` | yes | nullable |
| `items.entitlement.limits.maxMonthlyOrders` | `number` | yes | nullable |
| `items.entitlement.limits.maxStorageBytes` | `number` | yes | nullable |
| `items.entitlement.features` | `Record<string, boolean>` | yes | - |
| `items.entitlement.discountPercent` | `number` | yes | - |
| `items.entitlement.mpesaPaymentAvailable` | `boolean` | yes | - |
| `items.entitlement.mpesaEnvironment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `items.entitlement.enforceQuotas` | `boolean` | yes | - |
| `items.entitlement.enforceFeatureFlags` | `boolean` | yes | - |
| `items.entitlement.lockoutReason` | `string` | yes | nullable |
| `items.override` | `({ id: string; organizationId: string; isActive: boolean; exemptFromBilling: boolean; exemptUntil: JsonValue; forceStatus: JsonValue; for...` | yes | nullable |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.listOrganizations({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/billing/organizations" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/system/billing/organizations/:organizationId

### Get Organization Billing

- SDK Method: `sdk.systemBilling.getOrganizationBilling`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organization` | `{ createdAt: string; id: string; name: string; slug: string; }` | yes | - |
| `organization.createdAt` | `string` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `subscription` | `{ id: string; organizationId: string; planId: string; billingCycle: "ANNUAL" \| "MONTHLY"; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GR...` | yes | nullable |
| `subscription.id` | `string` | yes | - |
| `subscription.organizationId` | `string` | yes | - |
| `subscription.planId` | `string` | yes | - |
| `subscription.billingCycle` | `"ANNUAL" \| "MONTHLY"` | yes | enum: ANNUAL, MONTHLY |
| `subscription.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `subscription.trialStartsAt` | `string` | yes | nullable |
| `subscription.trialEndsAt` | `string` | yes | nullable |
| `subscription.currentPeriodStart` | `string` | yes | nullable |
| `subscription.currentPeriodEnd` | `string` | yes | nullable |
| `subscription.gracePeriodEndsAt` | `string` | yes | nullable |
| `subscription.cancelAtPeriodEnd` | `boolean` | yes | - |
| `subscription.canceledAt` | `string` | yes | nullable |
| `subscription.suspendedAt` | `string` | yes | nullable |
| `subscription.suspensionReason` | `string` | yes | nullable |
| `subscription.lockedAt` | `string` | yes | nullable |
| `subscription.lastEnforcedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | nullable; enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `subscription.lastStatusEvaluatedAt` | `string` | yes | nullable |
| `subscription.lastPaymentAt` | `string` | yes | nullable |
| `subscription.metadata` | `JsonValue` | yes | - |
| `subscription.createdAt` | `string` | yes | - |
| `subscription.updatedAt` | `string` | yes | - |
| `subscription.plan` | `({ id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sor...` | yes | - |
| `override` | `({ id: string; organizationId: string; isActive: boolean; exemptFromBilling: boolean; exemptUntil: null \| string; forceStatus: null \| "AC...` | yes | nullable |
| `entitlement` | `{ organizationId: string; subscriptionId: string; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \|...` | yes | - |
| `entitlement.organizationId` | `string` | yes | - |
| `entitlement.subscriptionId` | `string` | yes | - |
| `entitlement.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.persistedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.isLockedOut` | `boolean` | yes | - |
| `entitlement.inGracePeriod` | `boolean` | yes | - |
| `entitlement.isExempt` | `boolean` | yes | - |
| `entitlement.exemptUntil` | `string` | yes | nullable |
| `entitlement.hasActiveOverride` | `boolean` | yes | - |
| `entitlement.overrideReason` | `string` | yes | nullable |
| `entitlement.planId` | `string` | yes | - |
| `entitlement.planCode` | `string` | yes | - |
| `entitlement.planName` | `string` | yes | - |
| `entitlement.billingCycle` | `string` | yes | - |
| `entitlement.trialStartsAt` | `string` | yes | nullable |
| `entitlement.trialEndsAt` | `string` | yes | nullable |
| `entitlement.currentPeriodStart` | `string` | yes | nullable |
| `entitlement.currentPeriodEnd` | `string` | yes | nullable |
| `entitlement.gracePeriodEndsAt` | `string` | yes | nullable |
| `entitlement.daysRemainingInTrial` | `number` | yes | nullable |
| `entitlement.daysRemainingInGrace` | `number` | yes | nullable |
| `entitlement.limits` | `{ maxMembers: null \| number; maxLocations: null \| number; maxItems: null \| number; maxMonthlyOrders: null \| number; maxStorageBytes: null...` | yes | - |
| `entitlement.limits.maxMembers` | `number` | yes | nullable |
| `entitlement.limits.maxLocations` | `number` | yes | nullable |
| `entitlement.limits.maxItems` | `number` | yes | nullable |
| `entitlement.limits.maxMonthlyOrders` | `number` | yes | nullable |
| `entitlement.limits.maxStorageBytes` | `number` | yes | nullable |
| `entitlement.features` | `Record<string, boolean>` | yes | - |
| `entitlement.discountPercent` | `number` | yes | - |
| `entitlement.mpesaPaymentAvailable` | `boolean` | yes | - |
| `entitlement.mpesaEnvironment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `entitlement.enforceQuotas` | `boolean` | yes | - |
| `entitlement.enforceFeatureFlags` | `boolean` | yes | - |
| `entitlement.lockoutReason` | `string` | yes | nullable |
| `usage` | `{ membersAndInvitations: number; locations: number; items: number; monthlyOrders: number; storageBytes: number; }` | yes | - |
| `usage.membersAndInvitations` | `number` | yes | - |
| `usage.locations` | `number` | yes | - |
| `usage.items` | `number` | yes | - |
| `usage.monthlyOrders` | `number` | yes | - |
| `usage.storageBytes` | `number` | yes | - |
| `invoices` | `({ plan: { code: string; id: string; name: string; }; } & ({ id: string; invoiceNumber: string; organizationId: string; planId: string; b...` | yes | - |
| `payments` | `({ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; sta...` | yes | - |
| `payments.id` | `string` | yes | - |
| `payments.referenceNumber` | `string` | yes | - |
| `payments.organizationId` | `string` | yes | - |
| `payments.invoiceId` | `string` | yes | - |
| `payments.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `payments.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `payments.currency` | `string` | yes | - |
| `payments.amountCents` | `number` | yes | - |
| `payments.phoneNumber` | `string` | yes | nullable |
| `payments.accountReference` | `string` | yes | nullable |
| `payments.merchantRequestId` | `string` | yes | nullable |
| `payments.checkoutRequestId` | `string` | yes | nullable |
| `payments.mpesaReceiptNumber` | `string` | yes | nullable |
| `payments.resultCode` | `string` | yes | nullable |
| `payments.resultDesc` | `string` | yes | nullable |
| `payments.initiatedByUserId` | `string` | yes | nullable |
| `payments.processedAt` | `string` | yes | nullable |
| `payments.rawCallbackPayload` | `JsonValue` | yes | - |
| `payments.notes` | `string` | yes | nullable |
| `payments.createdAt` | `string` | yes | - |
| `payments.updatedAt` | `string` | yes | - |
| `auditLogs` | `({ id: string; actorUserId: null \| string; organizationId: null \| string; action: string; resourceType: string; resourceId: null \| string...` | yes | - |
| `auditLogs.id` | `string` | yes | - |
| `auditLogs.actorUserId` | `string` | yes | nullable |
| `auditLogs.organizationId` | `string` | yes | nullable |
| `auditLogs.action` | `string` | yes | - |
| `auditLogs.resourceType` | `string` | yes | - |
| `auditLogs.resourceId` | `string` | yes | nullable |
| `auditLogs.metadata` | `JsonValue` | yes | - |
| `auditLogs.ipAddress` | `string` | yes | nullable |
| `auditLogs.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.getOrganizationBilling("organizationId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/billing/organizations/{organizationId}" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## PUT /api/v1/system/billing/organizations/:organizationId/subscription

### Update Organization Subscription

- SDK Method: `sdk.systemBilling.updateOrganizationSubscription`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `planId` | `string` | no | - |
| `billingCycle` | `"ANNUAL" \| "MONTHLY"` | no | enum: ANNUAL, MONTHLY |
| `status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | no | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `trialEndsAt` | `string` | no | nullable |
| `currentPeriodStart` | `string` | no | nullable |
| `currentPeriodEnd` | `string` | no | nullable |
| `gracePeriodEndsAt` | `string` | no | nullable |
| `cancelAtPeriodEnd` | `boolean` | no | - |
| `suspensionReason` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `subscription` | `{ id: string; organizationId: string; planId: string; billingCycle: "ANNUAL" \| "MONTHLY"; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GR...` | yes | - |
| `subscription.id` | `string` | yes | - |
| `subscription.organizationId` | `string` | yes | - |
| `subscription.planId` | `string` | yes | - |
| `subscription.billingCycle` | `"ANNUAL" \| "MONTHLY"` | yes | enum: ANNUAL, MONTHLY |
| `subscription.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `subscription.trialStartsAt` | `string` | yes | nullable |
| `subscription.trialEndsAt` | `string` | yes | nullable |
| `subscription.currentPeriodStart` | `string` | yes | nullable |
| `subscription.currentPeriodEnd` | `string` | yes | nullable |
| `subscription.gracePeriodEndsAt` | `string` | yes | nullable |
| `subscription.cancelAtPeriodEnd` | `boolean` | yes | - |
| `subscription.canceledAt` | `string` | yes | nullable |
| `subscription.suspendedAt` | `string` | yes | nullable |
| `subscription.suspensionReason` | `string` | yes | nullable |
| `subscription.lockedAt` | `string` | yes | nullable |
| `subscription.lastEnforcedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | nullable; enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `subscription.lastStatusEvaluatedAt` | `string` | yes | nullable |
| `subscription.lastPaymentAt` | `string` | yes | nullable |
| `subscription.metadata` | `JsonValue` | yes | - |
| `subscription.createdAt` | `string` | yes | - |
| `subscription.updatedAt` | `string` | yes | - |
| `subscription.plan` | `({ id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sor...` | yes | - |
| `entitlement` | `{ organizationId: string; subscriptionId: string; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \|...` | yes | - |
| `entitlement.organizationId` | `string` | yes | - |
| `entitlement.subscriptionId` | `string` | yes | - |
| `entitlement.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.persistedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.isLockedOut` | `boolean` | yes | - |
| `entitlement.inGracePeriod` | `boolean` | yes | - |
| `entitlement.isExempt` | `boolean` | yes | - |
| `entitlement.exemptUntil` | `string` | yes | nullable |
| `entitlement.hasActiveOverride` | `boolean` | yes | - |
| `entitlement.overrideReason` | `string` | yes | nullable |
| `entitlement.planId` | `string` | yes | - |
| `entitlement.planCode` | `string` | yes | - |
| `entitlement.planName` | `string` | yes | - |
| `entitlement.billingCycle` | `string` | yes | - |
| `entitlement.trialStartsAt` | `string` | yes | nullable |
| `entitlement.trialEndsAt` | `string` | yes | nullable |
| `entitlement.currentPeriodStart` | `string` | yes | nullable |
| `entitlement.currentPeriodEnd` | `string` | yes | nullable |
| `entitlement.gracePeriodEndsAt` | `string` | yes | nullable |
| `entitlement.daysRemainingInTrial` | `number` | yes | nullable |
| `entitlement.daysRemainingInGrace` | `number` | yes | nullable |
| `entitlement.limits` | `{ maxMembers: null \| number; maxLocations: null \| number; maxItems: null \| number; maxMonthlyOrders: null \| number; maxStorageBytes: null...` | yes | - |
| `entitlement.limits.maxMembers` | `number` | yes | nullable |
| `entitlement.limits.maxLocations` | `number` | yes | nullable |
| `entitlement.limits.maxItems` | `number` | yes | nullable |
| `entitlement.limits.maxMonthlyOrders` | `number` | yes | nullable |
| `entitlement.limits.maxStorageBytes` | `number` | yes | nullable |
| `entitlement.features` | `Record<string, boolean>` | yes | - |
| `entitlement.discountPercent` | `number` | yes | - |
| `entitlement.mpesaPaymentAvailable` | `boolean` | yes | - |
| `entitlement.mpesaEnvironment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `entitlement.enforceQuotas` | `boolean` | yes | - |
| `entitlement.enforceFeatureFlags` | `boolean` | yes | - |
| `entitlement.lockoutReason` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.updateOrganizationSubscription("organizationId", {
  "planId": "plan_01J9XYZ",
  "billingCycle": "ANNUAL",
  "status": "ACTIVE",
  "trialEndsAt": "2026-12-31T00:00:00.000Z",
  "currentPeriodStart": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/system/billing/organizations/{organizationId}/subscription" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "planId": "plan_01J9XYZ",
  "billingCycle": "ANNUAL",
  "status": "ACTIVE",
  "trialEndsAt": "2026-12-31T00:00:00.000Z",
  "currentPeriodStart": "string"
}'
```

## PUT /api/v1/system/billing/organizations/:organizationId/override

### Upsert Organization Override

- SDK Method: `sdk.systemBilling.upsertOrganizationOverride`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isActive` | `boolean` | no | - |
| `exemptFromBilling` | `boolean` | no | - |
| `exemptUntil` | `string` | no | nullable |
| `forceStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | no | nullable; enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `forcePlanId` | `string` | no | nullable |
| `customTrialEndsAt` | `string` | no | nullable |
| `customGracePeriodEndsAt` | `string` | no | nullable |
| `customMaxMembers` | `number` | no | nullable |
| `customMaxLocations` | `number` | no | nullable |
| `customMaxItems` | `number` | no | nullable |
| `customMaxMonthlyOrders` | `number` | no | nullable |
| `customMaxStorageBytes` | `number` | no | nullable |
| `discountPercent` | `number` | no | nullable |
| `allowMpesaOverride` | `boolean` | no | nullable |
| `featureOverrides` | `Record<string, boolean>` | no | nullable |
| `reason` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `override` | `({ id: string; organizationId: string; isActive: boolean; exemptFromBilling: boolean; exemptUntil: null \| string; forceStatus: null \| "AC...` | yes | - |
| `entitlement` | `{ organizationId: string; subscriptionId: string; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \|...` | yes | - |
| `entitlement.organizationId` | `string` | yes | - |
| `entitlement.subscriptionId` | `string` | yes | - |
| `entitlement.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.persistedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.isLockedOut` | `boolean` | yes | - |
| `entitlement.inGracePeriod` | `boolean` | yes | - |
| `entitlement.isExempt` | `boolean` | yes | - |
| `entitlement.exemptUntil` | `string` | yes | nullable |
| `entitlement.hasActiveOverride` | `boolean` | yes | - |
| `entitlement.overrideReason` | `string` | yes | nullable |
| `entitlement.planId` | `string` | yes | - |
| `entitlement.planCode` | `string` | yes | - |
| `entitlement.planName` | `string` | yes | - |
| `entitlement.billingCycle` | `string` | yes | - |
| `entitlement.trialStartsAt` | `string` | yes | nullable |
| `entitlement.trialEndsAt` | `string` | yes | nullable |
| `entitlement.currentPeriodStart` | `string` | yes | nullable |
| `entitlement.currentPeriodEnd` | `string` | yes | nullable |
| `entitlement.gracePeriodEndsAt` | `string` | yes | nullable |
| `entitlement.daysRemainingInTrial` | `number` | yes | nullable |
| `entitlement.daysRemainingInGrace` | `number` | yes | nullable |
| `entitlement.limits` | `{ maxMembers: null \| number; maxLocations: null \| number; maxItems: null \| number; maxMonthlyOrders: null \| number; maxStorageBytes: null...` | yes | - |
| `entitlement.limits.maxMembers` | `number` | yes | nullable |
| `entitlement.limits.maxLocations` | `number` | yes | nullable |
| `entitlement.limits.maxItems` | `number` | yes | nullable |
| `entitlement.limits.maxMonthlyOrders` | `number` | yes | nullable |
| `entitlement.limits.maxStorageBytes` | `number` | yes | nullable |
| `entitlement.features` | `Record<string, boolean>` | yes | - |
| `entitlement.discountPercent` | `number` | yes | - |
| `entitlement.mpesaPaymentAvailable` | `boolean` | yes | - |
| `entitlement.mpesaEnvironment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `entitlement.enforceQuotas` | `boolean` | yes | - |
| `entitlement.enforceFeatureFlags` | `boolean` | yes | - |
| `entitlement.lockoutReason` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.upsertOrganizationOverride("organizationId", {
  "isActive": true,
  "exemptFromBilling": true,
  "exemptUntil": "string",
  "forceStatus": "ACTIVE",
  "forcePlanId": "forceplan_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/system/billing/organizations/{organizationId}/override" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "isActive": true,
  "exemptFromBilling": true,
  "exemptUntil": "string",
  "forceStatus": "ACTIVE",
  "forcePlanId": "forceplan_01J9XYZ"
}'
```

## DELETE /api/v1/system/billing/organizations/:organizationId/override

### Clear Organization Override

- SDK Method: `sdk.systemBilling.clearOrganizationOverride`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cleared` | `boolean` | yes | - |
| `entitlement` | `{ organizationId: string; subscriptionId: string; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \|...` | yes | - |
| `entitlement.organizationId` | `string` | yes | - |
| `entitlement.subscriptionId` | `string` | yes | - |
| `entitlement.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.persistedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.isLockedOut` | `boolean` | yes | - |
| `entitlement.inGracePeriod` | `boolean` | yes | - |
| `entitlement.isExempt` | `boolean` | yes | - |
| `entitlement.exemptUntil` | `string` | yes | nullable |
| `entitlement.hasActiveOverride` | `boolean` | yes | - |
| `entitlement.overrideReason` | `string` | yes | nullable |
| `entitlement.planId` | `string` | yes | - |
| `entitlement.planCode` | `string` | yes | - |
| `entitlement.planName` | `string` | yes | - |
| `entitlement.billingCycle` | `string` | yes | - |
| `entitlement.trialStartsAt` | `string` | yes | nullable |
| `entitlement.trialEndsAt` | `string` | yes | nullable |
| `entitlement.currentPeriodStart` | `string` | yes | nullable |
| `entitlement.currentPeriodEnd` | `string` | yes | nullable |
| `entitlement.gracePeriodEndsAt` | `string` | yes | nullable |
| `entitlement.daysRemainingInTrial` | `number` | yes | nullable |
| `entitlement.daysRemainingInGrace` | `number` | yes | nullable |
| `entitlement.limits` | `{ maxMembers: null \| number; maxLocations: null \| number; maxItems: null \| number; maxMonthlyOrders: null \| number; maxStorageBytes: null...` | yes | - |
| `entitlement.limits.maxMembers` | `number` | yes | nullable |
| `entitlement.limits.maxLocations` | `number` | yes | nullable |
| `entitlement.limits.maxItems` | `number` | yes | nullable |
| `entitlement.limits.maxMonthlyOrders` | `number` | yes | nullable |
| `entitlement.limits.maxStorageBytes` | `number` | yes | nullable |
| `entitlement.features` | `Record<string, boolean>` | yes | - |
| `entitlement.discountPercent` | `number` | yes | - |
| `entitlement.mpesaPaymentAvailable` | `boolean` | yes | - |
| `entitlement.mpesaEnvironment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `entitlement.enforceQuotas` | `boolean` | yes | - |
| `entitlement.enforceFeatureFlags` | `boolean` | yes | - |
| `entitlement.lockoutReason` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.clearOrganizationOverride("organizationId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/system/billing/organizations/{organizationId}/override" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/system/billing/organizations/:organizationId/extend-trial

### Extend Organization Trial

- SDK Method: `sdk.systemBilling.extendOrganizationTrial`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `additionalDays` | `number` | no | - |
| `trialEndsAt` | `string` | no | - |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `subscriptionId` | `string` | yes | - |
| `status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `persistedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `isLockedOut` | `boolean` | yes | - |
| `inGracePeriod` | `boolean` | yes | - |
| `isExempt` | `boolean` | yes | - |
| `exemptUntil` | `string` | yes | nullable |
| `hasActiveOverride` | `boolean` | yes | - |
| `overrideReason` | `string` | yes | nullable |
| `planId` | `string` | yes | - |
| `planCode` | `string` | yes | - |
| `planName` | `string` | yes | - |
| `billingCycle` | `string` | yes | - |
| `trialStartsAt` | `string` | yes | nullable |
| `trialEndsAt` | `string` | yes | nullable |
| `currentPeriodStart` | `string` | yes | nullable |
| `currentPeriodEnd` | `string` | yes | nullable |
| `gracePeriodEndsAt` | `string` | yes | nullable |
| `daysRemainingInTrial` | `number` | yes | nullable |
| `daysRemainingInGrace` | `number` | yes | nullable |
| `limits` | `{ maxMembers: null \| number; maxLocations: null \| number; maxItems: null \| number; maxMonthlyOrders: null \| number; maxStorageBytes: null...` | yes | - |
| `limits.maxMembers` | `number` | yes | nullable |
| `limits.maxLocations` | `number` | yes | nullable |
| `limits.maxItems` | `number` | yes | nullable |
| `limits.maxMonthlyOrders` | `number` | yes | nullable |
| `limits.maxStorageBytes` | `number` | yes | nullable |
| `features` | `Record<string, boolean>` | yes | - |
| `discountPercent` | `number` | yes | - |
| `mpesaPaymentAvailable` | `boolean` | yes | - |
| `mpesaEnvironment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `enforceQuotas` | `boolean` | yes | - |
| `enforceFeatureFlags` | `boolean` | yes | - |
| `lockoutReason` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.extendOrganizationTrial("organizationId", {
  "additionalDays": 7,
  "trialEndsAt": "2026-12-31T00:00:00.000Z",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/organizations/{organizationId}/extend-trial" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "additionalDays": 7,
  "trialEndsAt": "2026-12-31T00:00:00.000Z",
  "reason": "string"
}'
```

## POST /api/v1/system/billing/organizations/:organizationId/suspend

### Suspend Organization

- SDK Method: `sdk.systemBilling.suspendOrganization`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `subscription` | `{ id: string; organizationId: string; planId: string; billingCycle: "ANNUAL" \| "MONTHLY"; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GR...` | yes | - |
| `subscription.id` | `string` | yes | - |
| `subscription.organizationId` | `string` | yes | - |
| `subscription.planId` | `string` | yes | - |
| `subscription.billingCycle` | `"ANNUAL" \| "MONTHLY"` | yes | enum: ANNUAL, MONTHLY |
| `subscription.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `subscription.trialStartsAt` | `string` | yes | nullable |
| `subscription.trialEndsAt` | `string` | yes | nullable |
| `subscription.currentPeriodStart` | `string` | yes | nullable |
| `subscription.currentPeriodEnd` | `string` | yes | nullable |
| `subscription.gracePeriodEndsAt` | `string` | yes | nullable |
| `subscription.cancelAtPeriodEnd` | `boolean` | yes | - |
| `subscription.canceledAt` | `string` | yes | nullable |
| `subscription.suspendedAt` | `string` | yes | nullable |
| `subscription.suspensionReason` | `string` | yes | nullable |
| `subscription.lockedAt` | `string` | yes | nullable |
| `subscription.lastEnforcedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | nullable; enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `subscription.lastStatusEvaluatedAt` | `string` | yes | nullable |
| `subscription.lastPaymentAt` | `string` | yes | nullable |
| `subscription.metadata` | `JsonValue` | yes | - |
| `subscription.createdAt` | `string` | yes | - |
| `subscription.updatedAt` | `string` | yes | - |
| `subscription.plan` | `({ id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sor...` | yes | - |
| `entitlement` | `{ organizationId: string; subscriptionId: string; status: "ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \|...` | yes | - |
| `entitlement.organizationId` | `string` | yes | - |
| `entitlement.subscriptionId` | `string` | yes | - |
| `entitlement.status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.persistedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `entitlement.isLockedOut` | `boolean` | yes | - |
| `entitlement.inGracePeriod` | `boolean` | yes | - |
| `entitlement.isExempt` | `boolean` | yes | - |
| `entitlement.exemptUntil` | `string` | yes | nullable |
| `entitlement.hasActiveOverride` | `boolean` | yes | - |
| `entitlement.overrideReason` | `string` | yes | nullable |
| `entitlement.planId` | `string` | yes | - |
| `entitlement.planCode` | `string` | yes | - |
| `entitlement.planName` | `string` | yes | - |
| `entitlement.billingCycle` | `string` | yes | - |
| `entitlement.trialStartsAt` | `string` | yes | nullable |
| `entitlement.trialEndsAt` | `string` | yes | nullable |
| `entitlement.currentPeriodStart` | `string` | yes | nullable |
| `entitlement.currentPeriodEnd` | `string` | yes | nullable |
| `entitlement.gracePeriodEndsAt` | `string` | yes | nullable |
| `entitlement.daysRemainingInTrial` | `number` | yes | nullable |
| `entitlement.daysRemainingInGrace` | `number` | yes | nullable |
| `entitlement.limits` | `{ maxMembers: null \| number; maxLocations: null \| number; maxItems: null \| number; maxMonthlyOrders: null \| number; maxStorageBytes: null...` | yes | - |
| `entitlement.limits.maxMembers` | `number` | yes | nullable |
| `entitlement.limits.maxLocations` | `number` | yes | nullable |
| `entitlement.limits.maxItems` | `number` | yes | nullable |
| `entitlement.limits.maxMonthlyOrders` | `number` | yes | nullable |
| `entitlement.limits.maxStorageBytes` | `number` | yes | nullable |
| `entitlement.features` | `Record<string, boolean>` | yes | - |
| `entitlement.discountPercent` | `number` | yes | - |
| `entitlement.mpesaPaymentAvailable` | `boolean` | yes | - |
| `entitlement.mpesaEnvironment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `entitlement.enforceQuotas` | `boolean` | yes | - |
| `entitlement.enforceFeatureFlags` | `boolean` | yes | - |
| `entitlement.lockoutReason` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.suspendOrganization("organizationId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/organizations/{organizationId}/suspend" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/system/billing/organizations/:organizationId/reactivate

### Reactivate Organization

- SDK Method: `sdk.systemBilling.reactivateOrganization`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `durationDays` | `number` | no | - |
| `planId` | `string` | no | - |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `subscriptionId` | `string` | yes | - |
| `status` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `persistedStatus` | `"ACTIVE" \| "CANCELED" \| "EXPIRED" \| "GRACE_PERIOD" \| "PAST_DUE" \| "SUSPENDED" \| "TRIALING"` | yes | enum: ACTIVE, CANCELED, EXPIRED, GRACE_PERIOD, PAST_DUE, SUSPENDED, TRIALING |
| `isLockedOut` | `boolean` | yes | - |
| `inGracePeriod` | `boolean` | yes | - |
| `isExempt` | `boolean` | yes | - |
| `exemptUntil` | `string` | yes | nullable |
| `hasActiveOverride` | `boolean` | yes | - |
| `overrideReason` | `string` | yes | nullable |
| `planId` | `string` | yes | - |
| `planCode` | `string` | yes | - |
| `planName` | `string` | yes | - |
| `billingCycle` | `string` | yes | - |
| `trialStartsAt` | `string` | yes | nullable |
| `trialEndsAt` | `string` | yes | nullable |
| `currentPeriodStart` | `string` | yes | nullable |
| `currentPeriodEnd` | `string` | yes | nullable |
| `gracePeriodEndsAt` | `string` | yes | nullable |
| `daysRemainingInTrial` | `number` | yes | nullable |
| `daysRemainingInGrace` | `number` | yes | nullable |
| `limits` | `{ maxMembers: null \| number; maxLocations: null \| number; maxItems: null \| number; maxMonthlyOrders: null \| number; maxStorageBytes: null...` | yes | - |
| `limits.maxMembers` | `number` | yes | nullable |
| `limits.maxLocations` | `number` | yes | nullable |
| `limits.maxItems` | `number` | yes | nullable |
| `limits.maxMonthlyOrders` | `number` | yes | nullable |
| `limits.maxStorageBytes` | `number` | yes | nullable |
| `features` | `Record<string, boolean>` | yes | - |
| `discountPercent` | `number` | yes | - |
| `mpesaPaymentAvailable` | `boolean` | yes | - |
| `mpesaEnvironment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `enforceQuotas` | `boolean` | yes | - |
| `enforceFeatureFlags` | `boolean` | yes | - |
| `lockoutReason` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.reactivateOrganization("organizationId", {
  "durationDays": 7,
  "planId": "plan_01J9XYZ",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/organizations/{organizationId}/reactivate" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "durationDays": 7,
  "planId": "plan_01J9XYZ",
  "reason": "string"
}'
```

## POST /api/v1/system/billing/organizations/:organizationId/invoices

### Create Admin Invoice

- SDK Method: `sdk.systemBilling.createAdminInvoice`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `organizationId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `planId` | `string` | no | - |
| `billingCycle` | `"ANNUAL" \| "MONTHLY"` | no | enum: ANNUAL, MONTHLY |
| `dueInDays` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `markPaidImmediately` | `boolean` | no | - |
| `externalReference` | `string` | no | nullable |

#### Response Type

```ts
({ plan: { id: string; code: string; name: string; description: null | string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sortOrder: number; currency: string; monthlyPriceCents: number; annualPriceCents: number; trialDays: number; gracePeriodDays: number; maxMembers: null | number; maxLocations: null | number; maxItems: null | number; maxMonthlyOrders: null | number; maxStorageBytes: null | number; features: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; createdAt: string; updatedAt: string; }; }) & ({ id: string; invoiceNumber: string; organi...
```

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.createAdminInvoice("organizationId", {
  "planId": "plan_01J9XYZ",
  "billingCycle": "ANNUAL",
  "dueInDays": 7,
  "notes": "string",
  "markPaidImmediately": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/organizations/{organizationId}/invoices" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "planId": "plan_01J9XYZ",
  "billingCycle": "ANNUAL",
  "dueInDays": 7,
  "notes": "string",
  "markPaidImmediately": true
}'
```

## POST /api/v1/system/billing/invoices/:invoiceId/mark-paid

### Mark Invoice Paid

- SDK Method: `sdk.systemBilling.markInvoicePaid`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `externalReference` | `string` | no | - |
| `notes` | `string` | no | - |

#### Response Type

```ts
({ plan: { id: string; code: string; name: string; description: null | string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sortOrder: number; currency: string; monthlyPriceCents: number; annualPriceCents: number; trialDays: number; gracePeriodDays: number; maxMembers: null | number; maxLocations: null | number; maxItems: null | number; maxMonthlyOrders: null | number; maxStorageBytes: null | number; features: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; createdAt: string; updatedAt: string; }; }) & ({ id: string; invoiceNumber: string; organi...
```

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.markInvoicePaid("invoiceId", {
  "externalReference": "string",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/invoices/{invoiceId}/mark-paid" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "externalReference": "string",
  "notes": "string"
}'
```

## POST /api/v1/system/billing/invoices/:invoiceId/waive

### Waive Invoice

- SDK Method: `sdk.systemBilling.waiveInvoice`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | yes | - |

#### Response Type

```ts
({ plan: { id: string; code: string; name: string; description: null | string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sortOrder: number; currency: string; monthlyPriceCents: number; annualPriceCents: number; trialDays: number; gracePeriodDays: number; maxMembers: null | number; maxLocations: null | number; maxItems: null | number; maxMonthlyOrders: null | number; maxStorageBytes: null | number; features: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; createdAt: string; updatedAt: string; }; }) & ({ id: string; invoiceNumber: string; organi...
```

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.waiveInvoice("invoiceId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/invoices/{invoiceId}/waive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/system/billing/invoices/:invoiceId/void

### Void Invoice

- SDK Method: `sdk.systemBilling.voidInvoice`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invoiceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `invoiceNumber` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `planId` | `string` | yes | - |
| `billingCycle` | `"ANNUAL" \| "MONTHLY"` | yes | enum: ANNUAL, MONTHLY |
| `currency` | `string` | yes | - |
| `subtotalCents` | `number` | yes | - |
| `discountCents` | `number` | yes | - |
| `taxCents` | `number` | yes | - |
| `totalCents` | `number` | yes | - |
| `amountPaidCents` | `number` | yes | - |
| `status` | `"DRAFT" \| "FAILED" \| "OPEN" \| "PAID" \| "VOID" \| "WAIVED"` | yes | enum: DRAFT, FAILED, OPEN, PAID, VOID, WAIVED |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `dueAt` | `string` | yes | - |
| `paidAt` | `string` | yes | nullable |
| `waivedAt` | `string` | yes | nullable |
| `waivedByUserId` | `string` | yes | nullable |
| `waivedReason` | `string` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.voidInvoice("invoiceId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/invoices/{invoiceId}/void" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/system/billing/audit-logs

### List Audit Logs

- SDK Method: `sdk.systemBilling.listAuditLogs`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | no | - |
| `action` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ actorUser: null \| { email: string; id: string; name: string; }; organization: null \| { id: string; name: string; slug: string; }; }) ...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.listAuditLogs({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/billing/audit-logs" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/system/billing/admins

### List System Admins

- SDK Method: `sdk.systemBilling.listSystemAdmins`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `allowlistedEmails` | `string[]` | yes | - |
| `items` | `({ inEnvAllowlist: boolean; createdAt: string; email: string; emailVerified: boolean; id: string; name: string; platformRole: "SYSTEM_ADM...` | yes | - |
| `items.inEnvAllowlist` | `boolean` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.email` | `string` | yes | - |
| `items.emailVerified` | `boolean` | yes | - |
| `items.id` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.platformRole` | `"SYSTEM_ADMIN" \| "USER"` | yes | enum: SYSTEM_ADMIN, USER |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.listSystemAdmins();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/system/billing/admins" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/system/billing/admins/:userId/role

### Set User Platform Role

- SDK Method: `sdk.systemBilling.setUserPlatformRole`
- Auth Mode: `systemAdmin`
- Controller: `SystemBillingController` (`apps/api/src/billing/system-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `userId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `platformRole` | `"SYSTEM_ADMIN" \| "USER"` | yes | enum: SYSTEM_ADMIN, USER |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | `string` | yes | - |
| `emailVerified` | `boolean` | yes | - |
| `id` | `string` | yes | - |
| `name` | `string` | yes | - |
| `platformRole` | `"SYSTEM_ADMIN" \| "USER"` | yes | enum: SYSTEM_ADMIN, USER |

#### TypeScript SDK Example

```ts
const result = await sdk.systemBilling.setUserPlatformRole("userId", {
  "platformRole": "SYSTEM_ADMIN"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/system/billing/admins/{userId}/role" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
  "platformRole": "SYSTEM_ADMIN"
}'
```
