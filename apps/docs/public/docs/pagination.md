# Pagination

> List endpoints across items, stock movements, audit logs, orders, and outbox events support deterministic pagination with bounded limits.

- Category: API
- Track: api
- HTML URL: https://docs.scace.io/docs/pagination
- Markdown URL: https://docs.scace.io/docs/pagination.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Cursor Pagination Pattern

Pass limit (typically 1–100, defaulting to 25) and an opaque cursor returned from the previous response. When nextCursor is null, you have reached the end of the collection.

**TYPESCRIPT SDK**

```typescript
const page = await sdk.organizations.getAuditLogs({
  limit: 25,
  cursor: "aud_01J9ABC",
});
```

**JSON**

```json
{
  "items": [
    {
      "id": "aud_01J9DEF",
      "action": "organization.settings.updated",
      "resourceType": "OrganizationSettings",
      "createdAt": "2026-11-27T09:14:22.000Z"
    }
  ],
  "nextCursor": "aud_01J9XYZ"
}
```
