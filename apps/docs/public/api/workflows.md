# Workflows API Reference

> Scace REST API namespace `sdk.workflows` (API Reference) — 22 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.workflows`
- HTML URL: https://docs.scace.io/api/workflows
- Markdown URL: https://docs.scace.io/api/workflows.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/workflows/status` | `sdk.workflows.getStatus` | organization |
| GET | `/api/v1/workflows/catalog` | `sdk.workflows.listCatalog` | organization |
| GET | `/api/v1/workflows/bundles` | `sdk.workflows.listBundles` | organization |
| GET | `/api/v1/workflows/overview` | `sdk.workflows.getOverview` | organization |
| GET | `/api/v1/workflows/metrics` | `sdk.workflows.getMetrics` | organization |
| POST | `/api/v1/workflows/provision` | `sdk.workflows.provisionWorkflows` | organization |
| GET | `/api/v1/workflows/policies` | `sdk.workflows.listPolicies` | organization |
| PUT | `/api/v1/workflows/policies/:workflowType` | `sdk.workflows.upsertPolicy` | organization |
| POST | `/api/v1/workflows/policies/:workflowType/reset` | `sdk.workflows.resetPolicy` | organization |
| POST | `/api/v1/workflows/policies/:workflowType/pause` | `sdk.workflows.pauseSchedule` | organization |
| POST | `/api/v1/workflows/policies/:workflowType/resume` | `sdk.workflows.resumeSchedule` | organization |
| POST | `/api/v1/workflows/policies/:workflowType/trigger` | `sdk.workflows.triggerPolicy` | organization |
| GET | `/api/v1/workflows/custom` | `sdk.workflows.listCustomWorkflows` | organization |
| POST | `/api/v1/workflows/custom` | `sdk.workflows.createCustomWorkflow` | organization |
| PUT | `/api/v1/workflows/custom/:customWorkflowId` | `sdk.workflows.updateCustomWorkflow` | organization |
| DELETE | `/api/v1/workflows/custom/:customWorkflowId` | `sdk.workflows.deleteCustomWorkflow` | organization |
| POST | `/api/v1/workflows/custom/:customWorkflowId/trigger` | `sdk.workflows.triggerCustomWorkflow` | organization |
| GET | `/api/v1/workflows/runs` | `sdk.workflows.listRuns` | organization |
| POST | `/api/v1/workflows/runs` | `sdk.workflows.startWorkflow` | organization |
| GET | `/api/v1/workflows/runs/:workflowId` | `sdk.workflows.getRun` | organization |
| POST | `/api/v1/workflows/runs/:workflowId/signal` | `sdk.workflows.signalWorkflow` | organization |
| POST | `/api/v1/workflows/runs/:workflowId/cancel` | `sdk.workflows.cancelWorkflow` | organization |

## GET /api/v1/workflows/status

### Get Status

