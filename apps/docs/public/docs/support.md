# Troubleshooting & Limits

> Use X-Request-Id headers and organization audit logs to trace authorization, validation, or billing rejections quickly.

- Category: Support
- Track: api
- HTML URL: https://docs.scace.io/docs/support
- Markdown URL: https://docs.scace.io/docs/support.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Quick Diagnostic Checklist

- Verify /api/v1/health reports up for postgres, redis, and rustfs.
- Confirm X-Organization-Id matches an organization where the authenticated user holds an active membership.
- Inspect X-Scace-Billing-Status on responses if mutations unexpectedly return HTTP 402.
- Include the response requestId when escalating issues to platform administrators.
