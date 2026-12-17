# Global Temporal Organization Workflows Guide

Scace integrates **Temporal** (`@temporalio/client` + `@temporalio/worker`) globally across `apps/api` to orchestrate durable background schedulers, multi-step business lifecycles, billing/onboarding automation, and workforce/CRM workflows for every organization.

A single global Temporal cluster connection (self-hosted gRPC or Temporal Cloud) serves all tenant organizations with strict `organizationId` isolation, per-organization workflow policies (`OrganizationWorkflowPolicy`), Temporal Schedules, execution logs (`OrganizationWorkflowRun`), and automatic graceful fallback when Temporal is disabled or temporarily unreachable.

---

## 1. Architecture Overview

- **`TemporalModule` (`@Global()`)** — Manages the global Temporal gRPC client connection (`TemporalConnectionService`), programmatic workflow triggers/signals/schedules (`TemporalService`), and REST API (`WorkflowsController` under `/api/v1/workflows`).
- **`TemporalWorkerModule` & Standalone Worker** — Registers `TemporalActivitiesService` (executing domain services inside `OrganizationContext.runWithMetadata`) and runs Temporal Workers either:
  - **Embedded inside `apps/api`** (`TEMPORAL_EMBEDDED_WORKER_ENABLED=true`)
  - **Dedicated standalone worker process** (`bun --filter @scace/api worker` or `bun run worker:dev`) for horizontal worker scaling with `TEMPORAL_EMBEDDED_WORKER_ENABLED=false` on API replicas.
- **Deterministic Workflow Bundle** — `apps/api` pre-bundles `src/temporal/workflows/index.ts` into `dist/temporal/workflow-bundle.js` via `bundleWorkflowCode` during `bun --filter @scace/api build`.

---

## 2. Environment Configuration (Self-Hosted & Temporal Cloud)

Configure the global Temporal instance on `apps/api` using these server environment variables:

| Variable | Default / Example | Purpose |
| --- | --- | --- |
| `TEMPORAL_ENABLED` | `false` / `true` | Enables the global Temporal client and worker. |
| `TEMPORAL_ADDRESS` | `localhost:7233` or `us-west-2.aws.api.temporal.io:7233` | Temporal gRPC frontend endpoint. |
| `TEMPORAL_NAMESPACE` | `default` or `scace-prod.a1b2c` | Global Temporal namespace. |
| `TEMPORAL_TASK_QUEUE` | `scace-org-workflows` | Shared task queue polled by embedded and standalone workers. |
| `TEMPORAL_TLS_ENABLED` | `false` / `true` | Enables TLS for self-hosted clusters (auto-enabled when API key or client cert is provided). |
| `TEMPORAL_API_KEY` | `tc_live_...` | Temporal Cloud API Key authentication (`tls: true` automatically enabled). |
| `TEMPORAL_CLIENT_CERT_PEM` / `PATH` | Inline PEM or path | Client certificate for Temporal Cloud mTLS or strict self-hosted mTLS. |
| `TEMPORAL_CLIENT_KEY_PEM` / `PATH` | Inline PEM or path | Client private key (must accompany `TEMPORAL_CLIENT_CERT_*`). |
| `TEMPORAL_ROOT_CA_PEM` / `PATH` | Inline PEM or path | Custom server CA bundle for self-hosted TLS/mTLS. |
| `TEMPORAL_SERVER_NAME_OVERRIDE` | `scace.a1b2c.tmprl.cloud` | TLS SNI / server name override if proxied. |
| `TEMPORAL_EMBEDDED_WORKER_ENABLED` | `true` | Set `false` on API containers when running standalone workers. |
| `TEMPORAL_MAX_CONCURRENT_ACTIVITIES` | `20` | Worker max concurrent activity task executions. |
| `TEMPORAL_MAX_CONCURRENT_WORKFLOW_TASKS` | `20` | Worker max concurrent workflow task executions. |

### Local Self-Hosted Temporal via Docker Compose

`docker-compose.yml` includes a `temporal` profile (`temporalio/auto-setup` on `7233` + Temporal Web UI on `8233`):

```bash
docker compose --profile temporal up -d temporal temporal-ui
TEMPORAL_ENABLED=true TEMPORAL_ADDRESS=localhost:7233 bun --filter @scace/api dev
```

Or run a dedicated worker separately:

```bash
TEMPORAL_ENABLED=true TEMPORAL_ADDRESS=localhost:7233 bun run worker:dev
```

---

## 3. Organization Workflows Catalog

Every workflow execution uses a tenant-prefixed deterministic workflow ID (`org:<organizationId>:<WORKFLOW_TYPE>:<entityRef>`):

### Scheduler Workflows (Migrated from `setInterval` ticks)

When Temporal is active (`temporalService.isTemporalActive() === true`), `ExpiryService`, `ReportsService`, and `CommunicationOutboxService` automatically skip their legacy in-process `setInterval` ticks and run via per-organization Temporal Schedules:

1. **`EXPIRY_SCAN` (`expiryScanWorkflow`)** — Runs `ExpiryService.runScanForOrganization` and escalates unresolved critical/expired stock lots.
2. **`SCHEDULED_REPORTS` (`scheduledReportWorkflow`)** — Runs `ReportsService.runDueSchedulesForOrganization`, generates CSV/JSON/PDF artifacts, and queues outbox notifications.
3. **`COMMUNICATION_OUTBOX` (`communicationOutboxWorkflow`)** — Dispatches queued email & HMAC webhook `CommunicationOutboxEvent` deliveries cleanly.

