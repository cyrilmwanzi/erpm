# Order Fulfillment API Reference

> Scace REST API namespace `sdk.fulfillments` (Sales & Commerce) — 27 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.fulfillments`
- HTML URL: https://docs.scace.io/api/fulfillments
- Markdown URL: https://docs.scace.io/api/fulfillments.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/fulfillments/settings` | `sdk.fulfillments.getSettings` | organization |
| PUT | `/api/v1/fulfillments/settings` | `sdk.fulfillments.updateSettings` | organization |
| GET | `/api/v1/fulfillments/templates` | `sdk.fulfillments.listTemplates` | organization |
| PUT | `/api/v1/fulfillments/templates` | `sdk.fulfillments.upsertTemplate` | organization |
| DELETE | `/api/v1/fulfillments/templates/:eventType/:channel` | `sdk.fulfillments.resetTemplate` | organization |
| GET | `/api/v1/fulfillments/notifications` | `sdk.fulfillments.listNotifications` | organization |
| POST | `/api/v1/fulfillments` | `sdk.fulfillments.createFulfillment` | organization |
| GET | `/api/v1/fulfillments` | `sdk.fulfillments.listFulfillments` | organization |
| GET | `/api/v1/fulfillments/:fulfillmentId` | `sdk.fulfillments.getFulfillment` | organization |
| PATCH | `/api/v1/fulfillments/:fulfillmentId` | `sdk.fulfillments.updateFulfillment` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/confirm` | `sdk.fulfillments.confirmFulfillment` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/status` | `sdk.fulfillments.transitionStatus` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/payments` | `sdk.fulfillments.recordCashPayment` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/payments/mpesa/stk-push` | `sdk.fulfillments.initiateFulfillmentMpesaStkPush` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/pickup/handoff` | `sdk.fulfillments.confirmPickupHandoff` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/delivery/out-for-delivery` | `sdk.fulfillments.markOutForDelivery` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/delivery/delivered` | `sdk.fulfillments.markDelivered` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/delivery/issue-otp` | `sdk.fulfillments.issueDeliveryOtp` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/delivery/pod` | `sdk.fulfillments.recordProofOfDelivery` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/delivery/attempt-failed` | `sdk.fulfillments.recordFailedAttempt` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/delivery/reschedule` | `sdk.fulfillments.rescheduleDelivery` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/delivery/return` | `sdk.fulfillments.markReturned` | organization |
| GET | `/api/v1/fulfillments/:fulfillmentId/delivery/timeline` | `sdk.fulfillments.getDeliveryTimeline` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/cancel` | `sdk.fulfillments.cancelFulfillment` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/convert-to-job` | `sdk.fulfillments.convertToJob` | organization |
| PATCH | `/api/v1/fulfillments/:fulfillmentId/notifications` | `sdk.fulfillments.updateNotificationPreferences` | organization |
| POST | `/api/v1/fulfillments/:fulfillmentId/notify` | `sdk.fulfillments.notifyCustomer` | organization |

## GET /api/v1/fulfillments/settings

### Get Settings

- SDK Method: `sdk.fulfillments.getSettings`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[read]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `autoConvertPreordersToJobs` | `boolean` | yes | - |
| `preorderProductionRouting` | `"AUTO_AFTER_DEPOSIT" \| "AUTO_ON_SUBMIT" \| "MANUAL_PUSH"` | yes | enum: AUTO_AFTER_DEPOSIT, AUTO_ON_SUBMIT, MANUAL_PUSH |
| `requireFullPaymentForPickup` | `boolean` | yes | - |
| `defaultJobLeadMinutes` | `number` | yes | - |
| `defaultJobAssigneeStaffId` | `string` | yes | nullable |
| `defaultJobAssigneeRole` | `string` | yes | nullable |
| `syncJobsToCrm` | `boolean` | yes | - |
| `defaultChannel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `autoNotifyOnPreorderReady` | `boolean` | yes | - |
| `autoNotifyOnJobCompleted` | `boolean` | yes | - |
| `autoNotifyOnDeliveryUpdates` | `boolean` | yes | - |
| `defaultDeliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | enum: IN_HOUSE, THIRD_PARTY |
| `requirePodForInHouse` | `boolean` | yes | - |
| `requirePodForThirdParty` | `boolean` | yes | - |
| `defaultPodMethod` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | yes | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `otpExpiryMinutes` | `number` | yes | - |
| `maxDeliveryAttempts` | `number` | yes | - |
| `autoRescheduleFailedDeliveries` | `boolean` | yes | - |
| `defaultRetryDelayMinutes` | `number` | yes | - |
| `publicTrackingRequirePhoneLast4` | `boolean` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.getSettings();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/fulfillments/settings" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/fulfillments/settings

### Update Settings

- SDK Method: `sdk.fulfillments.updateSettings`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[configure]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `autoConvertPreordersToJobs` | `boolean` | no | - |
| `preorderProductionRouting` | `"AUTO_AFTER_DEPOSIT" \| "AUTO_ON_SUBMIT" \| "MANUAL_PUSH"` | no | enum: AUTO_AFTER_DEPOSIT, AUTO_ON_SUBMIT, MANUAL_PUSH |
| `requireFullPaymentForPickup` | `boolean` | no | - |
| `defaultJobLeadMinutes` | `number` | no | - |
| `defaultJobAssigneeStaffId` | `string` | no | nullable |
| `defaultJobAssigneeRole` | `string` | no | nullable |
| `syncJobsToCrm` | `boolean` | no | - |
| `defaultChannel` | `"EMAIL" \| "SMS" \| "WHATSAPP"` | no | enum: EMAIL, SMS, WHATSAPP |
| `autoNotifyOnPreorderReady` | `boolean` | no | - |
| `autoNotifyOnJobCompleted` | `boolean` | no | - |
| `autoNotifyOnDeliveryUpdates` | `boolean` | no | - |
| `defaultDeliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | no | enum: IN_HOUSE, THIRD_PARTY |
| `requirePodForInHouse` | `boolean` | no | - |
| `requirePodForThirdParty` | `boolean` | no | - |
| `defaultPodMethod` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | no | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `otpExpiryMinutes` | `number` | no | - |
| `maxDeliveryAttempts` | `number` | no | - |
| `autoRescheduleFailedDeliveries` | `boolean` | no | - |
| `defaultRetryDelayMinutes` | `number` | no | - |
| `publicTrackingRequirePhoneLast4` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `autoConvertPreordersToJobs` | `boolean` | yes | - |
| `preorderProductionRouting` | `"AUTO_AFTER_DEPOSIT" \| "AUTO_ON_SUBMIT" \| "MANUAL_PUSH"` | yes | enum: AUTO_AFTER_DEPOSIT, AUTO_ON_SUBMIT, MANUAL_PUSH |
| `requireFullPaymentForPickup` | `boolean` | yes | - |
| `defaultJobLeadMinutes` | `number` | yes | - |
| `defaultJobAssigneeStaffId` | `string` | yes | nullable |
| `defaultJobAssigneeRole` | `string` | yes | nullable |
| `syncJobsToCrm` | `boolean` | yes | - |
| `defaultChannel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `autoNotifyOnPreorderReady` | `boolean` | yes | - |
| `autoNotifyOnJobCompleted` | `boolean` | yes | - |
| `autoNotifyOnDeliveryUpdates` | `boolean` | yes | - |
| `defaultDeliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | enum: IN_HOUSE, THIRD_PARTY |
| `requirePodForInHouse` | `boolean` | yes | - |
| `requirePodForThirdParty` | `boolean` | yes | - |
| `defaultPodMethod` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | yes | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `otpExpiryMinutes` | `number` | yes | - |
| `maxDeliveryAttempts` | `number` | yes | - |
| `autoRescheduleFailedDeliveries` | `boolean` | yes | - |
| `defaultRetryDelayMinutes` | `number` | yes | - |
| `publicTrackingRequirePhoneLast4` | `boolean` | yes | - |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.updateSettings({
  "autoConvertPreordersToJobs": true,
  "preorderProductionRouting": "AUTO_AFTER_DEPOSIT",
  "requireFullPaymentForPickup": true,
  "defaultJobLeadMinutes": 1,
  "defaultJobAssigneeStaffId": "defaultjobassigneestaff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/fulfillments/settings" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "autoConvertPreordersToJobs": true,
  "preorderProductionRouting": "AUTO_AFTER_DEPOSIT",
  "requireFullPaymentForPickup": true,
  "defaultJobLeadMinutes": 1,
  "defaultJobAssigneeStaffId": "defaultjobassigneestaff_01J9XYZ"
}'
```

