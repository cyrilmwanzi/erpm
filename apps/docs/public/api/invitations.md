# Organization Invitations API Reference

> Scace REST API namespace `sdk.invitations` (Organization & Governance) — 4 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.invitations`
- HTML URL: https://docs.scace.io/api/invitations
- Markdown URL: https://docs.scace.io/api/invitations.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/organizations/invitations/mine` | `sdk.invitations.listMyInvitations` | authenticated |
| GET | `/api/v1/organizations/invitations/:invitationId` | `sdk.invitations.getInvitationPreview` | public |
| POST | `/api/v1/organizations/invitations/:invitationId/accept` | `sdk.invitations.acceptInvitation` | authenticated |
| POST | `/api/v1/organizations/invitations/:invitationId/reject` | `sdk.invitations.rejectInvitation` | authenticated |

## GET /api/v1/organizations/invitations/mine

### List My Invitations

- SDK Method: `sdk.invitations.listMyInvitations`
- Auth Mode: `authenticated`
- Controller: `InvitationsController` (`apps/api/src/organizations/invitations.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ id: string; status: string; expired: boolean; expiresAt: string; role: string; email: null \| string; emailMasked: string; organization...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.status` | `string` | yes | - |
| `items.expired` | `boolean` | yes | - |
| `items.expiresAt` | `string` | yes | - |
| `items.role` | `string` | yes | - |
| `items.email` | `string` | yes | nullable |
| `items.emailMasked` | `string` | yes | - |
| `items.organization` | `{ id: string; name: string; slug: string; logo: null \| string; }` | yes | - |
| `items.organization.id` | `string` | yes | - |
| `items.organization.name` | `string` | yes | - |
| `items.organization.slug` | `string` | yes | - |
| `items.organization.logo` | `string` | yes | nullable |
| `items.inviter` | `{ name: string; email: null \| string; }` | yes | - |
| `items.inviter.name` | `string` | yes | - |
| `items.inviter.email` | `string` | yes | nullable |
| `items.grantedApps` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.invitations.listMyInvitations();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/organizations/invitations/mine" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## GET /api/v1/organizations/invitations/:invitationId

### Get Invitation Preview

- SDK Method: `sdk.invitations.getInvitationPreview`
- Auth Mode: `public`
- Controller: `InvitationsController` (`apps/api/src/organizations/invitations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invitationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `status` | `string` | yes | - |
| `expired` | `boolean` | yes | - |
| `expiresAt` | `string` | yes | - |
| `role` | `string` | yes | - |
| `email` | `string` | yes | nullable |
| `emailMasked` | `string` | yes | - |
| `organization` | `{ id: string; name: string; slug: string; logo: null \| string; }` | yes | - |
| `organization.id` | `string` | yes | - |
| `organization.name` | `string` | yes | - |
| `organization.slug` | `string` | yes | - |
| `organization.logo` | `string` | yes | nullable |
| `inviter` | `{ name: string; email: null \| string; }` | yes | - |
| `inviter.name` | `string` | yes | - |
| `inviter.email` | `string` | yes | nullable |
| `grantedApps` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.invitations.getInvitationPreview("invitationId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/organizations/invitations/{invitationId}"
```

## POST /api/v1/organizations/invitations/:invitationId/accept

### Accept Invitation

- SDK Method: `sdk.invitations.acceptInvitation`
- Auth Mode: `authenticated`
- Controller: `InvitationsController` (`apps/api/src/organizations/invitations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invitationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `invitation` | `{ id: string; organizationId: string; email: string; role: "admin" \| "manager" \| "member" \| "owner" \| "viewer"; status: "accepted" \| "can...` | yes | - |
| `invitation.id` | `string` | yes | - |
| `invitation.organizationId` | `string` | yes | - |
| `invitation.email` | `string` | yes | - |
| `invitation.role` | `"admin" \| "manager" \| "member" \| "owner" \| "viewer"` | yes | enum: admin, manager, member, owner, viewer |
| `invitation.status` | `"accepted" \| "canceled" \| "pending" \| "rejected"` | yes | enum: accepted, canceled, pending, rejected |
| `invitation.inviterId` | `string` | yes | - |
| `invitation.expiresAt` | `string` | yes | - |
| `invitation.createdAt` | `string` | yes | - |
| `member` | `{ id: string; organizationId: string; userId: string; role: string; createdAt: string; }` | yes | - |
| `member.id` | `string` | yes | - |
| `member.organizationId` | `string` | yes | - |
| `member.userId` | `string` | yes | - |
| `member.role` | `string` | yes | - |
| `member.createdAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.invitations.acceptInvitation("invitationId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/organizations/invitations/{invitationId}/accept" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```

## POST /api/v1/organizations/invitations/:invitationId/reject

### Reject Invitation

- SDK Method: `sdk.invitations.rejectInvitation`
- Auth Mode: `authenticated`
- Controller: `InvitationsController` (`apps/api/src/organizations/invitations.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `invitationId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `invitation` | `{ id: string; organizationId: string; email: string; role: "admin" \| "member" \| "owner"; status: "accepted" \| "canceled" \| "pending" \| "r...` | yes | nullable |
| `invitation.id` | `string` | yes | - |
| `invitation.organizationId` | `string` | yes | - |
| `invitation.email` | `string` | yes | - |
| `invitation.role` | `"admin" \| "member" \| "owner"` | yes | enum: admin, member, owner |
| `invitation.status` | `"accepted" \| "canceled" \| "pending" \| "rejected"` | yes | enum: accepted, canceled, pending, rejected |
| `invitation.inviterId` | `string` | yes | - |
| `invitation.expiresAt` | `string` | yes | - |
| `invitation.createdAt` | `string` | yes | - |
| `member` | `null` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.invitations.rejectInvitation("invitationId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/organizations/invitations/{invitationId}/reject" \
  -H "Authorization: Bearer $SCACE_TOKEN"
```
