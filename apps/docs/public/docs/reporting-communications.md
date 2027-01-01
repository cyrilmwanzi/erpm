# Reporting & Outbox

> Scace provides live multi-domain operational reports, artifact storage in RustFS, scheduled UTC report dispatches, and a resilient Communication Outbox with rule-based cooldowns.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/reporting-communications
- Markdown URL: https://docs.scace.io/docs/reporting-communications.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Operational Report Domains

| Domain | Metrics & Rows Included | Export Formats |
| --- | --- | --- |
| INVENTORY_EXPIRY | Stock balances, valuation, expiry bucket classification, write-off losses | JSON · CSV · PDF |
| SALES_MPESA | Orders, sales invoices, POS receipts, M-Pesa STK & C2B settlement totals | JSON · CSV · PDF |
| PROCUREMENT_CLAIMS | Purchase orders, goods receipts, accounts payable bills, open supplier claims | JSON · CSV · PDF |
| PRODUCTION_COSTING | Manufacturing batches, yield percentages, BOM consumption, unit cost variances | JSON · CSV · PDF |

## Export Safety & Outbox Dispatch

CSV exports neutralize spreadsheet formula injection (=, +, -, @ prefixes). Scheduled and on-demand dispatches store artifacts in organization-isolated buckets and emit structured CommunicationOutboxEvents for email and HMAC webhook consumers.

## Organization-Wide & Per-Branch Sales Analytics

Fetch live aggregated sales totals and M-Pesa, Cash, and Card channel splits across the entire organization or filtered to a specific branch via GET /api/v1/orders/sales-summary?period=today|7d|30d. Period windows use the organization's configured timezone and automatically exclude DRAFT and CANCELLED orders from active revenue.

**TYPESCRIPT SDK**

```typescript
const summary = await sdk.orders.getSalesSummary({
  period: "7d",
});

console.log(
  summary.organizationTotals.totalSalesCents,
  summary.organizationTotals.channelSplit.mpesaCents,
  summary.branches.map((b) => `${b.code}: ${b.totalSalesCents}`),
);
```
