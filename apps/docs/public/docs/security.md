# Isolation & Encryption

> Scace enforces multi-organization boundaries and secret hygiene at the database extension, storage, cryptographic, and network egress layers.

- Category: Security & Authentication
- Track: api
- HTML URL: https://docs.scace.io/docs/security
- Markdown URL: https://docs.scace.io/docs/security.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Verified Safeguards

- **Prisma Organization Extension**: All 90 organization-scoped models inject organizationId into reads, creates, updates, and deletes via AsyncLocalStorage while stripping client-supplied organizationId overrides.
- **Dedicated AES-256-GCM Key Domains**: Separate HKDF-derived encryption keys isolate SSO client secrets, M-Pesa Daraja credentials, Communication webhook secrets, CRM tokens, and platform billing secrets.
- **SSRF Network Guards**: All outbound SSO metadata fetches, CRM syncs, and Communication webhooks resolve DNS and block loopback, private RFC1918, and cloud metadata IPs.
