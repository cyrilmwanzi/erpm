# Test Mode

> Scace includes built-in local simulation modes so teams can test M-Pesa STK Push, C2B PayBill/Till settlements, subscription billing, and webhook delivery without live carrier credentials or external database infrastructure.

- Category: API
- Track: api
- HTML URL: https://docs.scace.io/docs/test-mode
- Markdown URL: https://docs.scace.io/docs/test-mode.md
- Full Docs Index: https://docs.scace.io/llms.txt

## M-Pesa Local Simulator

Both organization M-Pesa configurations and platform-level subscription M-Pesa settings support an explicit LOCAL_SIMULATOR environment alongside SANDBOX and PRODUCTION.

- **LOCAL_SIMULATOR**: Generates deterministic CheckoutRequestIDs and allows authorized admins to trigger simulated STK/C2B callbacks directly via the simulate endpoint for end-to-end POS and billing verification.
- **SANDBOX**: Connects to Safaricom Daraja sandbox endpoints using encrypted organization or platform credentials and verifies incoming callbacks with per-org tokens and optional IP allowlists.
- **PRODUCTION**: Enforces HTTPS public callback URLs, Daraja OAuth token caching, and strict cryptographic callback token verification.

**JSON**

```json
{
  "environment": "LOCAL_SIMULATOR",
  "shortcode": "174379",
  "shortcodeType": "PAYBILL",
  "resultCode": 0,
  "mpesaReceiptNumber": "SIM9K42XYZ"
}
```

## Database Mock Fallback for Unit Suites

When DATABASE_URL is unreachable during automated unit tests, @scace/db transparently falls back to an in-memory Prisma client mock so utility and contract test suites remain deterministic offline.
