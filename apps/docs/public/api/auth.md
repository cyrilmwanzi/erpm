# Authentication & Sessions API Reference

> Scace REST API namespace `sdk.auth` (Identity & Access) — 1 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.auth`
- HTML URL: https://docs.scace.io/api/auth
- Markdown URL: https://docs.scace.io/api/auth.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/me` | `sdk.auth.me` | authenticated |

## GET /api/v1/me

### Me

- SDK Method: `sdk.auth.me`
- Auth Mode: `authenticated`
- Controller: `MeController` (`apps/api/src/auth/me.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `user` | `{ id: string; email: string; name: string; emailVerified?: boolean; platformRole: "USER"; isSystemAdmin: boolean; }` | yes | - |
| `user.id` | `string` | yes | - |
| `user.email` | `string` | yes | - |
| `user.name` | `string` | yes | - |
| `user.emailVerified` | `boolean` | no | - |
| `user.platformRole` | `"USER"` | yes | - |
| `user.isSystemAdmin` | `boolean` | yes | - |
| `activeOrganizationId` | `string` | yes | - |
| `activePermissions` | `Record<"ac" \| "apiToken" \| "auditLog" \| "billing" \| "calendar" \| "communication" \| "crm" \| "customer" \| "customerPo" \| "deliveryCarrier" ...` | yes | - |
| `authContext` | `{ authMethod: "BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_TOKEN" \| "PAT"; organizationId: null \| string; r...` | yes | - |
| `authContext.authMethod` | `"BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_TOKEN" \| "PAT"` | yes | enum: BEARER_SESSION, COOKIE_SESSION, DEVICE_CREDENTIAL, OAUTH2_ACCESS_TOKEN, PAT |
| `authContext.organizationId` | `string` | yes | nullable |
| `authContext.requestedOrganizationSlug` | `string` | no | nullable |
| `authContext.slugResolutionStatus` | `"not_found" \| "resolved"` | no | enum: not_found, resolved |
| `authContext.grantedScopes` | `string[]` | no | - |
| `authContext.patId` | `string` | no | - |
| `authContext.oauthClientId` | `string` | no | - |
| `authContext.clientId` | `string` | no | - |
| `authContext.deviceId` | `string` | no | nullable |
| `authContext.deviceLocationId` | `string` | no | nullable |
| `authContext.deviceWorkCenterId` | `string` | no | nullable |
| `authContext.checkedInStaffId` | `string` | no | nullable |
| `authContext.checkInSessionId` | `string` | no | nullable |
| `authContext.deviceRequiresUserCheckIn` | `boolean` | no | - |
| `authContext.principalType` | `"DEVICE_TERMINAL" \| "SERVICE_PRINCIPAL" \| "USER"` | no | enum: DEVICE_TERMINAL, SERVICE_PRINCIPAL, USER |
| `authContext.serviceRole` | `string` | no | - |
| `authContext.isServicePrincipal` | `boolean` | no | - |
| `organizations` | `({ memberId: string; role: string; id: string; logo: null \| string; name: string; slug: string; })[]` | yes | - |
| `organizations.memberId` | `string` | yes | - |
| `organizations.role` | `string` | yes | - |
| `organizations.id` | `string` | yes | - |
| `organizations.logo` | `string` | yes | nullable |
| `organizations.name` | `string` | yes | - |
| `organizations.slug` | `string` | yes | - |
| `pendingInvitations` | `never[]` | yes | - |
| `requestedOrganization` | `undefined` | no | - |
| `crmPlatformConfigured` | `undefined` | no | - |
| `} \| { user` | `{ id: string; email: string; name: string; emailVerified: boolean; platformRole: "SYSTEM_ADMIN" \| "USER"; isSystemAdmin: boolean; }` | yes | - |
| `} \| { user.id` | `string` | yes | - |
| `} \| { user.email` | `string` | yes | - |
| `} \| { user.name` | `string` | yes | - |
| `} \| { user.emailVerified` | `boolean` | yes | - |
| `} \| { user.platformRole` | `"SYSTEM_ADMIN" \| "USER"` | yes | enum: SYSTEM_ADMIN, USER |
| `} \| { user.isSystemAdmin` | `boolean` | yes | - |
| `activeOrganizationId` | `string` | yes | nullable |
| `activePermissions` | `Record<"ac" \| "apiToken" \| "auditLog" \| "billing" \| "calendar" \| "communication" \| "crm" \| "customer" \| "customerPo" \| "deliveryCarrier" ...` | yes | nullable |
| `requestedOrganization` | `{ slug: string; organizationId: string; name: string; status: "authorized"; } \| { name?: undefined; slug: string; organizationId: null; s...` | yes | nullable |
| `requestedOrganization.slug` | `string` | yes | - |
| `requestedOrganization.organizationId` | `string` | yes | - |
| `requestedOrganization.name` | `string` | yes | - |
| `requestedOrganization.status` | `"authorized"` | yes | - |
| `requestedOrganization.} \| { name` | `undefined` | no | - |
| `requestedOrganization.slug` | `string` | yes | - |
| `requestedOrganization.organizationId` | `null` | yes | nullable |
| `requestedOrganization.status` | `"forbidden" \| "not_found"` | yes | enum: forbidden, not_found |
| `authContext` | `{ authMethod: "BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_TOKEN" \| "PAT"; organizationId: null \| string; r...` | yes | nullable |
| `authContext.authMethod` | `"BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_TOKEN" \| "PAT"` | yes | enum: BEARER_SESSION, COOKIE_SESSION, DEVICE_CREDENTIAL, OAUTH2_ACCESS_TOKEN, PAT |
| `authContext.organizationId` | `string` | yes | nullable |
| `authContext.requestedOrganizationSlug` | `string` | no | nullable |
| `authContext.slugResolutionStatus` | `"not_found" \| "resolved"` | no | enum: not_found, resolved |
| `authContext.grantedScopes` | `string[]` | no | - |
| `authContext.patId` | `string` | no | - |
| `authContext.oauthClientId` | `string` | no | - |
| `authContext.clientId` | `string` | no | - |
| `authContext.deviceId` | `string` | no | nullable |
| `authContext.deviceLocationId` | `string` | no | nullable |
| `authContext.deviceWorkCenterId` | `string` | no | nullable |
| `authContext.checkedInStaffId` | `string` | no | nullable |
| `authContext.checkInSessionId` | `string` | no | nullable |
| `authContext.deviceRequiresUserCheckIn` | `boolean` | no | - |
| `authContext.principalType` | `"DEVICE_TERMINAL" \| "SERVICE_PRINCIPAL" \| "USER"` | no | enum: DEVICE_TERMINAL, SERVICE_PRINCIPAL, USER |
| `authContext.serviceRole` | `string` | no | - |
| `authContext.isServicePrincipal` | `boolean` | no | - |
| `crmPlatformConfigured` | `boolean` | yes | - |
| `organizations` | `({ memberId: string; role: string; crmWorkspace: { connectionMode: "CUSTOM_OVERRIDE" \| "PLATFORM_MANAGED"; provisioningStatus: "FAILED" \|...` | yes | - |
| `organizations.memberId` | `string` | yes | - |
| `organizations.role` | `string` | yes | - |
| `organizations.crmWorkspace` | `{ connectionMode: "CUSTOM_OVERRIDE" \| "PLATFORM_MANAGED"; provisioningStatus: "FAILED" \| "NOT_PROVISIONED" \| "PENDING" \| "PROVISIONED"; w...` | yes | - |
| `organizations.crmWorkspace.connectionMode` | `"CUSTOM_OVERRIDE" \| "PLATFORM_MANAGED"` | yes | enum: CUSTOM_OVERRIDE, PLATFORM_MANAGED |
| `organizations.crmWorkspace.provisioningStatus` | `"FAILED" \| "NOT_PROVISIONED" \| "PENDING" \| "PROVISIONED"` | yes | enum: FAILED, NOT_PROVISIONED, PENDING, PROVISIONED |
| `organizations.crmWorkspace.workspaceId` | `string` | yes | nullable |
| `organizations.crmWorkspace.externalWorkspaceSlug` | `string` | yes | nullable |
| `organizations.crmWorkspace.isEnabled` | `boolean` | yes | - |
| `organizations.crmWorkspace.lastProvisionError` | `string` | yes | nullable |
| `organizations.id` | `string` | yes | - |
| `organizations.logo` | `string` | yes | nullable |
| `organizations.name` | `string` | yes | - |
| `organizations.slug` | `string` | yes | - |
| `pendingInvitations` | `({ id: string; email: string; role: string; status: string; expiresAt: string; organization: { id: string; name: string; slug: string; lo...` | yes | - |
| `pendingInvitations.id` | `string` | yes | - |
| `pendingInvitations.email` | `string` | yes | - |
| `pendingInvitations.role` | `string` | yes | - |
| `pendingInvitations.status` | `string` | yes | - |
| `pendingInvitations.expiresAt` | `string` | yes | - |
| `pendingInvitations.organization` | `{ id: string; name: string; slug: string; logo: null \| string; }` | yes | - |
| `pendingInvitations.organization.id` | `string` | yes | - |
| `pendingInvitations.organization.name` | `string` | yes | - |
| `pendingInvitations.organization.slug` | `string` | yes | - |
| `pendingInvitations.organization.logo` | `string` | yes | nullable |
| `pendingInvitations.inviter` | `{ name: string; email: null \| string; }` | yes | - |
| `pendingInvitations.inviter.name` | `string` | yes | - |
| `pendingInvitations.inviter.email` | `string` | yes | nullable |
| `pendingInvitations.grantedApps` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.auth.me();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/me" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```
