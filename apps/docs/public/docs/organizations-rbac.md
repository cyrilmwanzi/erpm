# Organizations & RBAC

> Every resource in Scace belongs to an Organization. Users can hold memberships across multiple organizations with distinct roles and granular resource permissions.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/organizations-rbac
- Markdown URL: https://docs.scace.io/docs/organizations-rbac.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Organization Roles

| Role | Scope Summary | Restricted Actions |
| --- | --- | --- |
| owner | Full administrative, billing, SSO, payment, and ownership control | Cannot demote or remove the last remaining owner |
| admin | Full operational, settings, billing, M-Pesa, and SSO configuration | Cannot modify or remove organization owners |
| manager | Catalog, inventory, expiry write-offs, procurement, production, reports | Cannot edit organization settings or SSO configuration |
| member | Day-to-day sales orders, POS checkouts, receiving, production logs | Cannot manage billing, webhooks, or invite admins |
| viewer | Read-only access across ERP modules and reports | All mutations, exports, and secrets blocked |

## Organization Management Flow

All organization settings, member lists, invitations, and audit trails live under /api/v1/organizations/*.

**TYPESCRIPT**

```typescript
const settings = await sdk.organizations.updateSettings({
  companyLegalName: "Acme Roasters Ltd",
  defaultCurrency: "KES",
  timezone: "Africa/Nairobi",
});

await sdk.organizations.createInvitation({
  email: "procurement@acme.co.ke",
  role: "manager",
});
```
