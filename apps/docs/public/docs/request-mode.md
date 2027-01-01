# Request Mode

> Every HTTP request through the Scace Fastify pipeline receives correlation tracing, strict input validation, and real-time organization entitlement headers.

- Category: API
- Track: api
- HTML URL: https://docs.scace.io/docs/request-mode
- Markdown URL: https://docs.scace.io/docs/request-mode.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Request & Response Headers

| Header | Direction | Behavior |
| --- | --- | --- |
| Authorization | Request | Bearer <session_token \| pat \| oauth_access_token> |
| X-Organization-Id | Request | Selects active organization context for multi-org PATs or overrides session org |
| X-Request-Id | Both | Propagated or auto-generated UUID for end-to-end log and Sentry correlation |
| X-Scace-Billing-Status | Response | Current organization entitlement state (TRIALING, ACTIVE, GRACE_PERIOD, LOCKED) |
| X-Scace-Plan-Code | Response | Active subscription plan code (e.g., STARTER, GROWTH, ENTERPRISE) |
| X-Scace-Grace-Ends-At | Response | Present when an organization is inside its post-trial or past-due grace window |

## Billing Lockout & Recovery Exemptions

OrganizationGuard enforces subscription status system-wide. During GRACE_PERIOD, all API calls succeed with warning headers. Once locked out, operational routes return HTTP 402 Payment Required while billing recovery endpoints decorated with @AllowWhenBillingLocked() remain accessible so owners can settle invoices via M-Pesa.