### Programmatic Domain Lifecycles (Triggers, Timers & Signals)

4. **`ORDER_FULFILLMENT` (`orderFulfillmentWorkflow`)** — Started automatically on `OrdersService.posCheckout` and `OrdersService.confirmB2bOrder`. Monitors payment SLA timers (`paymentSlaHours`) and fulfillment SLA timers (`fulfillmentSlaHours`). Signaled automatically by `InvoicesPaymentsService.recordCashPayment` (`orderPaymentConfirmed`) and `FulfillmentsService.transitionStatus` / `recordProofOfDelivery` (`fulfillmentUpdated`).
5. **`PROCUREMENT_LIFECYCLE` (`procurementLifecycleWorkflow`)** — Started automatically on `PurchaseOrdersService.submitPurchaseOrder`. Tracks `expectedAt` delivery deadlines and is signaled by `PurchaseOrdersService.receiveGoods` (`goodsReceived`).
6. **`PRODUCTION_BATCH` (`productionBatchWorkflow`)** — Started automatically on `ProductionService.releaseBatch`. Signaled by `ProductionExecutionService.completeOperation` (`operationCompleted`) and `ProductionService.completeBatch` (`batchCompleted`).
7. **`ORGANIZATION_ONBOARDING` (`organizationOnboardingWorkflow`)** — Started automatically when Better Auth `afterCreateOrganization` fires. Provisions workspace settings + default Temporal schedules and sends setup milestone reminders if incomplete after 24h.
8. **`BILLING_LIFECYCLE` (`billingLifecycleWorkflow`)** — Runs daily trial/grace checks per schedule and is triggered by `OrgBillingService.createCheckoutInvoice` (`SUBSCRIPTION_WATCH`), receiving `paymentReceived` when M-Pesa checkout settles.
9. **`STAFF_SHIFT_AUTOMATION` (`staffShiftAutomationWorkflow`)** — Triggered on `ShiftSchedulingService.createShift` / `publishShifts` to alert on upcoming and unclaimed open shifts.
10. **`WORK_ITEM_SLA` (`workItemSlaWorkflow`)** — Triggered on `WorkItemsService.createWorkItem` when `dueAt` is set; monitors until `dueAt` or signals `workItemCompleted` when `WorkItemsService.updateWorkItemStatus` reaches `DONE` / `CANCELLED`.
11. **`CRM_SYNC` (`crmSyncWorkflow`)** — Triggered after `CrmWebhookService.ingestWebhook` and configurable on a schedule for CustomerMates catalog synchronization.
12. **`PREORDER_PRODUCTION` (`preorderProductionWorkflow`)** — Started automatically when a `PREORDER` or `CUSTOM` order is placed (`OrdersService.confirmB2bOrder` / `OrderPlanningService.createOrConfirmCustomPreorder`). Evaluates finished stock and BOM raw material stock, notifies organization managers (`owner`, `admin`, `manager`), pauses in `AWAITING_RESTOCK` if raw materials are short until signaled by `materialsRestocked` (from `/restock-resume`, inventory adjustments, transfer receipts, or accepted deliveries), auto-creates `WorkItem` tasks and balanced `StaffShift` assignments, and marks the order & fulfillment `READY` on `productionCompleted`.

---

## 4. Programmatic & API Usage

### Inside NestJS Services (`TemporalService`)

Inject `@Optional() @Inject(TemporalService)` to trigger or signal workflows after database transactions commit without blocking the HTTP request:

```ts
void this.temporalService
  ?.startOrderFulfillmentWorkflow({
    organizationId,
    orderId: order.id,
    orderNumber: order.orderNumber,
    requiresPayment: true,
    triggeredByUserId: tenant.userId,
  })
  .catch(() => undefined);
```

### REST Endpoints (`/api/v1/workflows`) & `@scace/sdk`

All endpoints require an authenticated session/token with an active `X-Organization-Id` context and `workflow` RBAC permissions (`read`, `trigger`, `manage`, `schedule`):

- `GET /api/v1/workflows/status` — Global Temporal connection health (`SELF_HOSTED` / `TEMPORAL_CLOUD` / `DISABLED`)
- `GET /api/v1/workflows/catalog` — Supported workflow types, default intervals, signals, and queries
- `GET /api/v1/workflows/policies` — Effective automation policies & schedules for the active organization
- `PUT /api/v1/workflows/policies/:workflowType` — Configure `isEnabled`, `scheduleEnabled`, `intervalMinutes` / `cronExpression`, `timezone`, and sync to Temporal Schedule
- `POST /api/v1/workflows/policies/:workflowType/pause` | `resume` | `trigger`
- `GET /api/v1/workflows/runs` & `POST /api/v1/workflows/runs` — List or manually launch organization workflows
- `GET /api/v1/workflows/runs/:workflowId` — Inspect persisted run + live Temporal execution state
- `POST /api/v1/workflows/runs/:workflowId/signal` | `cancel` — Send signals or cancel tenant-owned workflow executions
