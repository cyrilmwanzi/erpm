# Organizations & RBAC API Reference

> Scace REST API namespace `sdk.organizations` (Organization & Governance) — 10 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.organizations`
- HTML URL: https://docs.scace.io/api/organizations
- Markdown URL: https://docs.scace.io/api/organizations.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/organizations/current` | `sdk.organizations.getCurrentOrganization` | organization |
| GET | `/api/v1/organizations/permissions` | `sdk.organizations.getPermissions` | organization |
| PATCH | `/api/v1/organizations/settings` | `sdk.organizations.updateSettings` | organization |
| GET | `/api/v1/organizations/members` | `sdk.organizations.listMembers` | organization |
| PATCH | `/api/v1/organizations/members/:memberId/role` | `sdk.organizations.updateMemberRole` | organization |
| DELETE | `/api/v1/organizations/members/:memberId` | `sdk.organizations.removeMember` | organization |
| GET | `/api/v1/organizations/invitations` | `sdk.organizations.listInvitations` | organization |
| POST | `/api/v1/organizations/invitations` | `sdk.organizations.createInvitation` | organization |
| DELETE | `/api/v1/organizations/invitations/:invitationId` | `sdk.organizations.cancelInvitation` | organization |
| GET | `/api/v1/organizations/audit-logs` | `sdk.organizations.getAuditLogs` | organization |

## GET /api/v1/organizations/current

### Get Current Organization

- SDK Method: `sdk.organizations.getCurrentOrganization`
- Auth Mode: `organization`
- Required Permissions: `organizationSettings:[read]`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organization` | `{ createdAt: string; id: string; logo: null \| string; metadata: null \| string; name: string; slug: string; }` | yes | - |
| `organization.createdAt` | `string` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.logo` | `string` | yes | nullable |
| `organization.metadata` | `string` | yes | nullable |
| `organization.name` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `membership` | `{ memberId: string; role: string; userId: string; authMethod: "BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_...` | yes | - |
| `membership.memberId` | `string` | yes | - |
| `membership.role` | `string` | yes | - |
| `membership.userId` | `string` | yes | - |
| `membership.authMethod` | `"BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_TOKEN" \| "PAT"` | yes | enum: BEARER_SESSION, COOKIE_SESSION, DEVICE_CREDENTIAL, OAUTH2_ACCESS_TOKEN, PAT |
| `membership.grantedScopes` | `string[]` | yes | nullable |
| `membership.deviceId` | `string` | yes | nullable |
| `membership.clientId` | `string` | yes | nullable |
| `membership.isServicePrincipal` | `boolean` | yes | - |
| `membership.permissions` | `Record<"ac" \| "apiToken" \| "auditLog" \| "billing" \| "calendar" \| "communication" \| "crm" \| "customer" \| "customerPo" \| "deliveryCarrier" ...` | yes | - |
| `settings` | `Record<string, unknown> \| ({ id: string; organizationId: string; companyLegalName: null \| string; defaultCurrency: string; timezone: stri...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.getCurrentOrganization();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/organizations/current" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/organizations/permissions

### Get Permissions

- SDK Method: `sdk.organizations.getPermissions`
- Auth Mode: `organization`
- Billing Exempt: `true` (accessible when locked)
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `memberId` | `string` | yes | - |
| `role` | `string` | yes | - |
| `authMethod` | `"BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_TOKEN" \| "PAT"` | yes | enum: BEARER_SESSION, COOKIE_SESSION, DEVICE_CREDENTIAL, OAUTH2_ACCESS_TOKEN, PAT |
| `grantedScopes` | `string[]` | yes | nullable |
| `deviceId` | `string` | yes | nullable |
| `clientId` | `string` | yes | nullable |
| `isServicePrincipal` | `boolean` | yes | - |
| `availableRoles` | `("admin" \| "manager" \| "member" \| "owner" \| "viewer")[]` | yes | - |
| `permissions` | `Record<"ac" \| "apiToken" \| "auditLog" \| "billing" \| "calendar" \| "communication" \| "crm" \| "customer" \| "customerPo" \| "deliveryCarrier" ...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.getPermissions();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/organizations/permissions" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/organizations/settings

### Update Settings