- SDK Method: `sdk.workflows.getStatus`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `enabled` | `boolean` | yes | - |
| `connected` | `boolean` | yes | - |
| `mode` | `"DISABLED" \| "SELF_HOSTED" \| "TEMPORAL_CLOUD"` | yes | enum: DISABLED, SELF_HOSTED, TEMPORAL_CLOUD |
| `address` | `string` | yes | nullable |
| `namespace` | `string` | yes | - |
| `taskQueue` | `string` | yes | - |
| `tlsEnabled` | `boolean` | yes | - |
| `authMode` | `"API_KEY" \| "API_KEY_AND_MTLS" \| "MTLS" \| "NONE"` | yes | enum: API_KEY, API_KEY_AND_MTLS, MTLS, NONE |
| `embeddedWorkerEnabled` | `boolean` | yes | - |
| `lastError` | `string` | yes | nullable |
| `lastConnectedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.getStatus();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/status" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/workflows/catalog

### List Catalog

- SDK Method: `sdk.workflows.listCatalog`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORD...` | yes | - |
| `items.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `items.workflowName` | `string` | yes | - |
| `items.title` | `string` | yes | - |
| `items.category` | `"COMMERCE_OPS" \| "SCHEDULER" \| "TENANT_BILLING" \| "WORKFORCE_CRM"` | yes | enum: COMMERCE_OPS, SCHEDULER, TENANT_BILLING, WORKFORCE_CRM |
| `items.description` | `string` | yes | - |
| `items.triggerMode` | `"EVENT_DRIVEN" \| "HYBRID" \| "SCHEDULED"` | yes | enum: EVENT_DRIVEN, HYBRID, SCHEDULED |
| `items.recommendedBundle` | `"COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"` | yes | enum: COMMERCE, FULL_ENTERPRISE, STARTER, WORKFORCE |
| `items.supportsSchedule` | `boolean` | yes | - |
| `items.defaultScheduleEnabled` | `boolean` | yes | - |
| `items.defaultIntervalMinutes` | `number` | yes | nullable |
| `items.defaultCronExpression` | `string` | yes | nullable |
| `items.defaultDedupeWindowSeconds` | `number` | yes | - |
| `items.defaultConfig` | `Record<string, unknown>` | yes | - |
| `items.configFields` | `({ key: string; label: string; description: string; type: "boolean" \| "number" \| "roles" \| "select" \| "string"; defaultValue: Exclude<Jso...` | yes | - |
| `items.configFields.key` | `string` | yes | - |
| `items.configFields.label` | `string` | yes | - |
| `items.configFields.description` | `string` | yes | - |
| `items.configFields.type` | `"boolean" \| "number" \| "roles" \| "select" \| "string"` | yes | enum: boolean, number, roles, select, string |
| `items.configFields.defaultValue` | `Exclude<JsonValue, null>` | yes | - |
| `items.configFields.min` | `number` | no | - |
| `items.configFields.max` | `number` | no | - |
| `items.configFields.unit` | `string` | no | - |
| `items.configFields.options` | `JsonValue[]` | no | - |
| `items.stages` | `({ key: string; title: string; description: string; kind: "ACTION" \| "ESCALATION" \| "TRIGGER" \| "VALIDATION" \| "WAIT"; })[]` | yes | - |
| `items.stages.key` | `string` | yes | - |
| `items.stages.title` | `string` | yes | - |
| `items.stages.description` | `string` | yes | - |
| `items.stages.kind` | `"ACTION" \| "ESCALATION" \| "TRIGGER" \| "VALIDATION" \| "WAIT"` | yes | enum: ACTION, ESCALATION, TRIGGER, VALIDATION, WAIT |
| `items.signals` | `string[]` | yes | - |
| `items.queries` | `string[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.listCatalog();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/catalog" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/workflows/bundles

### List Bundles

- SDK Method: `sdk.workflows.listBundles`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ code: "COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"; name: string; description: string; workflowTypes: ("APPROVAL_ESCALATIO...` | yes | - |
| `items.code` | `"COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"` | yes | enum: COMMERCE, FULL_ENTERPRISE, STARTER, WORKFORCE |
| `items.name` | `string` | yes | - |
| `items.description` | `string` | yes | - |
| `items.workflowTypes` | `("APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" ...` | yes | - |
| `items.enableSchedules` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.listBundles();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/bundles" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/workflows/overview

### Get Overview

- SDK Method: `sdk.workflows.getOverview`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `{ enabled: boolean; connected: boolean; mode: "DISABLED" \| "SELF_HOSTED" \| "TEMPORAL_CLOUD"; address: null \| string; namespace: string; t...` | yes | - |
| `status.enabled` | `boolean` | yes | - |
| `status.connected` | `boolean` | yes | - |
| `status.mode` | `"DISABLED" \| "SELF_HOSTED" \| "TEMPORAL_CLOUD"` | yes | enum: DISABLED, SELF_HOSTED, TEMPORAL_CLOUD |
| `status.address` | `string` | yes | nullable |
| `status.namespace` | `string` | yes | - |
| `status.taskQueue` | `string` | yes | - |
| `status.tlsEnabled` | `boolean` | yes | - |
| `status.authMode` | `"API_KEY" \| "API_KEY_AND_MTLS" \| "MTLS" \| "NONE"` | yes | enum: API_KEY, API_KEY_AND_MTLS, MTLS, NONE |
| `status.embeddedWorkerEnabled` | `boolean` | yes | - |
| `status.lastError` | `string` | yes | nullable |
| `status.lastConnectedAt` | `string` | yes | nullable |
| `bundles` | `({ code: "COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"; name: string; description: string; workflowTypes: ("APPROVAL_ESCALATIO...` | yes | - |
| `bundles.code` | `"COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"` | yes | enum: COMMERCE, FULL_ENTERPRISE, STARTER, WORKFORCE |
| `bundles.name` | `string` | yes | - |
| `bundles.description` | `string` | yes | - |
| `bundles.workflowTypes` | `("APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" ...` | yes | - |
| `bundles.enableSchedules` | `boolean` | yes | - |
| `policies` | `({ workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORD...` | yes | - |
| `policies.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `policies.workflowName` | `string` | yes | - |
| `policies.title` | `string` | yes | - |
| `policies.category` | `"COMMERCE_OPS" \| "SCHEDULER" \| "TENANT_BILLING" \| "WORKFORCE_CRM"` | yes | enum: COMMERCE_OPS, SCHEDULER, TENANT_BILLING, WORKFORCE_CRM |
| `policies.description` | `string` | yes | - |
| `policies.triggerMode` | `"EVENT_DRIVEN" \| "HYBRID" \| "SCHEDULED"` | yes | enum: EVENT_DRIVEN, HYBRID, SCHEDULED |
| `policies.recommendedBundle` | `"COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"` | yes | enum: COMMERCE, FULL_ENTERPRISE, STARTER, WORKFORCE |
| `policies.supportsSchedule` | `boolean` | yes | - |
| `policies.defaultScheduleEnabled` | `boolean` | yes | - |
| `policies.defaultIntervalMinutes` | `number` | yes | nullable |
| `policies.defaultCronExpression` | `string` | yes | nullable |
| `policies.defaultDedupeWindowSeconds` | `number` | yes | - |
| `policies.defaultConfig` | `Record<string, unknown>` | yes | - |
| `policies.effectiveConfig` | `Record<string, unknown>` | yes | - |
| `policies.configFields` | `({ key: string; label: string; description: string; type: "boolean" \| "number" \| "roles" \| "select" \| "string"; defaultValue: Exclude<Jso...` | yes | - |
| `policies.configFields.key` | `string` | yes | - |
| `policies.configFields.label` | `string` | yes | - |
| `policies.configFields.description` | `string` | yes | - |
| `policies.configFields.type` | `"boolean" \| "number" \| "roles" \| "select" \| "string"` | yes | enum: boolean, number, roles, select, string |
| `policies.configFields.defaultValue` | `Exclude<JsonValue, null>` | yes | - |
| `policies.configFields.min` | `number` | no | - |
| `policies.configFields.max` | `number` | no | - |
| `policies.configFields.unit` | `string` | no | - |
| `policies.configFields.options` | `JsonValue[]` | no | - |
| `policies.stages` | `({ key: string; title: string; description: string; kind: "ACTION" \| "ESCALATION" \| "TRIGGER" \| "VALIDATION" \| "WAIT"; })[]` | yes | - |
| `policies.stages.key` | `string` | yes | - |
| `policies.stages.title` | `string` | yes | - |
| `policies.stages.description` | `string` | yes | - |
| `policies.stages.kind` | `"ACTION" \| "ESCALATION" \| "TRIGGER" \| "VALIDATION" \| "WAIT"` | yes | enum: ACTION, ESCALATION, TRIGGER, VALIDATION, WAIT |
| `policies.signals` | `string[]` | yes | - |
| `policies.queries` | `string[]` | yes | - |
| `policies.isEnabled` | `boolean` | yes | - |
| `policies.scheduleEnabled` | `boolean` | yes | - |
| `policies.temporalScheduleId` | `string` | yes | nullable |
| `policies.cronExpression` | `string` | yes | nullable |
| `policies.intervalMinutes` | `number` | yes | nullable |
| `policies.timezone` | `string` | yes | - |
| `policies.config` | `Record<string, unknown>` | yes | nullable |
| `policies.lastTriggeredAt` | `string` | yes | nullable |
| `policies.lastCompletedAt` | `string` | yes | nullable |
| `policies.lastStatus` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | nullable; enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `policies.lastError` | `string` | yes | nullable |
| `policies.persisted` | `boolean` | yes | - |
| `customWorkflows` | `({ id: string; organizationId: string; code: string; name: string; description: null \| string; category: string; isEnabled: boolean; trig...` | yes | - |
| `customWorkflows.id` | `string` | yes | - |
| `customWorkflows.organizationId` | `string` | yes | - |
| `customWorkflows.code` | `string` | yes | - |
| `customWorkflows.name` | `string` | yes | - |
| `customWorkflows.description` | `string` | yes | nullable |
| `customWorkflows.category` | `string` | yes | - |
| `customWorkflows.isEnabled` | `boolean` | yes | - |
| `customWorkflows.triggerType` | `string` | yes | - |
| `customWorkflows.scheduleEnabled` | `boolean` | yes | - |
| `customWorkflows.cronExpression` | `string` | yes | nullable |
| `customWorkflows.intervalMinutes` | `number` | yes | nullable |
| `customWorkflows.timezone` | `string` | yes | - |
| `customWorkflows.temporalScheduleId` | `string` | yes | nullable |
| `customWorkflows.conditions` | `Record<string, unknown>` | yes | nullable |
| `customWorkflows.steps` | `unknown[]` | yes | - |
| `customWorkflows.dedupeWindowSeconds` | `number` | yes | - |
| `customWorkflows.lastTriggeredAt` | `string` | yes | nullable |
| `customWorkflows.lastCompletedAt` | `string` | yes | nullable |
| `customWorkflows.lastStatus` | `string` | yes | nullable |
| `customWorkflows.lastError` | `string` | yes | nullable |
| `customWorkflows.createdAt` | `string` | yes | nullable |
| `customWorkflows.updatedAt` | `string` | yes | nullable |
| `metrics` | `{ totals: { totalCatalogWorkflows: number; configuredPoliciesCount: number; enabledPoliciesCount: number; activeSchedulesCount: number; c...` | yes | - |
| `metrics.totals` | `{ totalCatalogWorkflows: number; configuredPoliciesCount: number; enabledPoliciesCount: number; activeSchedulesCount: number; customWorkf...` | yes | - |
| `metrics.totals.totalCatalogWorkflows` | `number` | yes | - |
| `metrics.totals.configuredPoliciesCount` | `number` | yes | - |
| `metrics.totals.enabledPoliciesCount` | `number` | yes | - |
| `metrics.totals.activeSchedulesCount` | `number` | yes | - |
| `metrics.totals.customWorkflowsCount` | `number` | yes | - |
| `metrics.totals.enabledCustomWorkflowsCount` | `number` | yes | - |
| `metrics.totals.totalRuns` | `number` | yes | - |
| `metrics.totals.runningRuns` | `number` | yes | - |
| `metrics.totals.completedRuns` | `number` | yes | - |
| `metrics.totals.fallbackRuns` | `number` | yes | - |
| `metrics.totals.failedRuns` | `number` | yes | - |
| `metrics.totals.overallSuccessRatePct` | `number` | yes | - |
| `metrics.totals.avgDurationMs` | `number` | yes | nullable |
| `metrics.byWorkflowType` | `({ workflowType: string; totalRuns: number; runningRuns: number; completedRuns: number; failedRuns: number; fallbackRuns: number; cancell...` | yes | - |
| `metrics.byWorkflowType.workflowType` | `string` | yes | - |
| `metrics.byWorkflowType.totalRuns` | `number` | yes | - |
| `metrics.byWorkflowType.runningRuns` | `number` | yes | - |
| `metrics.byWorkflowType.completedRuns` | `number` | yes | - |
| `metrics.byWorkflowType.failedRuns` | `number` | yes | - |
| `metrics.byWorkflowType.fallbackRuns` | `number` | yes | - |
| `metrics.byWorkflowType.cancelledRuns` | `number` | yes | - |
| `metrics.byWorkflowType.successRatePct` | `number` | yes | - |
| `metrics.byWorkflowType.avgDurationMs` | `number` | yes | nullable |
| `metrics.byWorkflowType.p95DurationMs` | `number` | yes | nullable |
| `metrics.byWorkflowType.lastRunAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.getOverview();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/overview" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/workflows/metrics

### Get Metrics

- SDK Method: `sdk.workflows.getMetrics`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `totals` | `{ totalCatalogWorkflows: number; configuredPoliciesCount: number; enabledPoliciesCount: number; activeSchedulesCount: number; customWorkf...` | yes | - |
| `totals.totalCatalogWorkflows` | `number` | yes | - |
| `totals.configuredPoliciesCount` | `number` | yes | - |
| `totals.enabledPoliciesCount` | `number` | yes | - |
| `totals.activeSchedulesCount` | `number` | yes | - |
| `totals.customWorkflowsCount` | `number` | yes | - |
| `totals.enabledCustomWorkflowsCount` | `number` | yes | - |
| `totals.totalRuns` | `number` | yes | - |
| `totals.runningRuns` | `number` | yes | - |
| `totals.completedRuns` | `number` | yes | - |
| `totals.fallbackRuns` | `number` | yes | - |
| `totals.failedRuns` | `number` | yes | - |
| `totals.overallSuccessRatePct` | `number` | yes | - |
| `totals.avgDurationMs` | `number` | yes | nullable |
| `byWorkflowType` | `({ workflowType: string; totalRuns: number; runningRuns: number; completedRuns: number; failedRuns: number; fallbackRuns: number; cancell...` | yes | - |
| `byWorkflowType.workflowType` | `string` | yes | - |
| `byWorkflowType.totalRuns` | `number` | yes | - |
| `byWorkflowType.runningRuns` | `number` | yes | - |
| `byWorkflowType.completedRuns` | `number` | yes | - |
| `byWorkflowType.failedRuns` | `number` | yes | - |
| `byWorkflowType.fallbackRuns` | `number` | yes | - |
| `byWorkflowType.cancelledRuns` | `number` | yes | - |
| `byWorkflowType.successRatePct` | `number` | yes | - |
| `byWorkflowType.avgDurationMs` | `number` | yes | nullable |
| `byWorkflowType.p95DurationMs` | `number` | yes | nullable |
| `byWorkflowType.lastRunAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.getMetrics();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/metrics" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/workflows/provision

### Provision Workflows

- SDK Method: `sdk.workflows.provisionWorkflows`
- Auth Mode: `organization`
- Required Permissions: `workflow:[manage]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `bundle` | `"COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"` | no | enum: COMMERCE, FULL_ENTERPRISE, STARTER, WORKFORCE |
| `workflowTypes` | `("APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" ...` | no | - |
| `enableSchedules` | `boolean` | no | - |
| `resetExisting` | `boolean` | no | - |
| `timezone` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `bundle` | `"COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"` | yes | nullable; enum: COMMERCE, FULL_ENTERPRISE, STARTER, WORKFORCE |
| `provisionedCount` | `number` | yes | - |
| `updatedCount` | `number` | yes | - |
| `skippedCount` | `number` | yes | - |
| `syncedSchedulesCount` | `number` | yes | - |
| `items` | `({ workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORD...` | yes | - |
| `items.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `items.action` | `"CREATED" \| "SKIPPED" \| "UPDATED"` | yes | enum: CREATED, SKIPPED, UPDATED |
| `items.scheduleSynced` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.provisionWorkflows({
  "bundle": "COMMERCE",
  "workflowTypes": "string",
  "enableSchedules": true,
  "resetExisting": true,
  "timezone": "Africa/Nairobi"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/provision" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "bundle": "COMMERCE",
  "workflowTypes": "string",
  "enableSchedules": true,
  "resetExisting": true,
  "timezone": "Africa/Nairobi"
}'
```

## GET /api/v1/workflows/policies

### List Policies

- SDK Method: `sdk.workflows.listPolicies`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `workflowName` | `string` | yes | - |
| `title` | `string` | yes | - |
| `category` | `"COMMERCE_OPS" \| "SCHEDULER" \| "TENANT_BILLING" \| "WORKFORCE_CRM"` | yes | enum: COMMERCE_OPS, SCHEDULER, TENANT_BILLING, WORKFORCE_CRM |
| `description` | `string` | yes | - |
| `triggerMode` | `"EVENT_DRIVEN" \| "HYBRID" \| "SCHEDULED"` | yes | enum: EVENT_DRIVEN, HYBRID, SCHEDULED |
| `recommendedBundle` | `"COMMERCE" \| "FULL_ENTERPRISE" \| "STARTER" \| "WORKFORCE"` | yes | enum: COMMERCE, FULL_ENTERPRISE, STARTER, WORKFORCE |
| `supportsSchedule` | `boolean` | yes | - |
| `defaultScheduleEnabled` | `boolean` | yes | - |
| `defaultIntervalMinutes` | `number` | yes | nullable |
| `defaultCronExpression` | `string` | yes | nullable |
| `defaultDedupeWindowSeconds` | `number` | yes | - |
| `defaultConfig` | `Record<string, unknown>` | yes | - |
| `effectiveConfig` | `Record<string, unknown>` | yes | - |
| `configFields` | `({ key: string; label: string; description: string; type: "boolean" \| "number" \| "roles" \| "select" \| "string"; defaultValue: string \| nu...` | yes | - |
| `configFields.key` | `string` | yes | - |
| `configFields.label` | `string` | yes | - |
| `configFields.description` | `string` | yes | - |
| `configFields.type` | `"boolean" \| "number" \| "roles" \| "select" \| "string"` | yes | enum: boolean, number, roles, select, string |
| `configFields.defaultValue` | `string \| number \| string[] \| boolean` | yes | - |
| `configFields.min` | `number` | no | - |
| `configFields.max` | `number` | no | - |
| `configFields.unit` | `string` | no | - |
| `configFields.options` | `{ value: JsonValue; label: JsonValue; }[]` | no | - |
| `configFields.options.value` | `JsonValue` | yes | - |
| `configFields.options.label` | `JsonValue` | yes | - |
| `stages` | `({ key: string; title: string; description: string; kind: "ACTION" \| "ESCALATION" \| "TRIGGER" \| "VALIDATION" \| "WAIT"; })[]` | yes | - |
| `stages.key` | `string` | yes | - |
| `stages.title` | `string` | yes | - |
| `stages.description` | `string` | yes | - |
| `stages.kind` | `"ACTION" \| "ESCALATION" \| "TRIGGER" \| "VALIDATION" \| "WAIT"` | yes | enum: ACTION, ESCALATION, TRIGGER, VALIDATION, WAIT |
| `signals` | `string[]` | yes | - |
| `queries` | `string[]` | yes | - |
| `isEnabled` | `boolean` | yes | - |
| `scheduleEnabled` | `boolean` | yes | - |
| `temporalScheduleId` | `string` | yes | nullable |
| `cronExpression` | `string` | yes | nullable |
| `intervalMinutes` | `number` | yes | nullable |
| `timezone` | `string` | yes | - |
| `config` | `Record<string, unknown>` | yes | nullable |
| `lastTriggeredAt` | `string` | yes | nullable |
| `lastCompletedAt` | `string` | yes | nullable |
| `lastStatus` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | nullable; enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `lastError` | `string` | yes | nullable |
| `persisted` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.listPolicies();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/policies" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/workflows/policies/:workflowType

### Upsert Policy

- SDK Method: `sdk.workflows.upsertPolicy`
- Auth Mode: `organization`
- Required Permissions: `workflow:[schedule]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workflowType` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `isEnabled` | `boolean` | no | - |
| `scheduleEnabled` | `boolean` | no | - |
| `cronExpression` | `string` | no | nullable |
| `intervalMinutes` | `number` | no | nullable |
| `timezone` | `string` | no | - |
| `config` | `Record<string, unknown>` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `policy` | `{ id: string; organizationId: string; workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "...` | yes | - |
| `policy.id` | `string` | yes | - |
| `policy.organizationId` | `string` | yes | - |
| `policy.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `policy.isEnabled` | `boolean` | yes | - |
| `policy.scheduleEnabled` | `boolean` | yes | - |
| `policy.temporalScheduleId` | `string` | yes | nullable |
| `policy.cronExpression` | `string` | yes | nullable |
| `policy.intervalMinutes` | `number` | yes | nullable |
| `policy.timezone` | `string` | yes | - |
| `policy.config` | `JsonValue` | yes | - |
| `policy.lastTriggeredAt` | `string` | yes | nullable |
| `policy.lastCompletedAt` | `string` | yes | nullable |
| `policy.lastStatus` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | nullable; enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `policy.lastError` | `string` | yes | nullable |
| `policy.updatedByUserId` | `string` | yes | nullable |
| `policy.createdAt` | `string` | yes | - |
| `policy.updatedAt` | `string` | yes | - |
| `temporalSync` | `{ synced: boolean; reason: string; scheduleId: string; action?: undefined; paused?: undefined; error?: undefined; } \| { reason?: undefine...` | yes | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.reason` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.action` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.paused` | `boolean` | yes | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.error` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.upsertPolicy("workflowType", {
  "isEnabled": true,
  "scheduleEnabled": true,
  "cronExpression": "string",
  "intervalMinutes": 1,
  "timezone": "Africa/Nairobi"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/workflows/policies/{workflowType}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "isEnabled": true,
  "scheduleEnabled": true,
  "cronExpression": "string",
  "intervalMinutes": 1,
  "timezone": "Africa/Nairobi"
}'
```

## POST /api/v1/workflows/policies/:workflowType/reset

### Reset Policy

- SDK Method: `sdk.workflows.resetPolicy`
- Auth Mode: `organization`
- Required Permissions: `workflow:[schedule]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workflowType` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `policy` | `{ id: string; organizationId: string; workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "...` | yes | - |
| `policy.id` | `string` | yes | - |
| `policy.organizationId` | `string` | yes | - |
| `policy.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `policy.isEnabled` | `boolean` | yes | - |
| `policy.scheduleEnabled` | `boolean` | yes | - |
| `policy.temporalScheduleId` | `string` | yes | nullable |
| `policy.cronExpression` | `string` | yes | nullable |
| `policy.intervalMinutes` | `number` | yes | nullable |
| `policy.timezone` | `string` | yes | - |
| `policy.config` | `JsonValue` | yes | - |
| `policy.lastTriggeredAt` | `string` | yes | nullable |
| `policy.lastCompletedAt` | `string` | yes | nullable |
| `policy.lastStatus` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | nullable; enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `policy.lastError` | `string` | yes | nullable |
| `policy.updatedByUserId` | `string` | yes | nullable |
| `policy.createdAt` | `string` | yes | - |
| `policy.updatedAt` | `string` | yes | - |
| `temporalSync` | `{ synced: boolean; reason: string; scheduleId: string; action?: undefined; paused?: undefined; error?: undefined; } \| { reason?: undefine...` | yes | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.reason` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.action` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.paused` | `boolean` | yes | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.error` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.resetPolicy("workflowType");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/policies/{workflowType}/reset" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/workflows/policies/:workflowType/pause

### Pause Schedule

- SDK Method: `sdk.workflows.pauseSchedule`
- Auth Mode: `organization`
- Required Permissions: `workflow:[schedule]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workflowType` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `policy` | `{ id: string; organizationId: string; workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "...` | yes | - |
| `policy.id` | `string` | yes | - |
| `policy.organizationId` | `string` | yes | - |
| `policy.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `policy.isEnabled` | `boolean` | yes | - |
| `policy.scheduleEnabled` | `boolean` | yes | - |
| `policy.temporalScheduleId` | `string` | yes | nullable |
| `policy.cronExpression` | `string` | yes | nullable |
| `policy.intervalMinutes` | `number` | yes | nullable |
| `policy.timezone` | `string` | yes | - |
| `policy.config` | `JsonValue` | yes | - |
| `policy.lastTriggeredAt` | `string` | yes | nullable |
| `policy.lastCompletedAt` | `string` | yes | nullable |
| `policy.lastStatus` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | nullable; enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `policy.lastError` | `string` | yes | nullable |
| `policy.updatedByUserId` | `string` | yes | nullable |
| `policy.createdAt` | `string` | yes | - |
| `policy.updatedAt` | `string` | yes | - |
| `temporalSync` | `{ synced: boolean; reason: string; scheduleId: string; action?: undefined; paused?: undefined; error?: undefined; } \| { reason?: undefine...` | yes | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.reason` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.action` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.paused` | `boolean` | yes | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.error` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.pauseSchedule("workflowType");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/policies/{workflowType}/pause" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/workflows/policies/:workflowType/resume

### Resume Schedule

- SDK Method: `sdk.workflows.resumeSchedule`
- Auth Mode: `organization`
- Required Permissions: `workflow:[schedule]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workflowType` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `policy` | `{ id: string; organizationId: string; workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "...` | yes | - |
| `policy.id` | `string` | yes | - |
| `policy.organizationId` | `string` | yes | - |
| `policy.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `policy.isEnabled` | `boolean` | yes | - |
| `policy.scheduleEnabled` | `boolean` | yes | - |
| `policy.temporalScheduleId` | `string` | yes | nullable |
| `policy.cronExpression` | `string` | yes | nullable |
| `policy.intervalMinutes` | `number` | yes | nullable |
| `policy.timezone` | `string` | yes | - |
| `policy.config` | `JsonValue` | yes | - |
| `policy.lastTriggeredAt` | `string` | yes | nullable |
| `policy.lastCompletedAt` | `string` | yes | nullable |
| `policy.lastStatus` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | nullable; enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `policy.lastError` | `string` | yes | nullable |
| `policy.updatedByUserId` | `string` | yes | nullable |
| `policy.createdAt` | `string` | yes | - |
| `policy.updatedAt` | `string` | yes | - |
| `temporalSync` | `{ synced: boolean; reason: string; scheduleId: string; action?: undefined; paused?: undefined; error?: undefined; } \| { reason?: undefine...` | yes | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.reason` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.action` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.paused` | `boolean` | yes | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.error` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.resumeSchedule("workflowType");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/policies/{workflowType}/resume" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/workflows/policies/:workflowType/trigger

### Trigger Policy

- SDK Method: `sdk.workflows.triggerPolicy`
- Auth Mode: `organization`
- Required Permissions: `workflow:[trigger]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workflowType` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `triggered` | `boolean` | yes | - |
| `via` | `string` | yes | - |
| `scheduleId` | `string` | yes | - |
| `} \| { started` | `boolean` | yes | - |
| `skipped` | `boolean` | yes | - |
| `reason` | `string` | yes | - |
| `workflowId` | `null` | yes | nullable |
| `runId` | `null` | yes | nullable |
| `status` | `string` | yes | - |
| `deduplicated` | `undefined` | no | - |
| `alreadyRunning` | `undefined` | no | - |
| `fallback` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `scheduleId` | `undefined` | no | - |
| `triggered` | `boolean` | yes | - |
| `via` | `string` | yes | - |
| `} \| { started` | `boolean` | yes | - |
| `skipped` | `boolean` | yes | - |
| `deduplicated` | `boolean` | yes | - |
| `reason` | `string` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `string` | yes | nullable |
| `status` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `alreadyRunning` | `undefined` | no | - |
| `fallback` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `scheduleId` | `undefined` | no | - |
| `triggered` | `boolean` | yes | - |
| `via` | `string` | yes | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"FALLBACK_EXECUTED"` | yes | - |
| `alreadyRunning` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `scheduleId` | `undefined` | no | - |
| `triggered` | `boolean` | yes | - |
| `via` | `string` | yes | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `string` | yes | - |
| `status` | `"RUNNING"` | yes | - |
| `alreadyRunning` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `scheduleId` | `undefined` | no | - |
| `triggered` | `boolean` | yes | - |
| `via` | `string` | yes | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `alreadyRunning` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"RUNNING"` | yes | - |
| `error` | `undefined` | no | - |
| `scheduleId` | `undefined` | no | - |
| `triggered` | `boolean` | yes | - |
| `via` | `string` | yes | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `alreadyRunning` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"FAILED"` | yes | - |
| `error` | `string` | yes | - |
| `scheduleId` | `undefined` | no | - |
| `triggered` | `boolean` | yes | - |
| `via` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.triggerPolicy("workflowType");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/policies/{workflowType}/trigger" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/workflows/custom

### List Custom Workflows

- SDK Method: `sdk.workflows.listCustomWorkflows`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ id: string; organizationId: string; code: string; name: string; description: null \| string; category: string; isEnabled: boolean; trig...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.code` | `string` | yes | - |
| `items.name` | `string` | yes | - |
| `items.description` | `string` | yes | nullable |
| `items.category` | `string` | yes | - |
| `items.isEnabled` | `boolean` | yes | - |
| `items.triggerType` | `string` | yes | - |
| `items.scheduleEnabled` | `boolean` | yes | - |
| `items.cronExpression` | `string` | yes | nullable |
| `items.intervalMinutes` | `number` | yes | nullable |
| `items.timezone` | `string` | yes | - |
| `items.temporalScheduleId` | `string` | yes | nullable |
| `items.conditions` | `Record<string, unknown>` | yes | nullable |
| `items.steps` | `unknown[]` | yes | - |
| `items.dedupeWindowSeconds` | `number` | yes | - |
| `items.lastTriggeredAt` | `string` | yes | nullable |
| `items.lastCompletedAt` | `string` | yes | nullable |
| `items.lastStatus` | `string` | yes | nullable |
| `items.lastError` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | nullable |
| `items.updatedAt` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.listCustomWorkflows();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/custom" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/workflows/custom

### Create Custom Workflow

- SDK Method: `sdk.workflows.createCustomWorkflow`
- Auth Mode: `organization`
- Required Permissions: `workflow:[manage]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `category` | `string` | no | - |
| `isEnabled` | `boolean` | no | - |
| `triggerType` | `"EXPIRY_THRESHOLD" \| "LOW_STOCK_THRESHOLD" \| "MANUAL" \| "ORDER_SLA_BREACH" \| "OVERDUE_APPROVALS" \| "SCHEDULE"` | no | enum: EXPIRY_THRESHOLD, LOW_STOCK_THRESHOLD, MANUAL, ORDER_SLA_BREACH, OVERDUE_APPROVALS, SCHEDULE |
| `scheduleEnabled` | `boolean` | no | - |
| `cronExpression` | `string` | no | nullable |
| `intervalMinutes` | `number` | no | nullable |
| `timezone` | `string` | no | - |
| `conditions` | `{ locationId?: null \| string; minThresholdCount?: null \| number; onlyWhenConditionMatches?: boolean; }` | no | nullable |
| `conditions.locationId` | `string` | no | nullable |
| `conditions.minThresholdCount` | `number` | no | nullable |
| `conditions.onlyWhenConditionMatches` | `boolean` | no | - |
| `steps` | `({ id?: string; type: "AUDIT_CHECKPOINT" \| "CREATE_WORK_ITEM" \| "DISPATCH_WEBHOOK" \| "NOTIFY_ROLES" \| "TRIGGER_WORKFLOW"; label: string; ...` | yes | - |
| `steps.id` | `string` | no | - |
| `steps.type` | `"AUDIT_CHECKPOINT" \| "CREATE_WORK_ITEM" \| "DISPATCH_WEBHOOK" \| "NOTIFY_ROLES" \| "TRIGGER_WORKFLOW"` | yes | enum: AUDIT_CHECKPOINT, CREATE_WORK_ITEM, DISPATCH_WEBHOOK, NOTIFY_ROLES, TRIGGER_WORKFLOW |
| `steps.label` | `string` | yes | - |
| `steps.config` | `Record<string, unknown>` | no | - |
| `dedupeWindowSeconds` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workflow` | `{ id: string; organizationId: string; code: string; name: string; description: null \| string; category: string; isEnabled: boolean; trigg...` | yes | - |
| `workflow.id` | `string` | yes | - |
| `workflow.organizationId` | `string` | yes | - |
| `workflow.code` | `string` | yes | - |
| `workflow.name` | `string` | yes | - |
| `workflow.description` | `string` | yes | nullable |
| `workflow.category` | `string` | yes | - |
| `workflow.isEnabled` | `boolean` | yes | - |
| `workflow.triggerType` | `string` | yes | - |
| `workflow.scheduleEnabled` | `boolean` | yes | - |
| `workflow.cronExpression` | `string` | yes | nullable |
| `workflow.intervalMinutes` | `number` | yes | nullable |
| `workflow.timezone` | `string` | yes | - |
| `workflow.temporalScheduleId` | `string` | yes | nullable |
| `workflow.conditions` | `JsonValue` | yes | - |
| `workflow.steps` | `JsonValue` | yes | - |
| `workflow.dedupeWindowSeconds` | `number` | yes | - |
| `workflow.lastTriggeredAt` | `string` | yes | nullable |
| `workflow.lastCompletedAt` | `string` | yes | nullable |
| `workflow.lastStatus` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | nullable; enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `workflow.lastError` | `string` | yes | nullable |
| `workflow.updatedByUserId` | `string` | yes | nullable |
| `workflow.createdAt` | `string` | yes | - |
| `workflow.updatedAt` | `string` | yes | - |
| `temporalSync` | `{ synced: boolean; reason: string; scheduleId: string; action?: undefined; paused?: undefined; error?: undefined; } \| { reason?: undefine...` | yes | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.reason` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.action` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.paused` | `boolean` | yes | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.error` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.createCustomWorkflow({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "category": "string",
  "isEnabled": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/custom" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "category": "string",
  "isEnabled": true
}'
```

## PUT /api/v1/workflows/custom/:customWorkflowId

### Update Custom Workflow

- SDK Method: `sdk.workflows.updateCustomWorkflow`
- Auth Mode: `organization`
- Required Permissions: `workflow:[manage]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customWorkflowId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `category` | `string` | no | - |
| `isEnabled` | `boolean` | no | - |
| `triggerType` | `"EXPIRY_THRESHOLD" \| "LOW_STOCK_THRESHOLD" \| "MANUAL" \| "ORDER_SLA_BREACH" \| "OVERDUE_APPROVALS" \| "SCHEDULE"` | no | enum: EXPIRY_THRESHOLD, LOW_STOCK_THRESHOLD, MANUAL, ORDER_SLA_BREACH, OVERDUE_APPROVALS, SCHEDULE |
| `scheduleEnabled` | `boolean` | no | - |
| `cronExpression` | `string` | no | nullable |
| `intervalMinutes` | `number` | no | nullable |
| `timezone` | `string` | no | - |
| `conditions` | `{ locationId?: null \| string; minThresholdCount?: null \| number; onlyWhenConditionMatches?: boolean; }` | no | nullable |
| `conditions.locationId` | `string` | no | nullable |
| `conditions.minThresholdCount` | `number` | no | nullable |
| `conditions.onlyWhenConditionMatches` | `boolean` | no | - |
| `steps` | `({ id?: string; type: "AUDIT_CHECKPOINT" \| "CREATE_WORK_ITEM" \| "DISPATCH_WEBHOOK" \| "NOTIFY_ROLES" \| "TRIGGER_WORKFLOW"; label: string; ...` | no | - |
| `steps.id` | `string` | no | - |
| `steps.type` | `"AUDIT_CHECKPOINT" \| "CREATE_WORK_ITEM" \| "DISPATCH_WEBHOOK" \| "NOTIFY_ROLES" \| "TRIGGER_WORKFLOW"` | yes | enum: AUDIT_CHECKPOINT, CREATE_WORK_ITEM, DISPATCH_WEBHOOK, NOTIFY_ROLES, TRIGGER_WORKFLOW |
| `steps.label` | `string` | yes | - |
| `steps.config` | `Record<string, unknown>` | no | - |
| `dedupeWindowSeconds` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workflow` | `{ id: string; organizationId: string; code: string; name: string; description: null \| string; category: string; isEnabled: boolean; trigg...` | yes | - |
| `workflow.id` | `string` | yes | - |
| `workflow.organizationId` | `string` | yes | - |
| `workflow.code` | `string` | yes | - |
| `workflow.name` | `string` | yes | - |
| `workflow.description` | `string` | yes | nullable |
| `workflow.category` | `string` | yes | - |
| `workflow.isEnabled` | `boolean` | yes | - |
| `workflow.triggerType` | `string` | yes | - |
| `workflow.scheduleEnabled` | `boolean` | yes | - |
| `workflow.cronExpression` | `string` | yes | nullable |
| `workflow.intervalMinutes` | `number` | yes | nullable |
| `workflow.timezone` | `string` | yes | - |
| `workflow.temporalScheduleId` | `string` | yes | nullable |
| `workflow.conditions` | `JsonValue` | yes | - |
| `workflow.steps` | `JsonValue` | yes | - |
| `workflow.dedupeWindowSeconds` | `number` | yes | - |
| `workflow.lastTriggeredAt` | `string` | yes | nullable |
| `workflow.lastCompletedAt` | `string` | yes | nullable |
| `workflow.lastStatus` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | nullable; enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `workflow.lastError` | `string` | yes | nullable |
| `workflow.updatedByUserId` | `string` | yes | nullable |
| `workflow.createdAt` | `string` | yes | - |
| `workflow.updatedAt` | `string` | yes | - |
| `temporalSync` | `{ synced: boolean; reason: string; scheduleId: string; action?: undefined; paused?: undefined; error?: undefined; } \| { reason?: undefine...` | yes | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.reason` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.action` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |
| `temporalSync.paused` | `boolean` | yes | - |
| `temporalSync.error` | `undefined` | no | - |
| `temporalSync.} \| { reason` | `undefined` | no | - |
| `temporalSync.action` | `undefined` | no | - |
| `temporalSync.paused` | `undefined` | no | - |
| `temporalSync.synced` | `boolean` | yes | - |
| `temporalSync.error` | `string` | yes | - |
| `temporalSync.scheduleId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.updateCustomWorkflow("customWorkflowId", {
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "category": "string",
  "isEnabled": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/workflows/custom/{customWorkflowId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "category": "string",
  "isEnabled": true
}'
```

## DELETE /api/v1/workflows/custom/:customWorkflowId

### Delete Custom Workflow

- SDK Method: `sdk.workflows.deleteCustomWorkflow`
- Auth Mode: `organization`
- Required Permissions: `workflow:[manage]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customWorkflowId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.deleteCustomWorkflow("customWorkflowId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/workflows/custom/{customWorkflowId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/workflows/custom/:customWorkflowId/trigger

### Trigger Custom Workflow

- SDK Method: `sdk.workflows.triggerCustomWorkflow`
- Auth Mode: `organization`
- Required Permissions: `workflow:[trigger]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `customWorkflowId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `started` | `boolean` | yes | - |
| `skipped` | `boolean` | yes | - |
| `reason` | `string` | yes | - |
| `workflowId` | `null` | yes | nullable |
| `runId` | `null` | yes | nullable |
| `status` | `string` | yes | - |
| `deduplicated` | `undefined` | no | - |
| `alreadyRunning` | `undefined` | no | - |
| `fallback` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `} \| { started` | `boolean` | yes | - |
| `skipped` | `boolean` | yes | - |
| `deduplicated` | `boolean` | yes | - |
| `reason` | `string` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `string` | yes | nullable |
| `status` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `alreadyRunning` | `undefined` | no | - |
| `fallback` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"FALLBACK_EXECUTED"` | yes | - |
| `alreadyRunning` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `string` | yes | - |
| `status` | `"RUNNING"` | yes | - |
| `alreadyRunning` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `alreadyRunning` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"RUNNING"` | yes | - |
| `error` | `undefined` | no | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `alreadyRunning` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"FAILED"` | yes | - |
| `error` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.triggerCustomWorkflow("customWorkflowId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/custom/{customWorkflowId}/trigger" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/workflows/runs

### List Runs

- SDK Method: `sdk.workflows.listRuns`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | no | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `status` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | no | enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `entityType` | `string` | no | - |
| `entityId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ id: string; organizationId: string; workflowId: string; runId: null \| string; workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.workflowId` | `string` | yes | - |
| `items.runId` | `string` | yes | nullable |
| `items.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `items.taskQueue` | `string` | yes | - |
| `items.entityType` | `string` | yes | nullable |
| `items.entityId` | `string` | yes | nullable |
| `items.triggerSource` | `string` | yes | - |
| `items.triggeredByUserId` | `string` | yes | nullable |
| `items.status` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `items.input` | `JsonValue` | yes | - |
| `items.result` | `JsonValue` | yes | - |
| `items.errorMessage` | `string` | yes | nullable |
| `items.startedAt` | `string` | yes | - |
| `items.completedAt` | `string` | yes | nullable |
| `items.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.listRuns({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/runs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/workflows/runs

### Start Workflow

- SDK Method: `sdk.workflows.startWorkflow`
- Auth Mode: `organization`
- Required Permissions: `workflow:[trigger]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `entityType` | `string` | no | - |
| `entityId` | `string` | no | - |
| `workflowId` | `string` | no | - |
| `allowDuplicate` | `boolean` | no | - |
| `forceRun` | `boolean` | no | - |
| `input` | `Record<string, unknown>` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `started` | `boolean` | yes | - |
| `skipped` | `boolean` | yes | - |
| `reason` | `string` | yes | - |
| `workflowId` | `null` | yes | nullable |
| `runId` | `null` | yes | nullable |
| `status` | `string` | yes | - |
| `deduplicated` | `undefined` | no | - |
| `alreadyRunning` | `undefined` | no | - |
| `fallback` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `} \| { started` | `boolean` | yes | - |
| `skipped` | `boolean` | yes | - |
| `deduplicated` | `boolean` | yes | - |
| `reason` | `string` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `string` | yes | nullable |
| `status` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `alreadyRunning` | `undefined` | no | - |
| `fallback` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"FALLBACK_EXECUTED"` | yes | - |
| `alreadyRunning` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `string` | yes | - |
| `status` | `"RUNNING"` | yes | - |
| `alreadyRunning` | `undefined` | no | - |
| `error` | `undefined` | no | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `alreadyRunning` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"RUNNING"` | yes | - |
| `error` | `undefined` | no | - |
| `} \| { skipped` | `undefined` | no | - |
| `deduplicated` | `undefined` | no | - |
| `reason` | `undefined` | no | - |
| `alreadyRunning` | `undefined` | no | - |
| `started` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `runId` | `null` | yes | nullable |
| `status` | `"FAILED"` | yes | - |
| `error` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.startWorkflow({
  "workflowType": "APPROVAL_ESCALATION",
  "entityType": "string",
  "entityId": "entity_01J9XYZ",
  "workflowId": "workflow_01J9XYZ",
  "allowDuplicate": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/runs" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "workflowType": "APPROVAL_ESCALATION",
  "entityType": "string",
  "entityId": "entity_01J9XYZ",
  "workflowId": "workflow_01J9XYZ",
  "allowDuplicate": true
}'
```

## GET /api/v1/workflows/runs/:workflowId

### Get Run

- SDK Method: `sdk.workflows.getRun`
- Auth Mode: `organization`
- Required Permissions: `workflow:[read]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workflowId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `run` | `{ id: string; organizationId: string; workflowId: string; runId: null \| string; workflowType: "APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE"...` | yes | - |
| `run.id` | `string` | yes | - |
| `run.organizationId` | `string` | yes | - |
| `run.workflowId` | `string` | yes | - |
| `run.runId` | `string` | yes | nullable |
| `run.workflowType` | `"APPROVAL_ESCALATION" \| "BILLING_LIFECYCLE" \| "COMMUNICATION_OUTBOX" \| "CRM_SYNC" \| "CUSTOM_RULE" \| "EXPIRY_SCAN" \| "ORDER_FULFILLMENT" \|...` | yes | enum: APPROVAL_ESCALATION, BILLING_LIFECYCLE, COMMUNICATION_OUTBOX, CRM_SYNC, CUSTOM_RULE, EXPIRY_SCAN, ORDER_FULFILLMENT, ORGANIZATION_ONBOARDING, PREORDER_PRODUCTION, PROCUREMENT_LIFECYCLE, PRODUCTION_BATCH, SCHEDULED_REPORTS, STAFF_SHIFT_AUTOMATION, WORK_ITEM_SLA |
| `run.taskQueue` | `string` | yes | - |
| `run.entityType` | `string` | yes | nullable |
| `run.entityId` | `string` | yes | nullable |
| `run.triggerSource` | `string` | yes | - |
| `run.triggeredByUserId` | `string` | yes | nullable |
| `run.status` | `"CANCELLED" \| "COMPLETED" \| "FAILED" \| "FALLBACK_EXECUTED" \| "RUNNING" \| "TERMINATED" \| "TIMED_OUT"` | yes | enum: CANCELLED, COMPLETED, FAILED, FALLBACK_EXECUTED, RUNNING, TERMINATED, TIMED_OUT |
| `run.input` | `JsonValue` | yes | - |
| `run.result` | `JsonValue` | yes | - |
| `run.errorMessage` | `string` | yes | nullable |
| `run.startedAt` | `string` | yes | - |
| `run.completedAt` | `string` | yes | nullable |
| `run.updatedAt` | `string` | yes | - |
| `temporalExecution` | `Record<string, unknown>` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.getRun("workflowId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/workflows/runs/{workflowId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/workflows/runs/:workflowId/signal

### Signal Workflow

- SDK Method: `sdk.workflows.signalWorkflow`
- Auth Mode: `organization`
- Required Permissions: `workflow:[manage]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workflowId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `signalName` | `string` | yes | - |
| `payload` | `unknown` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `signaled` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `signalName` | `string` | yes | - |
| `error` | `undefined` | no | - |
| `} \| { signaled` | `boolean` | yes | - |
| `fallback` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `signalName` | `string` | yes | - |
| `error` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.signalWorkflow("workflowId", {
  "signalName": "Acme Operations",
  "payload": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/runs/{workflowId}/signal" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "signalName": "Acme Operations",
  "payload": "string"
}'
```

## POST /api/v1/workflows/runs/:workflowId/cancel

### Cancel Workflow

- SDK Method: `sdk.workflows.cancelWorkflow`
- Auth Mode: `organization`
- Required Permissions: `workflow:[manage]`
- Controller: `WorkflowsController` (`apps/api/src/temporal/workflows.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `workflowId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cancelled` | `boolean` | yes | - |
| `workflowId` | `string` | yes | - |
| `status` | `"CANCELLED"` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workflows.cancelWorkflow("workflowId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/workflows/runs/{workflowId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
