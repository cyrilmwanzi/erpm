# Temporal Workflows

> Scace connects globally to one Temporal cluster (self-hosted gRPC or Temporal Cloud via API key/mTLS) and handles all organization workflow automation programmatically with per-organization policies, schedules, and graceful offline fallback.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/temporal-workflows
- Markdown URL: https://docs.scace.io/docs/temporal-workflows.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Global Connection & Worker Topology

Configure TEMPORAL_ENABLED=true, TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, and TEMPORAL_TASK_QUEUE on apps/api. Authentication supports both self-hosted gRPC (plain or mTLS via TEMPORAL_CLIENT_CERT_* / TEMPORAL_CLIENT_KEY_* / TEMPORAL_ROOT_CA_*) and Temporal Cloud via TEMPORAL_API_KEY.

Workers run embedded inside apps/api by default (TEMPORAL_EMBEDDED_WORKER_ENABLED=true) or as dedicated horizontal worker processes via bun --filter @scace/api worker.

## Automated Organization Workflows

| Workflow Type | Category | Trigger & Behavior |
| --- | --- | --- |
| EXPIRY_SCAN | Scheduler | Replaces interval scanner when Temporal is active; runs stock expiry scans and escalates critical lots. |
| SCHEDULED_REPORTS | Scheduler | Runs due CSV/JSON/PDF report schedules and emits CommunicationOutbox notifications. |
| COMMUNICATION_OUTBOX | Scheduler | Dispatches queued email and HMAC webhook outbox deliveries with durable retry backoff. |
| ORDER_FULFILLMENT | Commerce Ops | Started on POS checkout & B2B order confirmation; awaits paymentConfirmed & fulfillmentUpdated signals. |
| PROCUREMENT_LIFECYCLE | Commerce Ops | Started on PO submission; tracks expected delivery timers and goodsReceived signals. |
| PRODUCTION_BATCH | Commerce Ops | Started on batch release; tracks operationCompleted and batchCompleted signals with SLA escalation. |
| ORGANIZATION_ONBOARDING | Tenant Lifecycle | Started on organization creation; provisions settings, default Temporal schedules, and reminders. |
| BILLING_LIFECYCLE | Tenant Lifecycle | Daily entitlement & grace sweep plus real-time SUBSCRIPTION_WATCH for checkout payments. |
| STAFF_SHIFT_AUTOMATION | Workforce & CRM | Checks upcoming/unfilled open shifts on publish or recurring schedule. |
| WORK_ITEM_SLA | Workforce & CRM | Monitors dueAt SLA timers on created work items until DONE / CANCELLED. |
| CRM_SYNC | Workforce & CRM | Retries CRM webhook deliveries and synchronizes catalogs to CustomerMates. |
| PREORDER_PRODUCTION | Commerce Ops | Notifies managers on pre-orders, pauses on raw material shortfalls until restocked, schedules balanced staff shifts & WorkItems, and marks orders READY. |

## Managing Organization Schedules & Runs via @scace/sdk

**TYPESCRIPT SDK**

```typescript
// Configure recurring Temporal schedule for an organization
await sdk.workflows.upsertPolicy("EXPIRY_SCAN", {
  isEnabled: true,
  scheduleEnabled: true,
  intervalMinutes: 30,
  timezone: "Africa/Nairobi",
});

// Trigger an ad-hoc workflow or monitor runs
await sdk.workflows.triggerPolicy("SCHEDULED_REPORTS");
const { items } = await sdk.workflows.listRuns({ workflowType: "ORDER_FULFILLMENT" });
```
