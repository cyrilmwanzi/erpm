# Stock Expiry & FEFO

> Perishable inventory and batch-tracked goods are protected by automated FEFO lot allocation, configurable warning/critical expiry windows, scheduled daily scanning, auto-quarantine holds, and write-off accounting.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/inventory-expiry
- Markdown URL: https://docs.scace.io/docs/inventory-expiry.md
- Full Docs Index: https://docs.scace.io/llms.txt

## FEFO Enforcement Modes

- **BLOCK_EXPIRED**: Prevents expired stock lots from being allocated during order fulfillment, POS checkout, or inter-location transfers while sorting eligible lots earliest-expiry-first.
- **WARN_ONLY**: Allows operations to proceed while flagging near-expiry lots and recording expiry alert events.
- **Auto-Quarantine & Write-Off**: When autoQuarantineExpired is enabled, expired on-hand quantities move automatically to quarantinedQty during daily scans until inspected, extended, or written off with loss calculation.

## Triggering a Policy Update & Scan

**TYPESCRIPT SDK**

```typescript
await sdk.expiry.updatePolicy({
  warningDays: 30,
  criticalDays: 7,
  enforcementMode: "BLOCK_EXPIRED",
  autoQuarantineExpired: true,
  isScannerActive: true,
});

const scanSummary = await sdk.expiry.runScan();
console.log(scanSummary.expiredLotsCount, scanSummary.autoQuarantinedQty);
```