## GET /api/v1/fulfillments/templates

### List Templates

- SDK Method: `sdk.fulfillments.listTemplates`
- Auth Mode: `organization`
- Required Permissions: `notification:[read]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `supportedPlaceholders` | `("{attempt_number}" \| "{carrier_name}" \| "{courier_name}" \| "{courier_phone}" \| "{customer_name}" \| "{delivery_window}" \| "{failure_reaso...` | yes | - |
| `items` | `({ id: string; organizationId: string; eventType: "CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `items.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `items.name` | `string` | yes | - |
| `items.subject` | `string` | yes | nullable |
| `items.body` | `string` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.updatedByUserId` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `items.isDefault` | `boolean` | yes | - |
| `items.} \| { id` | `null` | yes | nullable |
| `items.organizationId` | `string` | yes | - |
| `items.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `items.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `items.name` | `string` | yes | - |
| `items.subject` | `string` | yes | nullable |
| `items.body` | `string` | yes | - |
| `items.isActive` | `boolean` | yes | - |
| `items.isDefault` | `boolean` | yes | - |
| `items.updatedAt` | `null` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.listTemplates();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/fulfillments/templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/fulfillments/templates

### Upsert Template

- SDK Method: `sdk.fulfillments.upsertTemplate`
- Auth Mode: `organization`
- Required Permissions: `notification:[configureTemplates]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `channel` | `"EMAIL" \| "SMS" \| "WHATSAPP"` | yes | enum: EMAIL, SMS, WHATSAPP |
| `name` | `string` | no | - |
| `subject` | `string` | no | nullable |
| `body` | `string` | yes | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `name` | `string` | yes | - |
| `subject` | `string` | yes | nullable |
| `body` | `string` | yes | - |
| `isActive` | `boolean` | yes | - |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `isDefault` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.upsertTemplate({
  "eventType": "CUSTOM",
  "channel": "EMAIL",
  "name": "Acme Operations",
  "subject": "string",
  "body": "string"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/fulfillments/templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "eventType": "CUSTOM",
  "channel": "EMAIL",
  "name": "Acme Operations",
  "subject": "string",
  "body": "string"
}'
```

## DELETE /api/v1/fulfillments/templates/:eventType/:channel

### Reset Template

- SDK Method: `sdk.fulfillments.resetTemplate`
- Auth Mode: `organization`
- Required Permissions: `notification:[configureTemplates]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `eventType` | `string` |
| `channel` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `null` | yes | nullable |
| `organizationId` | `string` | yes | - |
| `eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `name` | `string` | yes | - |
| `subject` | `string` | yes | nullable |
| `body` | `string` | yes | - |
| `isActive` | `boolean` | yes | - |
| `isDefault` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.resetTemplate("eventType", "channel");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/fulfillments/templates/{eventType}/{channel}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/fulfillments/notifications

### List Notifications

- SDK Method: `sdk.fulfillments.listNotifications`
- Auth Mode: `organization`
- Required Permissions: `notification:[read]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillmentId` | `string` | no | - |
| `orderId` | `string` | no | - |
| `customerId` | `string` | no | - |
| `eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | no | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `channel` | `"EMAIL" \| "SMS" \| "WHATSAPP"` | no | enum: EMAIL, SMS, WHATSAPP |
| `status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | no | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ customer: null \| { code: string; email: JsonValue; id: string; name: string; phone: JsonValue; }; fulfillment: { fulfillmentNumber: s...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.listNotifications({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/fulfillments/notifications" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/fulfillments

### Create Fulfillment

- SDK Method: `sdk.fulfillments.createFulfillment`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[create]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `orderId` | `string` | no | - |
| `orderNumber` | `string` | no | - |
| `orderChannel` | `"B2B" \| "POS"` | no | enum: B2B, POS |
| `locationId` | `string` | no | - |
| `customerId` | `string` | no | nullable |
| `priceBookId` | `string` | no | nullable |
| `promoCodes` | `string[]` | no | - |
| `currency` | `string` | no | - |
| `taxCents` | `number` | no | - |
| `notes` | `string` | no | nullable |
| `lines` | `({ itemId: string; quantity: number; packId?: null \| string; servicePlanId?: null \| string; overrideUnitPriceCents?: null \| number; descr...` | no | - |
| `lines.itemId` | `string` | yes | - |
| `lines.quantity` | `number` | yes | - |
| `lines.packId` | `string` | no | nullable |
| `lines.servicePlanId` | `string` | no | nullable |
| `lines.overrideUnitPriceCents` | `number` | no | nullable |
| `lines.description` | `string` | no | nullable |
| `confirmImmediately` | `boolean` | no | - |
| `scheduledFulfillmentAt` | `string` | no | nullable |
| `depositRequiredCents` | `number` | no | - |
| `cashPaymentCents` | `number` | no | - |
| `cashTenderedCents` | `number` | no | - |
| `paymentMethod` | `"CASH"` | no | - |
| `preparationNotes` | `string` | no | nullable |
| `autoConvertToJob` | `boolean` | no | nullable |
| `pickupWindowStart` | `string` | no | nullable |
| `pickupWindowEnd` | `string` | no | nullable |
| `pickupInstructions` | `string` | no | nullable |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | no | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `deliveryFeeCents` | `number` | no | - |
| `parcelCount` | `number` | no | - |
| `totalWeightGrams` | `number` | no | nullable |
| `codExpectedCents` | `number` | no | - |
| `requiredPodMethod` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | no | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `maxAttempts` | `number` | no | - |
| `deliveryAddressLine1` | `string` | no | nullable |
| `deliveryAddressLine2` | `string` | no | nullable |
| `deliveryCity` | `string` | no | nullable |
| `deliveryState` | `string` | no | nullable |
| `deliveryPostalCode` | `string` | no | nullable |
| `deliveryCountry` | `string` | no | nullable |
| `deliveryInstructions` | `string` | no | nullable |
| `deliveryWindowStart` | `string` | no | nullable |
| `deliveryWindowEnd` | `string` | no | nullable |
| `courierStaffId` | `string` | no | nullable |
| `courierName` | `string` | no | nullable |
| `courierPhone` | `string` | no | nullable |
| `notificationsEnabled` | `boolean` | no | - |
| `preferredChannel` | `"EMAIL" \| "SMS" \| "WHATSAPP"` | no | nullable; enum: EMAIL, SMS, WHATSAPP |
| `notifyOnPreorderReady` | `boolean` | no | - |
| `notifyOnJobCompleted` | `boolean` | no | - |
| `notifyOnDeliveryUpdates` | `boolean` | no | - |

#### Response Type

```ts
({ courierStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingSta...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.createFulfillment({
  "type": "DELIVERY",
  "orderId": "order_01J9XYZ",
  "orderNumber": "string",
  "orderChannel": "B2B",
  "locationId": "location_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "type": "DELIVERY",
  "orderId": "order_01J9XYZ",
  "orderNumber": "string",
  "orderChannel": "B2B",
  "locationId": "location_01J9XYZ"
}'
```

## GET /api/v1/fulfillments

### List Fulfillments

- SDK Method: `sdk.fulfillments.listFulfillments`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[read]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | no | enum: DELIVERY, PICKUP, PREORDER |
| `status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | no | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | no | enum: IN_HOUSE, THIRD_PARTY |
| `deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | no | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `codStatus` | `"COLLECTED" \| "NOT_APPLICABLE" \| "PARTIAL" \| "PENDING" \| "RECONCILED"` | no | enum: COLLECTED, NOT_APPLICABLE, PARTIAL, PENDING, RECONCILED |
| `depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | no | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `customerId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `courierStaffId` | `string` | no | - |
| `dateFrom` | `string` | no | - |
| `dateTo` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { deliveryAttempts: number; deliveryProofs: number; notifications: number; staffJobs: number; }; courierStaff: null \| { displ...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.listFulfillments({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/fulfillments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/fulfillments/:fulfillmentId

### Get Fulfillment

- SDK Method: `sdk.fulfillments.getFulfillment`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[read]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Response Type

```ts
({ courierStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingSta...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.getFulfillment("fulfillmentId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/fulfillments/:fulfillmentId

### Update Fulfillment

- SDK Method: `sdk.fulfillments.updateFulfillment`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[update]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `scheduledFulfillmentAt` | `string` | no | nullable |
| `depositRequiredCents` | `number` | no | - |
| `preparationNotes` | `string` | no | nullable |
| `autoConvertToJob` | `boolean` | no | nullable |
| `pickupWindowStart` | `string` | no | nullable |
| `pickupWindowEnd` | `string` | no | nullable |
| `pickupInstructions` | `string` | no | nullable |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | no | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `deliveryFeeCents` | `number` | no | - |
| `parcelCount` | `number` | no | - |
| `totalWeightGrams` | `number` | no | nullable |
| `codExpectedCents` | `number` | no | - |
| `requiredPodMethod` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | no | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `maxAttempts` | `number` | no | - |
| `deliveryAddressLine1` | `string` | no | nullable |
| `deliveryAddressLine2` | `string` | no | nullable |
| `deliveryCity` | `string` | no | nullable |
| `deliveryState` | `string` | no | nullable |
| `deliveryPostalCode` | `string` | no | nullable |
| `deliveryCountry` | `string` | no | nullable |
| `deliveryInstructions` | `string` | no | nullable |
| `deliveryWindowStart` | `string` | no | nullable |
| `deliveryWindowEnd` | `string` | no | nullable |
| `courierStaffId` | `string` | no | nullable |
| `courierName` | `string` | no | nullable |
| `courierPhone` | `string` | no | nullable |

#### Response Type

```ts
({ courierStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingSta...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.updateFulfillment("fulfillmentId", {
  "scheduledFulfillmentAt": "2026-12-31T00:00:00.000Z",
  "depositRequiredCents": 25000,
  "preparationNotes": "string",
  "autoConvertToJob": true,
  "pickupWindowStart": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "scheduledFulfillmentAt": "2026-12-31T00:00:00.000Z",
  "depositRequiredCents": 25000,
  "preparationNotes": "string",
  "autoConvertToJob": true,
  "pickupWindowStart": "string"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/confirm

### Confirm Fulfillment

- SDK Method: `sdk.fulfillments.confirmFulfillment`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[confirm]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Response Type

```ts
({ courierStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingSta...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.confirmFulfillment("fulfillmentId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/confirm" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/fulfillments/:fulfillmentId/status

### Transition Status

- SDK Method: `sdk.fulfillments.transitionStatus`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[update]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, READY |

#### Response Type

```ts
{ fulfillment: ({ courierStaff: null | { displayName: string; id: string; phone: JsonValue; workEmail: string; }; customer: null | { id: string; organizationId: string; code: string; type: JsonValue; status: JsonValue; name: string; companyName: JsonValue; email: JsonValue; phone: JsonValue; taxId: JsonValue; customerSegment: JsonValue; currency: string; paymentTermsDays: number; creditLimitCents: JsonValue; creditHold: boolean; billingAddressLine1: JsonValue; billingAddressLine2: JsonValue; billingCity: JsonValue; billingState: JsonValue; billingPostalCode: JsonValue; billingCountry: JsonV...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.transitionStatus("fulfillmentId", {
  "status": "CANCELLED"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "CANCELLED"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/payments

### Record Cash Payment

- SDK Method: `sdk.fulfillments.recordCashPayment`
- Auth Mode: `organization`
- Required Permissions: `payment:[record]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `method` | `"CASH"` | no | - |
| `amountCents` | `number` | yes | - |
| `cashTenderedCents` | `number` | no | - |
| `reference` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillment` | `{ id: string; organizationId: string; fulfillmentNumber: string; orderId: string; locationId: string; customerId: null \| string; type: "D...` | yes | - |
| `fulfillment.id` | `string` | yes | - |
| `fulfillment.organizationId` | `string` | yes | - |
| `fulfillment.fulfillmentNumber` | `string` | yes | - |
| `fulfillment.orderId` | `string` | yes | - |
| `fulfillment.locationId` | `string` | yes | - |
| `fulfillment.customerId` | `string` | yes | nullable |
| `fulfillment.type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `fulfillment.status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `fulfillment.deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `fulfillment.deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | yes | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `fulfillment.trackingCode` | `string` | yes | nullable |
| `fulfillment.trackingTokenHash` | `string` | yes | nullable |
| `fulfillment.deliveryFeeCents` | `number` | yes | - |
| `fulfillment.parcelCount` | `number` | yes | - |
| `fulfillment.totalWeightGrams` | `number` | yes | nullable |
| `fulfillment.codExpectedCents` | `number` | yes | - |
| `fulfillment.codCollectedCents` | `number` | yes | - |
| `fulfillment.codStatus` | `"COLLECTED" \| "NOT_APPLICABLE" \| "PARTIAL" \| "PENDING" \| "RECONCILED"` | yes | enum: COLLECTED, NOT_APPLICABLE, PARTIAL, PENDING, RECONCILED |
| `fulfillment.requiredPodMethod` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | yes | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `fulfillment.podOtpHash` | `string` | yes | nullable |
| `fulfillment.podOtpExpiresAt` | `string` | yes | nullable |
| `fulfillment.podOtpAttemptCount` | `number` | yes | - |
| `fulfillment.podOtpVerifiedAt` | `string` | yes | nullable |
| `fulfillment.attemptCount` | `number` | yes | - |
| `fulfillment.maxAttempts` | `number` | yes | - |
| `fulfillment.lastAttemptAt` | `string` | yes | nullable |
| `fulfillment.nextRetryAt` | `string` | yes | nullable |
| `fulfillment.returnedAt` | `string` | yes | nullable |
| `fulfillment.returnReason` | `string` | yes | nullable |
| `fulfillment.stockReserved` | `boolean` | yes | - |
| `fulfillment.stockDeducted` | `boolean` | yes | - |
| `fulfillment.scheduledFulfillmentAt` | `string` | yes | nullable |
| `fulfillment.depositRequiredCents` | `number` | yes | - |
| `fulfillment.depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `fulfillment.preparationNotes` | `string` | yes | nullable |
| `fulfillment.autoConvertToJob` | `boolean` | yes | nullable |
| `fulfillment.pickupWindowStart` | `string` | yes | nullable |
| `fulfillment.pickupWindowEnd` | `string` | yes | nullable |
| `fulfillment.pickupInstructions` | `string` | yes | nullable |
| `fulfillment.handoffConfirmedAt` | `string` | yes | nullable |
| `fulfillment.handoffConfirmedByUserId` | `string` | yes | nullable |
| `fulfillment.deliveryAddressLine1` | `string` | yes | nullable |
| `fulfillment.deliveryAddressLine2` | `string` | yes | nullable |
| `fulfillment.deliveryCity` | `string` | yes | nullable |
| `fulfillment.deliveryState` | `string` | yes | nullable |
| `fulfillment.deliveryPostalCode` | `string` | yes | nullable |
| `fulfillment.deliveryCountry` | `string` | yes | nullable |
| `fulfillment.deliveryInstructions` | `string` | yes | nullable |
| `fulfillment.deliveryWindowStart` | `string` | yes | nullable |
| `fulfillment.deliveryWindowEnd` | `string` | yes | nullable |
| `fulfillment.courierStaffId` | `string` | yes | nullable |
| `fulfillment.courierName` | `string` | yes | nullable |
| `fulfillment.courierPhone` | `string` | yes | nullable |
| `fulfillment.outForDeliveryAt` | `string` | yes | nullable |
| `fulfillment.deliveredAt` | `string` | yes | nullable |
| `fulfillment.notificationsEnabled` | `boolean` | yes | - |
| `fulfillment.preferredChannel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | nullable; enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `fulfillment.notifyOnPreorderReady` | `boolean` | yes | - |
| `fulfillment.notifyOnJobCompleted` | `boolean` | yes | - |
| `fulfillment.notifyOnDeliveryUpdates` | `boolean` | yes | - |
| `fulfillment.confirmedAt` | `string` | yes | nullable |
| `fulfillment.confirmedByUserId` | `string` | yes | nullable |
| `fulfillment.readyAt` | `string` | yes | nullable |
| `fulfillment.completedAt` | `string` | yes | nullable |
| `fulfillment.completedByUserId` | `string` | yes | nullable |
| `fulfillment.cancelledAt` | `string` | yes | nullable |
| `fulfillment.cancelReason` | `string` | yes | nullable |
| `fulfillment.metadata` | `JsonValue` | yes | - |
| `fulfillment.createdByUserId` | `string` | yes | nullable |
| `fulfillment.updatedByUserId` | `string` | yes | nullable |
| `fulfillment.createdAt` | `string` | yes | - |
| `fulfillment.updatedAt` | `string` | yes | - |
| `payment` | `{ id: string; organizationId: string; paymentNumber: string; orderId: null \| string; salesInvoiceId: null \| string; customerId: null \| st...` | yes | - |
| `payment.id` | `string` | yes | - |
| `payment.organizationId` | `string` | yes | - |
| `payment.paymentNumber` | `string` | yes | - |
| `payment.orderId` | `string` | yes | nullable |
| `payment.salesInvoiceId` | `string` | yes | nullable |
| `payment.customerId` | `string` | yes | nullable |
| `payment.method` | `"CASH" \| "MPESA"` | yes | enum: CASH, MPESA |
| `payment.status` | `"COMPLETED" \| "VOIDED"` | yes | enum: COMPLETED, VOIDED |
| `payment.currency` | `string` | yes | - |
| `payment.amountAppliedCents` | `number` | yes | - |
| `payment.cashTenderedCents` | `number` | yes | - |
| `payment.changeGivenCents` | `number` | yes | - |
| `payment.reference` | `string` | yes | nullable |
| `payment.notes` | `string` | yes | nullable |
| `payment.receivedByUserId` | `string` | yes | nullable |
| `payment.receivedAt` | `string` | yes | - |
| `payment.voidedAt` | `string` | yes | nullable |
| `payment.voidReason` | `string` | yes | nullable |
| `payment.createdAt` | `string` | yes | - |
| `payment.updatedAt` | `string` | yes | - |
| `receipt` | `{ id: string; organizationId: string; receiptNumber: string; paymentId: string; orderId: null \| string; salesInvoiceId: null \| string; cu...` | yes | - |
| `receipt.id` | `string` | yes | - |
| `receipt.organizationId` | `string` | yes | - |
| `receipt.receiptNumber` | `string` | yes | - |
| `receipt.paymentId` | `string` | yes | - |
| `receipt.orderId` | `string` | yes | nullable |
| `receipt.salesInvoiceId` | `string` | yes | nullable |
| `receipt.customerId` | `string` | yes | nullable |
| `receipt.channel` | `"B2B" \| "PORTAL" \| "POS"` | yes | enum: B2B, PORTAL, POS |
| `receipt.currency` | `string` | yes | - |
| `receipt.totalCents` | `number` | yes | - |
| `receipt.cashTenderedCents` | `number` | yes | - |
| `receipt.changeGivenCents` | `number` | yes | - |
| `receipt.snapshot` | `JsonValue` | yes | - |
| `receipt.issuedAt` | `string` | yes | - |
| `receipt.issuedByUserId` | `string` | yes | nullable |
| `receipt.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.recordCashPayment("fulfillmentId", {
  "method": "CASH",
  "amountCents": 25000,
  "cashTenderedCents": 25000,
  "reference": "string",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/payments" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "method": "CASH",
  "amountCents": 25000,
  "cashTenderedCents": 25000,
  "reference": "string",
  "notes": "string"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/payments/mpesa/stk-push

### Initiate Fulfillment Mpesa Stk Push

- SDK Method: `sdk.fulfillments.initiateFulfillmentMpesaStkPush`
- Auth Mode: `organization`
- Required Permissions: `payment:[record]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `phoneNumber` | `string` | yes | - |
| `amountCents` | `number` | no | - |
| `accountReference` | `string` | no | nullable |
| `transactionDesc` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `transaction` | `{ id: string; organizationId: string; transactionNumber: string; provider: "MPESA"; flow: "C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"; status...` | yes | - |
| `transaction.id` | `string` | yes | - |
| `transaction.organizationId` | `string` | yes | - |
| `transaction.transactionNumber` | `string` | yes | - |
| `transaction.provider` | `"MPESA"` | yes | - |
| `transaction.flow` | `"C2B_PAYBILL" \| "C2B_TILL" \| "STK_PUSH"` | yes | enum: C2B_PAYBILL, C2B_TILL, STK_PUSH |
| `transaction.status` | `"CANCELLED" \| "EXPIRED" \| "FAILED" \| "PENDING" \| "SUCCEEDED" \| "UNMATCHED_C2B"` | yes | enum: CANCELLED, EXPIRED, FAILED, PENDING, SUCCEEDED, UNMATCHED_C2B |
| `transaction.targetType` | `"FULFILLMENT" \| "ORDER" \| "POS_ORDER" \| "SALES_INVOICE" \| "UNMATCHED"` | yes | enum: FULFILLMENT, ORDER, POS_ORDER, SALES_INVOICE, UNMATCHED |
| `transaction.orderId` | `string` | yes | nullable |
| `transaction.salesInvoiceId` | `string` | yes | nullable |
| `transaction.fulfillmentId` | `string` | yes | nullable |
| `transaction.customerId` | `string` | yes | nullable |
| `transaction.customerPaymentId` | `string` | yes | nullable |
| `transaction.currency` | `string` | yes | - |
| `transaction.amountCents` | `number` | yes | - |
| `transaction.phoneNumber` | `string` | yes | nullable |
| `transaction.businessShortCode` | `string` | yes | - |
| `transaction.accountReference` | `string` | yes | nullable |
| `transaction.transactionDesc` | `string` | yes | nullable |
| `transaction.merchantRequestId` | `string` | yes | nullable |
| `transaction.checkoutRequestId` | `string` | yes | nullable |
| `transaction.mpesaReceiptNumber` | `string` | yes | nullable |
| `transaction.resultCode` | `string` | yes | nullable |
| `transaction.resultDesc` | `string` | yes | nullable |
| `transaction.payerName` | `string` | yes | nullable |
| `transaction.callbackMetadata` | `JsonValue` | yes | - |
| `transaction.rawCallbackPayload` | `JsonValue` | yes | - |
| `transaction.reconciledByUserId` | `string` | yes | nullable |
| `transaction.reconciledAt` | `string` | yes | nullable |
| `transaction.initiatedByUserId` | `string` | yes | nullable |
| `transaction.initiatedAt` | `string` | yes | - |
| `transaction.completedAt` | `string` | yes | nullable |
| `transaction.expiresAt` | `string` | yes | nullable |
| `transaction.createdAt` | `string` | yes | - |
| `transaction.updatedAt` | `string` | yes | - |
| `stkResponse` | `{ merchantRequestId: string; checkoutRequestId: string; responseCode: string; responseDescription: string; customerMessage: string; simul...` | yes | - |
| `stkResponse.merchantRequestId` | `string` | yes | - |
| `stkResponse.checkoutRequestId` | `string` | yes | - |
| `stkResponse.responseCode` | `string` | yes | - |
| `stkResponse.responseDescription` | `string` | yes | - |
| `stkResponse.customerMessage` | `string` | yes | - |
| `stkResponse.simulated` | `boolean` | yes | - |
| `simulatorTxToken` | `string` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.initiateFulfillmentMpesaStkPush("fulfillmentId", {
  "phoneNumber": "254712345678",
  "amountCents": 25000,
  "accountReference": "string",
  "transactionDesc": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/payments/mpesa/stk-push" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "phoneNumber": "254712345678",
  "amountCents": 25000,
  "accountReference": "string",
  "transactionDesc": "string"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/pickup/handoff

### Confirm Pickup Handoff

- SDK Method: `sdk.fulfillments.confirmPickupHandoff`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[complete]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ courierStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingSta...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.confirmPickupHandoff("fulfillmentId", {
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/pickup/handoff" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notes": "string"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/delivery/out-for-delivery

### Mark Out For Delivery

- SDK Method: `sdk.fulfillments.markOutForDelivery`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[update]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `courierStaffId` | `string` | no | nullable |
| `courierName` | `string` | no | nullable |
| `courierPhone` | `string` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillment` | `({ courierStaff: null \| { displayName: string; id: string; phone: null \| string; workEmail: string; }; customer: null \| { id: string; org...` | yes | - |
| `notification` | `{ id: string; organizationId: string; fulfillmentId: string; orderId: string; staffJobId: null \| string; customerId: null \| string; event...` | yes | - |
| `notification.id` | `string` | yes | - |
| `notification.organizationId` | `string` | yes | - |
| `notification.fulfillmentId` | `string` | yes | - |
| `notification.orderId` | `string` | yes | - |
| `notification.staffJobId` | `string` | yes | nullable |
| `notification.customerId` | `string` | yes | nullable |
| `notification.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `notification.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notification.triggerSource` | `string` | yes | - |
| `notification.recipient` | `string` | yes | nullable |
| `notification.subject` | `string` | yes | nullable |
| `notification.message` | `string` | yes | - |
| `notification.status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `notification.provider` | `string` | yes | nullable |
| `notification.externalMessageId` | `string` | yes | nullable |
| `notification.errorMessage` | `string` | yes | nullable |
| `notification.sentAt` | `string` | yes | nullable |
| `notification.sentByUserId` | `string` | yes | nullable |
| `notification.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.markOutForDelivery("fulfillmentId", {
  "courierStaffId": "https://api.scace.io/webhooks/scace",
  "courierName": "https://api.scace.io/webhooks/scace",
  "courierPhone": "254712345678",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/delivery/out-for-delivery" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "courierStaffId": "https://api.scace.io/webhooks/scace",
  "courierName": "https://api.scace.io/webhooks/scace",
  "courierPhone": "254712345678",
  "notes": "string"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/delivery/delivered

### Mark Delivered

- SDK Method: `sdk.fulfillments.markDelivered`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[complete]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `method` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | no | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `recipientName` | `string` | no | nullable |
| `recipientRelation` | `string` | no | nullable |
| `otpCode` | `string` | no | nullable |
| `signatureStoredObjectId` | `string` | no | nullable |
| `photoStoredObjectId` | `string` | no | nullable |
| `latitude` | `number` | no | nullable |
| `longitude` | `number` | no | nullable |
| `notes` | `string` | no | nullable |
| `bypassPolicy` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillment` | `({ courierStaff: null \| { displayName: string; id: string; phone: null \| string; workEmail: string; }; customer: null \| { id: string; org...` | yes | - |
| `notification` | `{ id: string; organizationId: string; fulfillmentId: string; orderId: string; staffJobId: null \| string; customerId: null \| string; event...` | yes | - |
| `notification.id` | `string` | yes | - |
| `notification.organizationId` | `string` | yes | - |
| `notification.fulfillmentId` | `string` | yes | - |
| `notification.orderId` | `string` | yes | - |
| `notification.staffJobId` | `string` | yes | nullable |
| `notification.customerId` | `string` | yes | nullable |
| `notification.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `notification.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notification.triggerSource` | `string` | yes | - |
| `notification.recipient` | `string` | yes | nullable |
| `notification.subject` | `string` | yes | nullable |
| `notification.message` | `string` | yes | - |
| `notification.status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `notification.provider` | `string` | yes | nullable |
| `notification.externalMessageId` | `string` | yes | nullable |
| `notification.errorMessage` | `string` | yes | nullable |
| `notification.sentAt` | `string` | yes | nullable |
| `notification.sentByUserId` | `string` | yes | nullable |
| `notification.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.markDelivered("fulfillmentId", {
  "method": "COMBINED",
  "recipientName": "Acme Operations",
  "recipientRelation": "string",
  "otpCode": "string",
  "signatureStoredObjectId": "signaturestoredobject_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/delivery/delivered" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "method": "COMBINED",
  "recipientName": "Acme Operations",
  "recipientRelation": "string",
  "otpCode": "string",
  "signatureStoredObjectId": "signaturestoredobject_01J9XYZ"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/delivery/issue-otp

### Issue Delivery Otp

- SDK Method: `sdk.fulfillments.issueDeliveryOtp`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[dispatch]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillmentId` | `string` | yes | - |
| `trackingCode` | `string` | yes | nullable |
| `otpIssued` | `boolean` | yes | - |
| `otpExpiresAt` | `string` | yes | - |
| `notification` | `{ id: string; organizationId: string; fulfillmentId: string; orderId: string; staffJobId: null \| string; customerId: null \| string; event...` | yes | - |
| `notification.id` | `string` | yes | - |
| `notification.organizationId` | `string` | yes | - |
| `notification.fulfillmentId` | `string` | yes | - |
| `notification.orderId` | `string` | yes | - |
| `notification.staffJobId` | `string` | yes | nullable |
| `notification.customerId` | `string` | yes | nullable |
| `notification.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `notification.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notification.triggerSource` | `string` | yes | - |
| `notification.recipient` | `string` | yes | nullable |
| `notification.subject` | `string` | yes | nullable |
| `notification.message` | `string` | yes | - |
| `notification.status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `notification.provider` | `string` | yes | nullable |
| `notification.externalMessageId` | `string` | yes | nullable |
| `notification.errorMessage` | `string` | yes | nullable |
| `notification.sentAt` | `string` | yes | nullable |
| `notification.sentByUserId` | `string` | yes | nullable |
| `notification.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.issueDeliveryOtp("fulfillmentId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/delivery/issue-otp" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/fulfillments/:fulfillmentId/delivery/pod

### Record Proof Of Delivery

- SDK Method: `sdk.fulfillments.recordProofOfDelivery`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[recordPod]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `method` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | no | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `recipientName` | `string` | no | nullable |
| `recipientRelation` | `string` | no | nullable |
| `otpCode` | `string` | no | nullable |
| `signatureStoredObjectId` | `string` | no | nullable |
| `photoStoredObjectId` | `string` | no | nullable |
| `latitude` | `number` | no | nullable |
| `longitude` | `number` | no | nullable |
| `notes` | `string` | no | nullable |
| `bypassPolicy` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillment` | `({ courierStaff: null \| { displayName: string; id: string; phone: null \| string; workEmail: string; }; customer: null \| { id: string; org...` | yes | - |
| `notification` | `{ id: string; organizationId: string; fulfillmentId: string; orderId: string; staffJobId: null \| string; customerId: null \| string; event...` | yes | - |
| `notification.id` | `string` | yes | - |
| `notification.organizationId` | `string` | yes | - |
| `notification.fulfillmentId` | `string` | yes | - |
| `notification.orderId` | `string` | yes | - |
| `notification.staffJobId` | `string` | yes | nullable |
| `notification.customerId` | `string` | yes | nullable |
| `notification.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `notification.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notification.triggerSource` | `string` | yes | - |
| `notification.recipient` | `string` | yes | nullable |
| `notification.subject` | `string` | yes | nullable |
| `notification.message` | `string` | yes | - |
| `notification.status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `notification.provider` | `string` | yes | nullable |
| `notification.externalMessageId` | `string` | yes | nullable |
| `notification.errorMessage` | `string` | yes | nullable |
| `notification.sentAt` | `string` | yes | nullable |
| `notification.sentByUserId` | `string` | yes | nullable |
| `notification.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.recordProofOfDelivery("fulfillmentId", {
  "method": "COMBINED",
  "recipientName": "Acme Operations",
  "recipientRelation": "string",
  "otpCode": "string",
  "signatureStoredObjectId": "signaturestoredobject_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/delivery/pod" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "method": "COMBINED",
  "recipientName": "Acme Operations",
  "recipientRelation": "string",
  "otpCode": "string",
  "signatureStoredObjectId": "signaturestoredobject_01J9XYZ"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/delivery/attempt-failed

### Record Failed Attempt

- SDK Method: `sdk.fulfillments.recordFailedAttempt`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[recordAttempt]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `failureReason` | `"ACCESS_ISSUE" \| "CUSTOMER_REFUSED" \| "DAMAGED_GOODS" \| "NO_ANSWER" \| "OTHER" \| "PAYMENT_UNAVAILABLE" \| "WEATHER_DELAY" \| "WRONG_ADDRESS"` | yes | enum: ACCESS_ISSUE, CUSTOMER_REFUSED, DAMAGED_GOODS, NO_ANSWER, OTHER, PAYMENT_UNAVAILABLE, WEATHER_DELAY, WRONG_ADDRESS |
| `notes` | `string` | no | nullable |
| `latitude` | `number` | no | nullable |
| `longitude` | `number` | no | nullable |
| `photoStoredObjectId` | `string` | no | nullable |
| `autoReschedule` | `boolean` | no | - |
| `nextRetryAt` | `string` | no | nullable |
| `runStopId` | `string` | no | nullable |
| `shipmentId` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `attempt` | `{ id: string; organizationId: string; fulfillmentId: string; runStopId: null \| string; shipmentId: null \| string; attemptNumber: number; ...` | yes | - |
| `attempt.id` | `string` | yes | - |
| `attempt.organizationId` | `string` | yes | - |
| `attempt.fulfillmentId` | `string` | yes | - |
| `attempt.runStopId` | `string` | yes | nullable |
| `attempt.shipmentId` | `string` | yes | nullable |
| `attempt.attemptNumber` | `number` | yes | - |
| `attempt.outcome` | `"FAILED" \| "SUCCEEDED"` | yes | enum: FAILED, SUCCEEDED |
| `attempt.failureReason` | `"ACCESS_ISSUE" \| "CUSTOMER_REFUSED" \| "DAMAGED_GOODS" \| "NO_ANSWER" \| "OTHER" \| "PAYMENT_UNAVAILABLE" \| "WEATHER_DELAY" \| "WRONG_ADDRESS"` | yes | nullable; enum: ACCESS_ISSUE, CUSTOMER_REFUSED, DAMAGED_GOODS, NO_ANSWER, OTHER, PAYMENT_UNAVAILABLE, WEATHER_DELAY, WRONG_ADDRESS |
| `attempt.notes` | `string` | yes | nullable |
| `attempt.latitude` | `number` | yes | nullable |
| `attempt.longitude` | `number` | yes | nullable |
| `attempt.photoAttachmentId` | `string` | yes | nullable |
| `attempt.attemptedByUserId` | `string` | yes | nullable |
| `attempt.attemptedAt` | `string` | yes | - |
| `attempt.nextRetryAt` | `string` | yes | nullable |
| `attempt.createdAt` | `string` | yes | - |
| `fulfillment` | `({ courierStaff: null \| { displayName: string; id: string; phone: null \| string; workEmail: string; }; customer: null \| { id: string; org...` | yes | - |
| `notification` | `{ id: string; organizationId: string; fulfillmentId: string; orderId: string; staffJobId: null \| string; customerId: null \| string; event...` | yes | - |
| `notification.id` | `string` | yes | - |
| `notification.organizationId` | `string` | yes | - |
| `notification.fulfillmentId` | `string` | yes | - |
| `notification.orderId` | `string` | yes | - |
| `notification.staffJobId` | `string` | yes | nullable |
| `notification.customerId` | `string` | yes | nullable |
| `notification.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `notification.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notification.triggerSource` | `string` | yes | - |
| `notification.recipient` | `string` | yes | nullable |
| `notification.subject` | `string` | yes | nullable |
| `notification.message` | `string` | yes | - |
| `notification.status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `notification.provider` | `string` | yes | nullable |
| `notification.externalMessageId` | `string` | yes | nullable |
| `notification.errorMessage` | `string` | yes | nullable |
| `notification.sentAt` | `string` | yes | nullable |
| `notification.sentByUserId` | `string` | yes | nullable |
| `notification.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.recordFailedAttempt("fulfillmentId", {
  "failureReason": "ACCESS_ISSUE",
  "notes": "string",
  "latitude": 1,
  "longitude": 1,
  "photoStoredObjectId": "photostoredobject_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/delivery/attempt-failed" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "failureReason": "ACCESS_ISSUE",
  "notes": "string",
  "latitude": 1,
  "longitude": 1,
  "photoStoredObjectId": "photostoredobject_01J9XYZ"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/delivery/reschedule

### Reschedule Delivery

- SDK Method: `sdk.fulfillments.rescheduleDelivery`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[update]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `nextRetryAt` | `string` | no | nullable |
| `deliveryWindowStart` | `string` | no | nullable |
| `deliveryWindowEnd` | `string` | no | nullable |
| `courierStaffId` | `string` | no | nullable |
| `courierName` | `string` | no | nullable |
| `courierPhone` | `string` | no | nullable |
| `notes` | `string` | no | nullable |
| `increaseMaxAttempts` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillment` | `({ courierStaff: null \| { displayName: string; id: string; phone: null \| string; workEmail: string; }; customer: null \| { id: string; org...` | yes | - |
| `notification` | `{ id: string; organizationId: string; fulfillmentId: string; orderId: string; staffJobId: null \| string; customerId: null \| string; event...` | yes | - |
| `notification.id` | `string` | yes | - |
| `notification.organizationId` | `string` | yes | - |
| `notification.fulfillmentId` | `string` | yes | - |
| `notification.orderId` | `string` | yes | - |
| `notification.staffJobId` | `string` | yes | nullable |
| `notification.customerId` | `string` | yes | nullable |
| `notification.eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `notification.channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notification.triggerSource` | `string` | yes | - |
| `notification.recipient` | `string` | yes | nullable |
| `notification.subject` | `string` | yes | nullable |
| `notification.message` | `string` | yes | - |
| `notification.status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `notification.provider` | `string` | yes | nullable |
| `notification.externalMessageId` | `string` | yes | nullable |
| `notification.errorMessage` | `string` | yes | nullable |
| `notification.sentAt` | `string` | yes | nullable |
| `notification.sentByUserId` | `string` | yes | nullable |
| `notification.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.rescheduleDelivery("fulfillmentId", {
  "nextRetryAt": "2026-12-31T00:00:00.000Z",
  "deliveryWindowStart": "string",
  "deliveryWindowEnd": "string",
  "courierStaffId": "https://api.scace.io/webhooks/scace",
  "courierName": "https://api.scace.io/webhooks/scace"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/delivery/reschedule" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "nextRetryAt": "2026-12-31T00:00:00.000Z",
  "deliveryWindowStart": "string",
  "deliveryWindowEnd": "string",
  "courierStaffId": "https://api.scace.io/webhooks/scace",
  "courierName": "https://api.scace.io/webhooks/scace"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/delivery/return

### Mark Returned

- SDK Method: `sdk.fulfillments.markReturned`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[cancel]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | nullable |

#### Response Type

```ts
({ courierStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingSta...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.markReturned("fulfillmentId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/delivery/return" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/fulfillments/:fulfillmentId/delivery/timeline

### Get Delivery Timeline

- SDK Method: `sdk.fulfillments.getDeliveryTimeline`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[read]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `fulfillmentId` | `string` | yes | - |
| `fulfillmentNumber` | `string` | yes | - |
| `trackingCode` | `string` | yes | nullable |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | yes | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `events` | `({ timestamp: string; category: "ATTEMPT" \| "DISPATCH" \| "NOTIFICATION" \| "POD" \| "SHIPMENT" \| "STATUS"; title: string; details: null \| s...` | yes | - |
| `events.timestamp` | `string` | yes | - |
| `events.category` | `"ATTEMPT" \| "DISPATCH" \| "NOTIFICATION" \| "POD" \| "SHIPMENT" \| "STATUS"` | yes | enum: ATTEMPT, DISPATCH, NOTIFICATION, POD, SHIPMENT, STATUS |
| `events.title` | `string` | yes | - |
| `events.details` | `string` | yes | nullable |
| `events.metadata` | `Record<string, unknown>` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.getDeliveryTimeline("fulfillmentId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/delivery/timeline" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/fulfillments/:fulfillmentId/cancel

### Cancel Fulfillment

- SDK Method: `sdk.fulfillments.cancelFulfillment`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[cancel]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | - |

#### Response Type

```ts
({ courierStaff: null | { displayName: string; id: string; phone: null | string; workEmail: string; }; customer: null | { id: string; organizationId: string; code: string; type: "BUSINESS" | "INDIVIDUAL"; status: "ACTIVE" | "ARCHIVED" | "INACTIVE"; name: string; companyName: null | string; email: null | string; phone: null | string; taxId: null | string; customerSegment: null | string; currency: string; paymentTermsDays: number; creditLimitCents: null | number; creditHold: boolean; billingAddressLine1: null | string; billingAddressLine2: null | string; billingCity: null | string; billingSta...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.cancelFulfillment("fulfillmentId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/convert-to-job

### Convert To Job

- SDK Method: `sdk.fulfillments.convertToJob`
- Auth Mode: `organization`
- Required Permissions: `staffJob:[create]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | no | - |
| `instructions` | `string` | no | nullable |
| `priority` | `number` | no | - |
| `assignedStaffId` | `string` | no | nullable |
| `assignedDepartmentId` | `string` | no | nullable |
| `assignedTeamId` | `string` | no | nullable |
| `assignedRole` | `string` | no | nullable |
| `targetDueAt` | `string` | no | nullable |
| `syncToCrm` | `boolean` | no | - |
| `allowMultiple` | `boolean` | no | - |

#### Response Type

```ts
({ assignedDepartment: null | { code: string; id: string; name: string; }; assignedStaff: null | { displayName: string; id: string; jobTitle: null | string; status: "ACTIVE" | "OFFBOARDED" | "ON_LEAVE" | "PREBOARDING"; workEmail: string; }; assignedTeam: null | { id: string; name: string; slug: string; }; fulfillment: { deliveryWindowEnd: null | string; deliveryWindowStart: null | string; fulfillmentNumber: string; id: string; pickupWindowEnd: null | string; pickupWindowStart: null | string; preparationNotes: null | string; scheduledFulfillmentAt: null | string; status: "CANCELLED" | "COMPL...
```

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.convertToJob("fulfillmentId", {
  "title": "string",
  "instructions": "string",
  "priority": 1,
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "assignedDepartmentId": "assigneddepartment_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/convert-to-job" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "title": "string",
  "instructions": "string",
  "priority": 1,
  "assignedStaffId": "assignedstaff_01J9XYZ",
  "assignedDepartmentId": "assigneddepartment_01J9XYZ"
}'
```

## PATCH /api/v1/fulfillments/:fulfillmentId/notifications

### Update Notification Preferences

- SDK Method: `sdk.fulfillments.updateNotificationPreferences`
- Auth Mode: `organization`
- Required Permissions: `fulfillment:[update]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `notificationsEnabled` | `boolean` | no | - |
| `preferredChannel` | `"EMAIL" \| "SMS" \| "WHATSAPP"` | no | nullable; enum: EMAIL, SMS, WHATSAPP |
| `notifyOnPreorderReady` | `boolean` | no | - |
| `notifyOnJobCompleted` | `boolean` | no | - |
| `notifyOnDeliveryUpdates` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `fulfillmentNumber` | `string` | yes | - |
| `orderId` | `string` | yes | - |
| `locationId` | `string` | yes | - |
| `customerId` | `string` | yes | nullable |
| `type` | `"DELIVERY" \| "PICKUP" \| "PREORDER"` | yes | enum: DELIVERY, PICKUP, PREORDER |
| `status` | `"CANCELLED" \| "COMPLETED" \| "IN_PROGRESS" \| "PENDING" \| "READY"` | yes | enum: CANCELLED, COMPLETED, IN_PROGRESS, PENDING, READY |
| `deliveryMode` | `"IN_HOUSE" \| "THIRD_PARTY"` | yes | nullable; enum: IN_HOUSE, THIRD_PARTY |
| `deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | yes | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `trackingCode` | `string` | yes | nullable |
| `trackingTokenHash` | `string` | yes | nullable |
| `deliveryFeeCents` | `number` | yes | - |
| `parcelCount` | `number` | yes | - |
| `totalWeightGrams` | `number` | yes | nullable |
| `codExpectedCents` | `number` | yes | - |
| `codCollectedCents` | `number` | yes | - |
| `codStatus` | `"COLLECTED" \| "NOT_APPLICABLE" \| "PARTIAL" \| "PENDING" \| "RECONCILED"` | yes | enum: COLLECTED, NOT_APPLICABLE, PARTIAL, PENDING, RECONCILED |
| `requiredPodMethod` | `"COMBINED" \| "NONE" \| "OTP" \| "PHOTO" \| "SIGNATURE"` | yes | enum: COMBINED, NONE, OTP, PHOTO, SIGNATURE |
| `podOtpHash` | `string` | yes | nullable |
| `podOtpExpiresAt` | `string` | yes | nullable |
| `podOtpAttemptCount` | `number` | yes | - |
| `podOtpVerifiedAt` | `string` | yes | nullable |
| `attemptCount` | `number` | yes | - |
| `maxAttempts` | `number` | yes | - |
| `lastAttemptAt` | `string` | yes | nullable |
| `nextRetryAt` | `string` | yes | nullable |
| `returnedAt` | `string` | yes | nullable |
| `returnReason` | `string` | yes | nullable |
| `stockReserved` | `boolean` | yes | - |
| `stockDeducted` | `boolean` | yes | - |
| `scheduledFulfillmentAt` | `string` | yes | nullable |
| `depositRequiredCents` | `number` | yes | - |
| `depositStatus` | `"DEPOSIT_PAID" \| "NOT_REQUIRED" \| "PAID" \| "UNPAID"` | yes | enum: DEPOSIT_PAID, NOT_REQUIRED, PAID, UNPAID |
| `preparationNotes` | `string` | yes | nullable |
| `autoConvertToJob` | `boolean` | yes | nullable |
| `pickupWindowStart` | `string` | yes | nullable |
| `pickupWindowEnd` | `string` | yes | nullable |
| `pickupInstructions` | `string` | yes | nullable |
| `handoffConfirmedAt` | `string` | yes | nullable |
| `handoffConfirmedByUserId` | `string` | yes | nullable |
| `deliveryAddressLine1` | `string` | yes | nullable |
| `deliveryAddressLine2` | `string` | yes | nullable |
| `deliveryCity` | `string` | yes | nullable |
| `deliveryState` | `string` | yes | nullable |
| `deliveryPostalCode` | `string` | yes | nullable |
| `deliveryCountry` | `string` | yes | nullable |
| `deliveryInstructions` | `string` | yes | nullable |
| `deliveryWindowStart` | `string` | yes | nullable |
| `deliveryWindowEnd` | `string` | yes | nullable |
| `courierStaffId` | `string` | yes | nullable |
| `courierName` | `string` | yes | nullable |
| `courierPhone` | `string` | yes | nullable |
| `outForDeliveryAt` | `string` | yes | nullable |
| `deliveredAt` | `string` | yes | nullable |
| `notificationsEnabled` | `boolean` | yes | - |
| `preferredChannel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | nullable; enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `notifyOnPreorderReady` | `boolean` | yes | - |
| `notifyOnJobCompleted` | `boolean` | yes | - |
| `notifyOnDeliveryUpdates` | `boolean` | yes | - |
| `confirmedAt` | `string` | yes | nullable |
| `confirmedByUserId` | `string` | yes | nullable |
| `readyAt` | `string` | yes | nullable |
| `completedAt` | `string` | yes | nullable |
| `completedByUserId` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `cancelReason` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.updateNotificationPreferences("fulfillmentId", {
  "notificationsEnabled": true,
  "preferredChannel": "EMAIL",
  "notifyOnPreorderReady": true,
  "notifyOnJobCompleted": true,
  "notifyOnDeliveryUpdates": true
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/notifications" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "notificationsEnabled": true,
  "preferredChannel": "EMAIL",
  "notifyOnPreorderReady": true,
  "notifyOnJobCompleted": true,
  "notifyOnDeliveryUpdates": true
}'
```

## POST /api/v1/fulfillments/:fulfillmentId/notify

### Notify Customer

- SDK Method: `sdk.fulfillments.notifyCustomer`
- Auth Mode: `organization`
- Required Permissions: `notification:[send]`
- Controller: `FulfillmentsController` (`apps/api/src/fulfillments/fulfillments.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `fulfillmentId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | no | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `channel` | `"EMAIL" \| "SMS" \| "WHATSAPP"` | no | enum: EMAIL, SMS, WHATSAPP |
| `customSubject` | `string` | no | nullable |
| `customMessage` | `string` | no | nullable |
| `overrideDisabled` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `fulfillmentId` | `string` | yes | - |
| `orderId` | `string` | yes | - |
| `staffJobId` | `string` | yes | nullable |
| `customerId` | `string` | yes | nullable |
| `eventType` | `"CUSTOM" \| "DELIVERY_ATTEMPT_FAILED" \| "DELIVERY_DELIVERED" \| "DELIVERY_DISPATCHED" \| "DELIVERY_OTP_ISSUED" \| "DELIVERY_OUT_FOR_DELIVERY"...` | yes | enum: CUSTOM, DELIVERY_ATTEMPT_FAILED, DELIVERY_DELIVERED, DELIVERY_DISPATCHED, DELIVERY_OTP_ISSUED, DELIVERY_OUT_FOR_DELIVERY, DELIVERY_RESCHEDULED, JOB_COMPLETED, PREORDER_READY |
| `channel` | `"EMAIL" \| "IN_APP" \| "SMS" \| "WEBHOOK" \| "WHATSAPP"` | yes | enum: EMAIL, IN_APP, SMS, WEBHOOK, WHATSAPP |
| `triggerSource` | `string` | yes | - |
| `recipient` | `string` | yes | nullable |
| `subject` | `string` | yes | nullable |
| `message` | `string` | yes | - |
| `status` | `"FAILED" \| "FALLBACK_SENT" \| "SANDBOX" \| "SENT" \| "SKIPPED_DISABLED"` | yes | enum: FAILED, FALLBACK_SENT, SANDBOX, SENT, SKIPPED_DISABLED |
| `provider` | `string` | yes | nullable |
| `externalMessageId` | `string` | yes | nullable |
| `errorMessage` | `string` | yes | nullable |
| `sentAt` | `string` | yes | nullable |
| `sentByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.fulfillments.notifyCustomer("fulfillmentId", {
  "eventType": "CUSTOM",
  "channel": "EMAIL",
  "customSubject": "string",
  "customMessage": "string",
  "overrideDisabled": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/fulfillments/{fulfillmentId}/notify" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "eventType": "CUSTOM",
  "channel": "EMAIL",
  "customSubject": "string",
  "customMessage": "string",
  "overrideDisabled": true
}'
```
