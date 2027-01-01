# Billing & Free Trials

> New organizations automatically start a configurable free trial. Past-due or expired trials enter a grace period before transitioning to system-wide lockout, with M-Pesa self-service recovery and full system-admin governance.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/billing-governance
- Markdown URL: https://docs.scace.io/docs/billing-governance.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Subscription Lifecycle

- **TRIALING**: Provisioned automatically on organization creation for BILLING_DEFAULT_TRIAL_DAYS with full plan features and quota limits.
- **GRACE_PERIOD**: Triggered when a trial or paid period expires without settlement. Requests continue with X-Scace-Billing-Status: GRACE_PERIOD headers.
- **LOCKED (HTTP 402)**: Once the grace period ends, operational endpoints return HTTP 402 until an invoice is settled via M-Pesa or a system admin applies an override or trial extension.