- SDK Method: `sdk.organizations.updateSettings`
- Auth Mode: `organization`
- Required Permissions: `organizationSettings:[update]`
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `companyLegalName` | `string` | no | nullable |
| `defaultCurrency` | `string` | no | - |
| `timezone` | `string` | no | - |
| `fiscalYearStartMonth` | `number` | no | - |
| `features` | `Record<string, boolean>` | no | - |
| `documentSettings` | `{ defaultInvoiceTemplate?: "classic" \| "editorial_bar" \| "modern_executive"; defaultReceiptTemplate?: "classic" \| "editorial_bar" \| "mode...` | no | - |
| `documentSettings.defaultInvoiceTemplate` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |
| `documentSettings.defaultReceiptTemplate` | `"classic" \| "editorial_bar" \| "modern_executive"` | no | enum: classic, editorial_bar, modern_executive |
| `documentSettings.brand` | `{ logoUrl?: null \| string; logoObjectId?: null \| string; slogan?: null \| string; website?: null \| string; phone?: null \| string; email?: ...` | no | - |
| `documentSettings.brand.logoUrl` | `string` | no | nullable |
| `documentSettings.brand.logoObjectId` | `string` | no | nullable |
| `documentSettings.brand.slogan` | `string` | no | nullable |
| `documentSettings.brand.website` | `string` | no | nullable |
| `documentSettings.brand.phone` | `string` | no | nullable |
| `documentSettings.brand.email` | `string` | no | nullable |
| `documentSettings.brand.taxId` | `string` | no | nullable |
| `documentSettings.brand.addressLines` | `JsonValue[]` | no | - |
| `documentSettings.bankDetails` | `{ bankName?: null \| string; accountName?: null \| string; accountNumber?: null \| string; sortCode?: null \| string; branchOrSwift?: null \| ...` | no | - |
| `documentSettings.bankDetails.bankName` | `string` | no | nullable |
| `documentSettings.bankDetails.accountName` | `string` | no | nullable |
| `documentSettings.bankDetails.accountNumber` | `string` | no | nullable |
| `documentSettings.bankDetails.sortCode` | `string` | no | nullable |
| `documentSettings.bankDetails.branchOrSwift` | `string` | no | nullable |
| `documentSettings.bankDetails.mpesaInstructions` | `string` | no | nullable |
| `documentSettings.termsAndConditions` | `string` | no | nullable |
| `documentSettings.signature` | `{ name?: null \| string; title?: null \| string; imageUrl?: null \| string; imageObjectId?: null \| string; }` | no | - |
| `documentSettings.signature.name` | `string` | no | nullable |
| `documentSettings.signature.title` | `string` | no | nullable |
| `documentSettings.signature.imageUrl` | `string` | no | nullable |
| `documentSettings.signature.imageObjectId` | `string` | no | nullable |

#### Response Type

