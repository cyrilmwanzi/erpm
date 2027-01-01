# M-Pesa Daraja Setup

> Organization administrators configure Safaricom Daraja credentials (consumer key/secret, STK passkey, PayBill or Till shortcode) encrypted at rest with AES-256-GCM using dedicated key separation.

- Category: Payment
- Track: api
- HTML URL: https://docs.scace.io/docs/mpesa-daraja
- Markdown URL: https://docs.scace.io/docs/mpesa-daraja.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Callback Hardening & Org Isolation

- **Per-Organization Callback Token**: Each MpesaConfiguration generates a high-entropy callbackToken (hashed with SHA-256) and embeds an organization-scoped txToken on callback URLs so callbacks cannot cross organization boundaries.
- **Optional CIDR IP Allowlist**: Admins may restrict incoming Daraja STK and C2B webhooks to explicit Safaricom IPv4/CIDR blocks.
- **Idempotent Ledger Settlement**: Duplicate Daraja callbacks or concurrent STK status queries are safely deduplicated via M-Pesa CheckoutRequestID / TransID checks before creating CustomerPayment and PaymentReceipt records.
