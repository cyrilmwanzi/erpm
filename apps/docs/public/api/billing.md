# Organization Billing API Reference

> Scace REST API namespace `sdk.billing` (Billing & Payments) — 8 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.billing`
- HTML URL: https://docs.scace.io/api/billing
- Markdown URL: https://docs.scace.io/api/billing.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/billing/subscription` | `sdk.billing.getSubscription` | organization |
| GET | `/api/v1/billing/options` | `sdk.billing.getBillingOptions` | organization |
| GET | `/api/v1/billing/invoices` | `sdk.billing.listInvoices` | organization |
| GET | `/api/v1/billing/payments` | `sdk.billing.listPayments` | organization |
| POST | `/api/v1/billing/checkout` | `sdk.billing.createCheckout` | organization |
| POST | `/api/v1/billing/payments/mpesa/stk-push` | `sdk.billing.initiateMpesaPayment` | organization |
| POST | `/api/v1/billing/payments/mpesa/:transactionId/query-status` | `sdk.billing.queryMpesaStatus` | organization |
| POST | `/api/v1/billing/payments/mpesa/simulator/callback` | `sdk.billing.simulateMpesaCallback` | organization |

## GET /api/v1/billing/subscription

### Get Subscription

- SDK Method: `sdk.billing.getSubscription`
- Auth Mode: `organization`
- Required Permissions: `billing:[read]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrgBillingController` (`apps/api/src/billing/org-billing.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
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
| `billingSupportEmail` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.billing.getSubscription();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/billing/subscription" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/billing/options

### Get Billing Options

- SDK Method: `sdk.billing.getBillingOptions`
- Auth Mode: `organization`
- Required Permissions: `billing:[read]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrgBillingController` (`apps/api/src/billing/org-billing.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `currency` | `string` | yes | - |
| `taxRateBps` | `number` | yes | - |
| `discountPercent` | `number` | yes | - |
| `availableBillingCycles` | `("ANNUAL" \| "MONTHLY")[]` | yes | - |
| `paymentMethods` | `{ mpesa: { available: boolean; environment: null \| "LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"; shortcodeType: null \| "PAYBILL" \| "TILL"...` | yes | - |
| `paymentMethods.mpesa` | `{ available: boolean; environment: null \| "LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"; shortcodeType: null \| "PAYBILL" \| "TILL"; busines...` | yes | - |
| `paymentMethods.mpesa.available` | `boolean` | yes | - |
| `paymentMethods.mpesa.environment` | `"LOCAL_SIMULATOR" \| "PRODUCTION" \| "SANDBOX"` | yes | nullable; enum: LOCAL_SIMULATOR, PRODUCTION, SANDBOX |
| `paymentMethods.mpesa.shortcodeType` | `"PAYBILL" \| "TILL"` | yes | nullable; enum: PAYBILL, TILL |
| `paymentMethods.mpesa.businessShortCode` | `string` | yes | nullable |
| `paymentMethods.mpesa.accountReferencePrefix` | `string` | yes | nullable |
| `plans` | `({ id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sor...` | yes | - |
| `plans.id` | `string` | yes | - |
| `plans.code` | `string` | yes | - |
| `plans.name` | `string` | yes | - |
| `plans.description` | `string` | yes | nullable |
| `plans.isActive` | `boolean` | yes | - |
| `plans.isPublic` | `boolean` | yes | - |
| `plans.isDefaultTrial` | `boolean` | yes | - |
| `plans.sortOrder` | `number` | yes | - |
| `plans.currency` | `string` | yes | - |
| `plans.monthlyPriceCents` | `number` | yes | - |
| `plans.annualPriceCents` | `number` | yes | - |
| `plans.trialDays` | `number` | yes | - |
| `plans.gracePeriodDays` | `number` | yes | - |
| `plans.maxMembers` | `number` | yes | nullable |
| `plans.maxLocations` | `number` | yes | nullable |
| `plans.maxItems` | `number` | yes | nullable |
| `plans.maxMonthlyOrders` | `number` | yes | nullable |
| `plans.features` | `JsonValue` | yes | - |
| `plans.createdByUserId` | `string` | yes | nullable |
| `plans.updatedByUserId` | `string` | yes | nullable |
| `plans.createdAt` | `string` | yes | - |
| `plans.updatedAt` | `string` | yes | - |
| `plans.maxStorageBytes` | `number` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.billing.getBillingOptions();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/billing/options" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/billing/invoices

### List Invoices

- SDK Method: `sdk.billing.listInvoices`
- Auth Mode: `organization`
- Required Permissions: `billing:[read]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrgBillingController` (`apps/api/src/billing/org-billing.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ plan: { code: string; id: string; name: string; }; } & ({ id: string; invoiceNumber: string; organizationId: string; planId: string; b...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.billing.listInvoices({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/billing/invoices" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/billing/payments

### List Payments

- SDK Method: `sdk.billing.listPayments`
- Auth Mode: `organization`
- Required Permissions: `billing:[read]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrgBillingController` (`apps/api/src/billing/org-billing.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; sta...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.referenceNumber` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.invoiceId` | `string` | yes | - |
| `items.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `items.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `items.currency` | `string` | yes | - |
| `items.amountCents` | `number` | yes | - |
| `items.phoneNumber` | `string` | yes | nullable |
| `items.accountReference` | `string` | yes | nullable |
| `items.merchantRequestId` | `string` | yes | nullable |
| `items.checkoutRequestId` | `string` | yes | nullable |
| `items.mpesaReceiptNumber` | `string` | yes | nullable |
| `items.resultCode` | `string` | yes | nullable |
| `items.resultDesc` | `string` | yes | nullable |
| `items.initiatedByUserId` | `string` | yes | nullable |
| `items.processedAt` | `string` | yes | nullable |
| `items.rawCallbackPayload` | `JsonValue` | yes | - |
| `items.notes` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.invoice` | `{ id: string; invoiceNumber: string; status: "DRAFT" \| "FAILED" \| "OPEN" \| "PAID" \| "VOID" \| "WAIVED"; totalCents: number; }` | yes | - |
| `items.invoice.id` | `string` | yes | - |
| `items.invoice.invoiceNumber` | `string` | yes | - |
| `items.invoice.status` | `"DRAFT" \| "FAILED" \| "OPEN" \| "PAID" \| "VOID" \| "WAIVED"` | yes | enum: DRAFT, FAILED, OPEN, PAID, VOID, WAIVED |
| `items.invoice.totalCents` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.billing.listPayments({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/billing/payments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/billing/checkout

### Create Checkout

- SDK Method: `sdk.billing.createCheckout`
- Auth Mode: `organization`
- Required Permissions: `billing:[manage]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrgBillingController` (`apps/api/src/billing/org-billing.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `planId` | `string` | yes | - |
| `billingCycle` | `"ANNUAL" \| "MONTHLY"` | yes | enum: ANNUAL, MONTHLY |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `invoice` | `{ id: string; invoiceNumber: string; organizationId: string; planId: string; billingCycle: "ANNUAL" \| "MONTHLY"; currency: string; subtot...` | yes | - |
| `invoice.id` | `string` | yes | - |
| `invoice.invoiceNumber` | `string` | yes | - |
| `invoice.organizationId` | `string` | yes | - |
| `invoice.planId` | `string` | yes | - |
| `invoice.billingCycle` | `"ANNUAL" \| "MONTHLY"` | yes | enum: ANNUAL, MONTHLY |
| `invoice.currency` | `string` | yes | - |
| `invoice.subtotalCents` | `number` | yes | - |
| `invoice.discountCents` | `number` | yes | - |
| `invoice.taxCents` | `number` | yes | - |
| `invoice.totalCents` | `number` | yes | - |
| `invoice.amountPaidCents` | `number` | yes | - |
| `invoice.status` | `"DRAFT" \| "FAILED" \| "OPEN" \| "PAID" \| "VOID" \| "WAIVED"` | yes | enum: DRAFT, FAILED, OPEN, PAID, VOID, WAIVED |
| `invoice.periodStart` | `string` | yes | - |
| `invoice.periodEnd` | `string` | yes | - |
| `invoice.dueAt` | `string` | yes | - |
| `invoice.paidAt` | `string` | yes | nullable |
| `invoice.waivedAt` | `string` | yes | nullable |
| `invoice.waivedByUserId` | `string` | yes | nullable |
| `invoice.waivedReason` | `string` | yes | nullable |
| `invoice.notes` | `string` | yes | nullable |
| `invoice.createdByUserId` | `string` | yes | nullable |
| `invoice.createdAt` | `string` | yes | - |
| `invoice.updatedAt` | `string` | yes | - |
| `invoice.plan` | `{ id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sort...` | yes | - |
| `invoice.plan.id` | `string` | yes | - |
| `invoice.plan.code` | `string` | yes | - |
| `invoice.plan.name` | `string` | yes | - |
| `invoice.plan.description` | `string` | yes | nullable |
| `invoice.plan.isActive` | `boolean` | yes | - |
| `invoice.plan.isPublic` | `boolean` | yes | - |
| `invoice.plan.isDefaultTrial` | `boolean` | yes | - |
| `invoice.plan.sortOrder` | `number` | yes | - |
| `invoice.plan.currency` | `string` | yes | - |
| `invoice.plan.monthlyPriceCents` | `number` | yes | - |
| `invoice.plan.annualPriceCents` | `number` | yes | - |
| `invoice.plan.trialDays` | `number` | yes | - |
| `invoice.plan.gracePeriodDays` | `number` | yes | - |
| `invoice.plan.maxMembers` | `number` | yes | nullable |
| `invoice.plan.maxLocations` | `number` | yes | nullable |
| `invoice.plan.maxItems` | `number` | yes | nullable |
| `invoice.plan.maxMonthlyOrders` | `number` | yes | nullable |
| `invoice.plan.features` | `JsonValue` | yes | - |
| `invoice.plan.createdByUserId` | `string` | yes | nullable |
| `invoice.plan.updatedByUserId` | `string` | yes | nullable |
| `invoice.plan.createdAt` | `string` | yes | - |
| `invoice.plan.updatedAt` | `string` | yes | - |
| `invoice.plan.maxStorageBytes` | `number` | yes | nullable |
| `requiresPayment` | `boolean` | yes | - |
| `mpesaAvailable` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.billing.createCheckout({
  "planId": "plan_01J9XYZ",
  "billingCycle": "ANNUAL"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/billing/checkout" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "planId": "plan_01J9XYZ",
  "billingCycle": "ANNUAL"
}'
```

## POST /api/v1/billing/payments/mpesa/stk-push

### Initiate Mpesa Payment

- SDK Method: `sdk.billing.initiateMpesaPayment`
- Auth Mode: `organization`
- Required Permissions: `billing:[manage]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrgBillingController` (`apps/api/src/billing/org-billing.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `invoiceId` | `string` | no | - |
| `planId` | `string` | no | - |
| `billingCycle` | `"ANNUAL" \| "MONTHLY"` | no | enum: ANNUAL, MONTHLY |
| `phoneNumber` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `settledWithoutPayment` | `boolean` | yes | - |
| `invoice` | `{ id: string; invoiceNumber: string; organizationId: string; planId: string; billingCycle: "ANNUAL" \| "MONTHLY"; currency: string; subtot...` | yes | - |
| `invoice.id` | `string` | yes | - |
| `invoice.invoiceNumber` | `string` | yes | - |
| `invoice.organizationId` | `string` | yes | - |
| `invoice.planId` | `string` | yes | - |
| `invoice.billingCycle` | `"ANNUAL" \| "MONTHLY"` | yes | enum: ANNUAL, MONTHLY |
| `invoice.currency` | `string` | yes | - |
| `invoice.subtotalCents` | `number` | yes | - |
| `invoice.discountCents` | `number` | yes | - |
| `invoice.taxCents` | `number` | yes | - |
| `invoice.totalCents` | `number` | yes | - |
| `invoice.amountPaidCents` | `number` | yes | - |
| `invoice.status` | `"DRAFT" \| "FAILED" \| "OPEN" \| "PAID" \| "VOID" \| "WAIVED"` | yes | enum: DRAFT, FAILED, OPEN, PAID, VOID, WAIVED |
| `invoice.periodStart` | `string` | yes | - |
| `invoice.periodEnd` | `string` | yes | - |
| `invoice.dueAt` | `string` | yes | - |
| `invoice.paidAt` | `string` | yes | nullable |
| `invoice.waivedAt` | `string` | yes | nullable |
| `invoice.waivedByUserId` | `string` | yes | nullable |
| `invoice.waivedReason` | `string` | yes | nullable |
| `invoice.notes` | `string` | yes | nullable |
| `invoice.createdByUserId` | `string` | yes | nullable |
| `invoice.createdAt` | `string` | yes | - |
| `invoice.updatedAt` | `string` | yes | - |
| `invoice.plan` | `{ id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean; sort...` | yes | - |
| `invoice.plan.id` | `string` | yes | - |
| `invoice.plan.code` | `string` | yes | - |
| `invoice.plan.name` | `string` | yes | - |
| `invoice.plan.description` | `string` | yes | nullable |
| `invoice.plan.isActive` | `boolean` | yes | - |
| `invoice.plan.isPublic` | `boolean` | yes | - |
| `invoice.plan.isDefaultTrial` | `boolean` | yes | - |
| `invoice.plan.sortOrder` | `number` | yes | - |
| `invoice.plan.currency` | `string` | yes | - |
| `invoice.plan.monthlyPriceCents` | `number` | yes | - |
| `invoice.plan.annualPriceCents` | `number` | yes | - |
| `invoice.plan.trialDays` | `number` | yes | - |
| `invoice.plan.gracePeriodDays` | `number` | yes | - |
| `invoice.plan.maxMembers` | `number` | yes | nullable |
| `invoice.plan.maxLocations` | `number` | yes | nullable |
| `invoice.plan.maxItems` | `number` | yes | nullable |
| `invoice.plan.maxMonthlyOrders` | `number` | yes | nullable |
| `invoice.plan.features` | `JsonValue` | yes | - |
| `invoice.plan.createdByUserId` | `string` | yes | nullable |
| `invoice.plan.updatedByUserId` | `string` | yes | nullable |
| `invoice.plan.createdAt` | `string` | yes | - |
| `invoice.plan.updatedAt` | `string` | yes | - |
| `invoice.plan.maxStorageBytes` | `number` | yes | nullable |
| `transaction` | `null` | yes | nullable |
| `daraja` | `null` | yes | nullable |
| `} \| { transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `} \| { transaction.id` | `string` | yes | - |
| `} \| { transaction.referenceNumber` | `string` | yes | - |
| `} \| { transaction.organizationId` | `string` | yes | - |
| `} \| { transaction.invoiceId` | `string` | yes | - |
| `} \| { transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `} \| { transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `} \| { transaction.currency` | `string` | yes | - |
| `} \| { transaction.amountCents` | `number` | yes | - |
| `} \| { transaction.phoneNumber` | `string` | yes | nullable |
| `} \| { transaction.accountReference` | `string` | yes | nullable |
| `} \| { transaction.merchantRequestId` | `string` | yes | nullable |
| `} \| { transaction.checkoutRequestId` | `string` | yes | nullable |
| `} \| { transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `} \| { transaction.resultCode` | `string` | yes | nullable |
| `} \| { transaction.resultDesc` | `string` | yes | nullable |
| `} \| { transaction.initiatedByUserId` | `string` | yes | nullable |
| `} \| { transaction.processedAt` | `string` | yes | nullable |
| `} \| { transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `} \| { transaction.notes` | `string` | yes | nullable |
| `} \| { transaction.createdAt` | `string` | yes | - |
| `} \| { transaction.updatedAt` | `string` | yes | - |
| `invoice` | `({ plan: { id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: bool...` | yes | - |
| `daraja` | `{ merchantRequestId: string; checkoutRequestId: string; customerMessage: string; simulated: boolean; }` | yes | - |
| `daraja.merchantRequestId` | `string` | yes | - |
| `daraja.checkoutRequestId` | `string` | yes | - |
| `daraja.customerMessage` | `string` | yes | - |
| `daraja.simulated` | `boolean` | yes | - |
| `settledWithoutPayment` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.billing.initiateMpesaPayment({
  "invoiceId": "invoice_01J9XYZ",
  "planId": "plan_01J9XYZ",
  "billingCycle": "ANNUAL",
  "phoneNumber": "254712345678"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/billing/payments/mpesa/stk-push" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "invoiceId": "invoice_01J9XYZ",
  "planId": "plan_01J9XYZ",
  "billingCycle": "ANNUAL",
  "phoneNumber": "254712345678"
}'
```

## POST /api/v1/billing/payments/mpesa/:transactionId/query-status

### Query Mpesa Status

- SDK Method: `sdk.billing.queryMpesaStatus`
- Auth Mode: `organization`
- Required Permissions: `billing:[manage]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrgBillingController` (`apps/api/src/billing/org-billing.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `transactionId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reconciled` | `boolean` | yes | - |
| `transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.referenceNumber` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.invoiceId` | `string` | yes | - |
| `transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.processedAt` | `string` | yes | nullable |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.notes` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `darajaStatus` | `undefined` | no | - |
| `} \| { reconciled` | `boolean` | yes | - |
| `darajaStatus` | `{ responseCode: string; responseDescription: string; merchantRequestId: string; checkoutRequestId: string; resultCode: string; resultDesc...` | yes | - |
| `darajaStatus.responseCode` | `string` | yes | - |
| `darajaStatus.responseDescription` | `string` | yes | - |
| `darajaStatus.merchantRequestId` | `string` | yes | - |
| `darajaStatus.checkoutRequestId` | `string` | yes | - |
| `darajaStatus.resultCode` | `string` | yes | - |
| `darajaStatus.resultDesc` | `string` | yes | - |
| `darajaStatus.simulated` | `boolean` | yes | - |
| `transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.referenceNumber` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.invoiceId` | `string` | yes | - |
| `transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.processedAt` | `string` | yes | nullable |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.notes` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `} \| { reconciled` | `boolean` | yes | - |
| `darajaStatus` | `{ responseCode: string; responseDescription: string; merchantRequestId: string; checkoutRequestId: string; resultCode: string; resultDesc...` | yes | - |
| `darajaStatus.responseCode` | `string` | yes | - |
| `darajaStatus.responseDescription` | `string` | yes | - |
| `darajaStatus.merchantRequestId` | `string` | yes | - |
| `darajaStatus.checkoutRequestId` | `string` | yes | - |
| `darajaStatus.resultCode` | `string` | yes | - |
| `darajaStatus.resultDesc` | `string` | yes | - |
| `darajaStatus.simulated` | `boolean` | yes | - |
| `idempotentReplay` | `boolean` | yes | - |
| `transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.referenceNumber` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.invoiceId` | `string` | yes | - |
| `transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.processedAt` | `string` | yes | nullable |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.notes` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `} \| { reconciled` | `boolean` | yes | - |
| `darajaStatus` | `{ responseCode: string; responseDescription: string; merchantRequestId: string; checkoutRequestId: string; resultCode: string; resultDesc...` | yes | - |
| `darajaStatus.responseCode` | `string` | yes | - |
| `darajaStatus.responseDescription` | `string` | yes | - |
| `darajaStatus.merchantRequestId` | `string` | yes | - |
| `darajaStatus.checkoutRequestId` | `string` | yes | - |
| `darajaStatus.resultCode` | `string` | yes | - |
| `darajaStatus.resultDesc` | `string` | yes | - |
| `darajaStatus.simulated` | `boolean` | yes | - |
| `idempotentReplay` | `boolean` | yes | - |
| `transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.referenceNumber` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.invoiceId` | `string` | yes | - |
| `transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.processedAt` | `string` | yes | nullable |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.notes` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `invoice` | `({ plan: { id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: bool...` | yes | - |
| `subscription` | `({ plan: { id: string; code: string; name: string; description: JsonValue; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean;...` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.billing.queryMpesaStatus("transactionId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/billing/payments/mpesa/{transactionId}/query-status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/billing/payments/mpesa/simulator/callback

### Simulate Mpesa Callback

- SDK Method: `sdk.billing.simulateMpesaCallback`
- Auth Mode: `organization`
- Required Permissions: `billing:[manage]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrgBillingController` (`apps/api/src/billing/org-billing.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `transactionId` | `string` | yes | - |
| `outcome` | `"CANCELLED" \| "FAILED" \| "SUCCESS" \| "TIMEOUT"` | no | enum: CANCELLED, FAILED, SUCCESS, TIMEOUT |
| `mpesaReceiptNumber` | `string` | no | - |
| `resultDesc` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `idempotentReplay` | `boolean` | yes | - |
| `transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.referenceNumber` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.invoiceId` | `string` | yes | - |
| `transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.processedAt` | `string` | yes | nullable |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.notes` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `} \| { idempotentReplay` | `boolean` | yes | - |
| `transaction` | `{ id: string; referenceNumber: string; organizationId: string; invoiceId: string; method: "ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"; stat...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.referenceNumber` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.invoiceId` | `string` | yes | - |
| `transaction.method` | `"ADMIN_MANUAL" \| "ADMIN_WAIVER" \| "MPESA"` | yes | enum: ADMIN_MANUAL, ADMIN_WAIVER, MPESA |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.processedAt` | `string` | yes | nullable |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.notes` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `invoice` | `({ plan: { id: string; code: string; name: string; description: null \| string; isActive: boolean; isPublic: boolean; isDefaultTrial: bool...` | yes | - |
| `subscription` | `({ plan: { id: string; code: string; name: string; description: JsonValue; isActive: boolean; isPublic: boolean; isDefaultTrial: boolean;...` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.billing.simulateMpesaCallback({
  "transactionId": "transaction_01J9XYZ",
  "outcome": "CANCELLED",
  "mpesaReceiptNumber": "string",
  "resultDesc": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/billing/payments/mpesa/simulator/callback" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "transactionId": "transaction_01J9XYZ",
  "outcome": "CANCELLED",
  "mpesaReceiptNumber": "string",
  "resultDesc": "string"
}'
```