```ts
({ id: string; organizationId: string; companyLegalName: null | string; defaultCurrency: string; timezone: string; fiscalYearStartMonth: number; storageBucket: null | string; storageQuotaBytes: number; features: JsonValue; documentSettings: JsonValue; createdAt: string; updatedAt: string; }) & ({ storageQuotaBytes?: number; documentSettings: { defaultInvoiceTemplate: "classic" | "editorial_bar" | "modern_executive"; defaultReceiptTemplate: "classic" | "editorial_bar" | "modern_executive"; brand: { logoUrl: null | string; logoObjectId: null | string; slogan: null | string; website: null | st...
```

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.updateSettings({
  "companyLegalName": "Acme Operations",
  "defaultCurrency": "KES",
  "timezone": "Africa/Nairobi",
  "fiscalYearStartMonth": 1,
  "features": {}
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/organizations/settings" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "companyLegalName": "Acme Operations",
  "defaultCurrency": "KES",
  "timezone": "Africa/Nairobi",
  "fiscalYearStartMonth": 1,
  "features": {}
}'
```

## GET /api/v1/organizations/members

### List Members

- SDK Method: `sdk.organizations.listMembers`
- Auth Mode: `organization`
- Required Permissions: `ac:[read]`
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; role: string; createdAt: string; user: { email: string; emailVerified: boolean; id: string; image: null \| string; name: st...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.role` | `string` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.user` | `{ email: string; emailVerified: boolean; id: string; image: null \| string; name: string; }` | yes | - |
| `items.user.email` | `string` | yes | - |
| `items.user.emailVerified` | `boolean` | yes | - |
| `items.user.id` | `string` | yes | - |
| `items.user.image` | `string` | yes | nullable |
| `items.user.name` | `string` | yes | - |
| `items.permissions` | `Record<"ac" \| "apiToken" \| "auditLog" \| "billing" \| "calendar" \| "communication" \| "crm" \| "customer" \| "customerPo" \| "deliveryCarrier" ...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.listMembers();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/organizations/members" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/organizations/members/:memberId/role

### Update Member Role

- SDK Method: `sdk.organizations.updateMemberRole`
- Auth Mode: `organization`
- Required Permissions: `member:[update]`
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `memberId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `role` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | yes | enum: admin, manager, member, owner, viewer |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `role` | `"admin" \| "member" \| "owner"` | yes | enum: admin, member, owner |
| `createdAt` | `string` | yes | - |
| `userId` | `string` | yes | - |
| `user` | `{ id: string; email: string; name: string; image?: string; }` | yes | - |
| `user.id` | `string` | yes | - |
| `user.email` | `string` | yes | - |
| `user.name` | `string` | yes | - |
| `user.image` | `string` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.updateMemberRole("memberId", {
  "role": "admin"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/organizations/members/{memberId}/role" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "role": "admin"
}'
```

## DELETE /api/v1/organizations/members/:memberId

### Remove Member

- SDK Method: `sdk.organizations.removeMember`
- Auth Mode: `organization`
- Required Permissions: `member:[delete]`
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `memberId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `member` | `{ id: string; organizationId: string; role: "admin" \| "manager" \| "member" \| "owner" \| "viewer"; createdAt: string; userId: string; user:...` | yes | - |
| `member.id` | `string` | yes | - |
| `member.organizationId` | `string` | yes | - |
| `member.role` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | yes | enum: admin, manager, member, owner, viewer |
| `member.createdAt` | `string` | yes | - |
| `member.userId` | `string` | yes | - |
| `member.user` | `{ id: string; email: string; name: string; image?: string; }` | yes | - |
| `member.user.id` | `string` | yes | - |
| `member.user.email` | `string` | yes | - |
| `member.user.name` | `string` | yes | - |
| `member.user.image` | `string` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.removeMember("memberId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/organizations/members/{memberId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/organizations/invitations

### List Invitations

- SDK Method: `sdk.organizations.listInvitations`
- Auth Mode: `organization`
- Required Permissions: `invitation:[create]`
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"accepted" \| "canceled" \| "pending" \| "rejected"` | no | enum: accepted, canceled, pending, rejected |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; email: string; role: null \| string; status: string; expiresAt: string; createdAt: string; invitedBy: { email: string; id: ...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.email` | `string` | yes | - |
| `items.role` | `string` | yes | nullable |
| `items.status` | `string` | yes | - |
| `items.expiresAt` | `string` | yes | - |
| `items.createdAt` | `string` | yes | - |
| `items.invitedBy` | `{ email: string; id: string; name: string; }` | yes | - |
| `items.invitedBy.email` | `string` | yes | - |
| `items.invitedBy.id` | `string` | yes | - |
| `items.invitedBy.name` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.listInvitations({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/organizations/invitations" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/organizations/invitations

### Create Invitation

- SDK Method: `sdk.organizations.createInvitation`
- Auth Mode: `organization`
- Required Permissions: `invitation:[create]`
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | `string` | yes | - |
| `role` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | no | enum: admin, manager, member, owner, viewer |
| `resend` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `email` | `string` | yes | - |
| `role` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | yes | enum: admin, manager, member, owner, viewer |
| `status` | `"accepted" \| "canceled" \| "pending" \| "rejected"` | yes | enum: accepted, canceled, pending, rejected |
| `inviterId` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.createInvitation({
  "email": "ops@acme.co.ke",
  "role": "admin",
  "resend": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/organizations/invitations" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "email": "ops@acme.co.ke",
  "role": "admin",
  "resend": true
}'
```

## DELETE /api/v1/organizations/invitations/:invitationId

### Cancel Invitation

- SDK Method: `sdk.organizations.cancelInvitation`
- Auth Mode: `organization`
- Required Permissions: `invitation:[cancel]`
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invitationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `email` | `string` | yes | - |
| `role` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | yes | enum: admin, manager, member, owner, viewer |
| `status` | `"accepted" \| "canceled" \| "pending" \| "rejected"` | yes | enum: accepted, canceled, pending, rejected |
| `inviterId` | `string` | yes | - |
| `expiresAt` | `string` | yes | - |
| `createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.cancelInvitation("invitationId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/organizations/invitations/{invitationId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/organizations/audit-logs

### Get Audit Logs

- SDK Method: `sdk.organizations.getAuditLogs`
- Auth Mode: `organization`
- Required Permissions: `auditLog:[read]`
- Controller: `OrganizationsController` (`apps/api/src/organizations/organizations.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ id: string; organizationId: string; actorUserId: null \| string; action: string; resourceType: string; resourceId: null \| string; metad...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.actorUserId` | `string` | yes | nullable |
| `items.action` | `string` | yes | - |
| `items.resourceType` | `string` | yes | - |
| `items.resourceId` | `string` | yes | nullable |
| `items.metadata` | `JsonValue` | yes | - |
| `items.ipAddress` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.organizations.getAuditLogs({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/organizations/audit-logs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
