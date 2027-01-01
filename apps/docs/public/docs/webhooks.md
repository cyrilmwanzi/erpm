# Webhooks

> Webhooks provide a reliable way for Scace to push signed HTTP POST notifications whenever operational events occur—such as stock expiry alerts, scheduled reports completing, or M-Pesa payments settling—instead of polling.

- Category: API
- Track: api
- HTML URL: https://docs.scace.io/docs/webhooks
- Markdown URL: https://docs.scace.io/docs/webhooks.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Configuring Outbound Webhooks

To configure outbound webhook endpoints for your organization via the Communications module, follow these steps:

- **Provide Webhook URL**: Register a publicly reachable HTTPS endpoint under /api/v1/communications/webhooks. Scace validates DNS resolution and blocks loopback, link-local, and private RFC1918 ranges against SSRF.
- **Select Event Triggers**: Subscribe to STOCK_EXPIRING_WARNING, STOCK_EXPIRING_CRITICAL, STOCK_EXPIRED, STOCK_EXPIRY_WRITEOFF, ON_DEMAND_REPORT_DISPATCH, or SCHEDULED_REPORT_READY, and attach AlertRules with cooldown windows.
- **Verify HMAC Signatures**: Each delivery includes an X-Scace-Signature header formatted as t=<unix_seconds>,v1=<hmac_sha256_hex> computed over `${timestamp}.${rawBody}` using your encrypted signing secret (whsec_*).

## Webhook Payload

The outbound Communication Outbox delivers a structured JSON envelope containing the event metadata, organization ID, severity, and domain payload. Below is an example of an expiry or settlement webhook payload:

**JSON**

```json
{
  "eventId": "out_01J9WRK92",
  "organizationId": "org_01J9XYZ",
  "eventType": "STOCK_EXPIRED",
  "severity": "CRITICAL",
  "subject": "Expired Stock Detected: Whole Milk 1L (LOT-EXP-01)",
  "payload": {
    "itemId": "item_milk_1l",
    "lotNumber": "LOT-EXP-01",
    "expiredQty": 5,
    "autoQuarantined": true
  },
  "timestamp": "2026-11-27T06:00:00.000Z"
}
```

## Signature Verification Example

**TYPESCRIPT**

```typescript
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyScaceWebhook(
  rawBody: string,
  signatureHeader: string,
  signingSecret: string,
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => kv.split("=")),
  );
  const expected = createHmac("sha256", signingSecret)
    .update(`${parts.t}.${rawBody}`)
    .digest("hex");
  return timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));
}
```
