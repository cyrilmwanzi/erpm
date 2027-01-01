# Object Structure

> Scace API payloads adhere to strict conventions across every resource so financial math, audit trails, and serialization remain predictable across clients.

- Category: API
- Track: api
- HTML URL: https://docs.scace.io/docs/object-structure
- Markdown URL: https://docs.scace.io/docs/object-structure.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Data Representation Rules

- **Minor-Unit Monetary Integers**: Financial totals, unit costs, tax amounts, and balances are stored and exchanged as exact integer minor units (e.g., amountCents: 25000 for 250.00 KES) to prevent floating-point rounding drift.
- **ISO-8601 UTC Timestamps**: All createdAt, updatedAt, expiresAt, and billing window fields serialize as UTC ISO-8601 strings ending in Z.
- **Masked Secrets**: Credential endpoints (M-Pesa Daraja secrets, webhook signing secrets, CRM keys) never return plaintext secrets after write; responses expose only masked tails such as ****4821.

**JSON**

```json
{
  "organization": {
    "id": "org_01J9XYZ",
    "name": "Acme Roasters Ltd",
    "slug": "acme-roasters",
    "createdAt": "2026-11-12T08:30:00.000Z"
  },
  "settings": {
    "defaultCurrency": "KES",
    "timezone": "Africa/Nairobi",
    "fiscalYearStartMonth": 1,
    "storageQuotaBytes": 1073741824
  }
}
```
