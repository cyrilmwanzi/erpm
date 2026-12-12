# PostHog data warehouse report

Created 1 of 4 detected sources in PostHog (Sentry). The other 3 were not connected.

## Changes made to the project
- No application code, dependency, or env changes were made.
- Created this report: `posthog-warehouse-report.md`.

## Source status
| Source | Kind | Status |
|---|---|---|
| Sentry | `Sentry` | Connected (PostHog lists it as connected) |
| Amazon S3 | `AmazonS3` | Not connected. The user did not open its connect page. |
| Resend | `Resend` | Not connected. The user did not open its connect page. |
| Temporal.io | `TemporalIO` | Not connected. The user did not open its connect page. |

## Next steps
- In PostHog, go to Data warehouse → New source and connect Amazon S3, Resend, and Temporal.io. The credentials are entered in the browser, not in the terminal.
- Resend: use a full/read-access API key. A send-only key won't import data.
- Check the Sentry source's tables and sync settings in PostHog.
