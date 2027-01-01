# Error Envelope & Codes

> Every error response from Scace API uses a consistent envelope with correlation metadata so client integrations and @scace/sdk can handle failures deterministically.

- Category: Error Codes
- Track: api
- HTML URL: https://docs.scace.io/docs/error-codes
- Markdown URL: https://docs.scace.io/docs/error-codes.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Standard Error Envelope

**JSON**

```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "code": "FORBIDDEN",
  "message": "Insufficient organization permissions or token scope for the requested action.",
  "requestId": "c783a3c4-6f78-4f1f-b398-981c234bf970",
  "sentryEventId": null,
  "timestamp": "2026-11-27T10:51:30.008Z",
  "path": "/api/v1/organizations/settings"
}
```

## HTTP Status Reference

| Status | Code | Typical Cause & Resolution |
| --- | --- | --- |
| 400 | BAD_REQUEST | Zod validation failed; inspect issues[] array on response |
| 401 | UNAUTHORIZED | Missing, expired, or revoked session/PAT/OAuth token |
| 402 | PAYMENT_REQUIRED | Organization trial/subscription is locked; settle invoice via /api/v1/billing/* |
| 403 | FORBIDDEN | Unverified email, missing X-Organization-Id, or insufficient role/token scope |
| 404 | NOT_FOUND | Resource ID does not exist in the active organization scope |
| 409 | CONFLICT | Optimistic lock mismatch, duplicate SKU/slug, or invalid state transition |
| 413 | PAYLOAD_TOO_LARGE | Upload or webhook body exceeded configured size limits |
