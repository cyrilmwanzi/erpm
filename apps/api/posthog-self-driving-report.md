# PostHog Self-driving setup report

## Summary

Session Replay, Error Tracking and Support (Conversations) were switched on for PostHog project 389515. Health checks, error tracking (3 rows) and support signal sources were enabled, four built-in scouts and four custom scouts were put on the troop, and no external tools were connected. Findings should start appearing in the Self-driving inbox within about 30 minutes: https://eu.posthog.com/project/389515/inbox

No files in the repository were modified by this run other than this report.

## AI data processing

Approved (enforced by the wizard before the run).

## GitHub

Connected before the run (the wizard verified it); not changed.

## Products enabled

| Product | Result | Notes |
|---|---|---|
| Session Replay | enabled, but inert | This repo is a NestJS backend (`posthog-node`); nothing here records sessions. Needs `posthog-js` in a web client. |
| Error Tracking | enabled, but inert for PostHog | Server flip is on. The API reports exceptions to Sentry (`@sentry/nestjs`) and sends `api.error.occurred` events, not `$exception`. Exception capture needs SDK changes. |
| Support (Conversations) | enabled | Tickets arrive only once an inbound channel (email / inbox / Slack) is connected in PostHog. |

## Signal sources

| source_product / source_type | Action |
|---|---|
| `signals_scout` / `cross_source_issue` | on by default, no row created |
| `health_checks` / `health_issue` | enabled |
| `error_tracking` / `issue_created`, `issue_reopened`, `issue_spiking` | enabled (all three) |
| `conversations` / `ticket` | enabled (idle until a channel is connected) |
| `logs`, `endpoints` | skipped: no evidence of use (the endpoints probe lacked the `endpoint:read` scope, so it is unknown) |
| `session_replay`, `replay_vision` | no row by design (covered by Replay Vision scanners) |

## Connected tools

Sentry was detected in the codebase and offered, along with GitHub Issues, Linear, Jira and Zendesk. You picked **None of these**, so nothing was connected and no responders were created. Skipped (not used).

## Scout troop

Run budget: `max_runs_per_day` 100, 0 used today, `max_enabled_scouts` 250 (no slot constraint). No announcement banner.

| Scout | State | Why |
|---|---|---|
| `general` | enabled | cross-product correlations and uncovered surfaces |
| `feature-flags` | enabled | API gates routes on feature flags (`FeatureFlagGuard`, `AnalyticsService`) |
| `customer-analytics` | enabled | events are grouped by `organization` (B2B accounts) |
| `product-analytics` | enabled | funnel / retention regressions in saved insights |
| `inbox-validation` (operational) | kept enabled | runs report follow-up checks; outside the troop ceiling |
| `error-tracking`, `session-replay` | disabled | covered by their own routes (native source, Replay Vision scanners) |
| 23 others (AI observability, anomaly detection, APM, billing, conversations, CSP, data pipelines, data warehouse, experiments, insight alerts, logs, MCP tool calls, observability gaps, PR follow-up, replay vision, revenue analytics, skills store, surveys, tasks, unused features, web analytics, web vitals, workflows) | disabled | surfaces not clearly used; turn on from the inbox if you use them |

## Custom scouts

All four proposals were approved and created (enabled, default daily schedule, default emitting posture). Total enabled troop: 4 built-in + 4 custom = 8, plus the operational scout.

| Scout | Watches | Discriminator | Why no built-in covers it |
|---|---|---|---|
| `signals-scout-mpesa-settlement` | `payment.mpesa.stk_initiated` vs `payment.mpesa.settled` | settled/initiated ratio per organization vs its 14-day baseline while initiations hold | revenue-analytics targets payment-SDK revenue, and it is disabled |
| `signals-scout-order-to-cash` | `order.*`, `fulfillment.*`, `invoice.*`, `payment.recorded`, `receipt.refunded` | stage-to-stage conversion and cancel/void/refund share vs baseline while entries hold | product-analytics only reads saved insights; none exist for this flow |
| `signals-scout-production-qc` | `production_batch.*`, `production_qc.inspected` | QC fail share per checkpoint, and released-but-never-completed batches | domain pipeline, no built-in owner |
| `signals-scout-api-error-rate` | `api.request.completed_with_error_status`, `api.error.occurred` | 5xx / auth-failure rate per route and organization vs baseline | partly overlaps the error-tracking source and Sentry, which see thrown exceptions rather than HTTP status trends |

Considered and not proposed: procurement (PO, delivery, vendor bill) flow and the expiry scan job (`inventory.expiry_scan_completed`). Both are watchable, but they were left out to keep the troop selective. They are good candidates if you want more coverage.

If a custom scout is noisy, set `emit: false` on its config in PostHog to switch it to dry-run.

## Replay Vision scanners

**Skipped (deferred).** A scanner is an LLM that watches individual session recordings on a schedule and pushes what it finds to the inbox. Scanners need recordings, and no repo in this monorepo has `posthog-js` (`apps/pos` is a web client but is not instrumented). Scoping a scanner to pages would mean inventing routes, so none were created. No Replay Vision quota was used.

## Follow-ups

- [ ] If you want session replay, add `posthog-js` to the web client(s) (e.g. `apps/pos`) and re-run this setup so Replay Vision scanners get created. Findings arrive at half weight and need corroboration before promotion to a report.
- [ ] Connect an inbound support channel (email / inbox / Slack) in PostHog Support so the `conversations` / `ticket` source has tickets to read.
- [ ] Optional: send exceptions to PostHog Error Tracking (`$exception` events via `posthog-node` `captureException`) so the error-tracking sources have data. Today errors go to Sentry.
- [ ] Optional: connect Sentry (or GitHub Issues / Linear) as a warehouse source from https://eu.posthog.com/project/389515/pipeline/new/source if you want those records in the inbox. Note this reads everything open in the tool and auto-opens draft PRs for what it judges fixable.
- [ ] Re-authorize the PostHog MCP connection with the `endpoint:read` scope if you use Endpoints, then enable the `endpoints` sources.
- [ ] The project profile was not built yet at run time (404), so scout picks came from repo evidence. Re-run later to rank by real usage.
- [ ] Re-enable any disabled scout (for example `logs`, `surveys`, `revenue-analytics`) if you use that surface.

## What happens next

The scout coordinator picks up the fresh configs within about 30 minutes. Scout runs draw from the project's daily budget (100 runs a day by default during early access). Findings cluster into reports in the inbox, and immediately actionable ones can start coding tasks. This work is billed to your PostHog organization, and the organization's Self-driving billing limit caps it. See https://eu.posthog.com/organization/billing.
