# Performance Valuations API Reference

> Scace REST API namespace `sdk.performance` (Workforce & Operations) — 19 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.performance`
- HTML URL: https://docs.scace.io/api/performance
- Markdown URL: https://docs.scace.io/api/performance.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/performance/config` | `sdk.performance.getScoringConfig` | organization |
| PUT | `/api/v1/performance/config` | `sdk.performance.upsertScoringConfig` | organization |
| GET | `/api/v1/performance/metrics/staff/:staffId` | `sdk.performance.computeStaffKpiMetrics` | organization |
| GET | `/api/v1/performance/leaderboard` | `sdk.performance.getTeamLeaderboard` | organization |
| POST | `/api/v1/performance/goals` | `sdk.performance.createGoal` | organization |
| GET | `/api/v1/performance/goals` | `sdk.performance.listGoals` | organization |
| PATCH | `/api/v1/performance/goals/:goalId` | `sdk.performance.updateGoalProgress` | organization |
| POST | `/api/v1/performance/cycles` | `sdk.performance.createReviewCycle` | organization |
| GET | `/api/v1/performance/cycles` | `sdk.performance.listReviewCycles` | organization |
| GET | `/api/v1/performance/cycles/:cycleId` | `sdk.performance.getReviewCycle` | organization |
| POST | `/api/v1/performance/cycles/:cycleId/launch` | `sdk.performance.launchReviewCycle` | organization |
| POST | `/api/v1/performance/cycles/:cycleId/close` | `sdk.performance.closeReviewCycle` | organization |
| GET | `/api/v1/performance/reviews` | `sdk.performance.listReviews` | organization |
| GET | `/api/v1/performance/reviews/:reviewId` | `sdk.performance.getReview` | organization |
| POST | `/api/v1/performance/reviews/:reviewId/refresh-metrics` | `sdk.performance.refreshReviewMetrics` | organization |
| POST | `/api/v1/performance/reviews/:reviewId/self-assessment` | `sdk.performance.submitSelfAssessment` | organization |
| POST | `/api/v1/performance/reviews/:reviewId/manager-evaluation` | `sdk.performance.submitManagerEvaluation` | organization |
| POST | `/api/v1/performance/reviews/:reviewId/calibrate` | `sdk.performance.calibrateReview` | organization |
| POST | `/api/v1/performance/reviews/:reviewId/acknowledge` | `sdk.performance.acknowledgeReview` | organization |

## GET /api/v1/performance/config

### Get Scoring Config

- SDK Method: `sdk.performance.getScoringConfig`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[read]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `attendanceWeightPct` | `number` | yes | - |
| `workItemWeightPct` | `number` | yes | - |
| `productionWeightPct` | `number` | yes | - |
| `goalWeightPct` | `number` | yes | - |
| `lateGraceMinutes` | `number` | yes | - |
| `exceedsMinScore` | `number` | yes | - |
| `meetsPlusMinScore` | `number` | yes | - |
| `meetsMinScore` | `number` | yes | - |
| `developingMinScore` | `number` | yes | - |
| `defaultCompetencies` | `JsonValue` | yes | - |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `} \| { id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `attendanceWeightPct` | `number` | yes | - |
| `workItemWeightPct` | `number` | yes | - |
| `productionWeightPct` | `number` | yes | - |
| `goalWeightPct` | `number` | yes | - |
| `lateGraceMinutes` | `number` | yes | - |
| `exceedsMinScore` | `number` | yes | - |
| `meetsPlusMinScore` | `number` | yes | - |
| `meetsMinScore` | `number` | yes | - |
| `developingMinScore` | `number` | yes | - |
| `defaultCompetencies` | `{ code: string; name: string; weightPct: number; }[]` | yes | - |
| `defaultCompetencies.code` | `string` | yes | - |
| `defaultCompetencies.name` | `string` | yes | - |
| `defaultCompetencies.weightPct` | `number` | yes | - |
| `updatedByUserId` | `null` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.getScoringConfig();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/performance/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/performance/config

### Upsert Scoring Config

- SDK Method: `sdk.performance.upsertScoringConfig`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[manageCycles]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `attendanceWeightPct` | `number` | no | - |
| `workItemWeightPct` | `number` | no | - |
| `productionWeightPct` | `number` | no | - |
| `goalWeightPct` | `number` | no | - |
| `lateGraceMinutes` | `number` | no | - |
| `exceedsMinScore` | `number` | no | - |
| `meetsPlusMinScore` | `number` | no | - |
| `meetsMinScore` | `number` | no | - |
| `developingMinScore` | `number` | no | - |
| `defaultCompetencies` | `{ code: string; name: string; weightPct: number; }[]` | no | nullable |
| `defaultCompetencies.code` | `string` | yes | - |
| `defaultCompetencies.name` | `string` | yes | - |
| `defaultCompetencies.weightPct` | `number` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `attendanceWeightPct` | `number` | yes | - |
| `workItemWeightPct` | `number` | yes | - |
| `productionWeightPct` | `number` | yes | - |
| `goalWeightPct` | `number` | yes | - |
| `lateGraceMinutes` | `number` | yes | - |
| `exceedsMinScore` | `number` | yes | - |
| `meetsPlusMinScore` | `number` | yes | - |
| `meetsMinScore` | `number` | yes | - |
| `developingMinScore` | `number` | yes | - |
| `defaultCompetencies` | `JsonValue` | yes | - |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.upsertScoringConfig({
  "attendanceWeightPct": 1,
  "workItemWeightPct": 1,
  "productionWeightPct": 1,
  "goalWeightPct": 1,
  "lateGraceMinutes": 1
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/performance/config" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "attendanceWeightPct": 1,
  "workItemWeightPct": 1,
  "productionWeightPct": 1,
  "goalWeightPct": 1,
  "lateGraceMinutes": 1
}'
```

## GET /api/v1/performance/metrics/staff/:staffId

### Compute Staff Kpi Metrics

- SDK Method: `sdk.performance.computeStaffKpiMetrics`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[read]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | yes | - |
| `to` | `string` | yes | - |
| `cycleId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staff` | `{ departmentId: null \| string; displayName: string; employeeCode: null \| string; id: string; jobTitle: null \| string; managerStaffId: nul...` | yes | - |
| `staff.departmentId` | `string` | yes | nullable |
| `staff.displayName` | `string` | yes | - |
| `staff.employeeCode` | `string` | yes | nullable |
| `staff.id` | `string` | yes | - |
| `staff.jobTitle` | `string` | yes | nullable |
| `staff.managerStaffId` | `string` | yes | nullable |
| `window` | `{ from: string; to: string; }` | yes | - |
| `window.from` | `string` | yes | - |
| `window.to` | `string` | yes | - |
| `scores` | `{ attendanceScore: number; workItemScore: number; productionScore: number; goalScore: number; systemScore: number; ratingTier: "DEVELOPIN...` | yes | - |
| `scores.attendanceScore` | `number` | yes | - |
| `scores.workItemScore` | `number` | yes | - |
| `scores.productionScore` | `number` | yes | - |
| `scores.goalScore` | `number` | yes | - |
| `scores.systemScore` | `number` | yes | - |
| `scores.ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | yes | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `signals` | `{ hasAttendanceSignal: boolean; hasWorkItemSignal: boolean; hasProductionSignal: boolean; hasGoalSignal: boolean; }` | yes | - |
| `signals.hasAttendanceSignal` | `boolean` | yes | - |
| `signals.hasWorkItemSignal` | `boolean` | yes | - |
| `signals.hasProductionSignal` | `boolean` | yes | - |
| `signals.hasGoalSignal` | `boolean` | yes | - |
| `metrics` | `{ attendance: { scheduledShiftCount: number; completedShiftCount: number; noShowShiftCount: number; plannedShiftMinutes: number; totalClo...` | yes | - |
| `metrics.attendance` | `{ scheduledShiftCount: number; completedShiftCount: number; noShowShiftCount: number; plannedShiftMinutes: number; totalClockIns: number;...` | yes | - |
| `metrics.attendance.scheduledShiftCount` | `number` | yes | - |
| `metrics.attendance.completedShiftCount` | `number` | yes | - |
| `metrics.attendance.noShowShiftCount` | `number` | yes | - |
| `metrics.attendance.plannedShiftMinutes` | `number` | yes | - |
| `metrics.attendance.totalClockIns` | `number` | yes | - |
| `metrics.attendance.onTimeClockIns` | `number` | yes | - |
| `metrics.attendance.totalLateMinutes` | `number` | yes | - |
| `metrics.attendance.totalWorkedMinutes` | `number` | yes | - |
| `metrics.attendance.totalOvertimeMinutes` | `number` | yes | - |
| `metrics.workItems` | `{ assignedCount: number; completedCount: number; onTimeCount: number; slaBreachedCount: number; estimatedMinutes: number; actualMinutes: ...` | yes | - |
| `metrics.workItems.assignedCount` | `number` | yes | - |
| `metrics.workItems.completedCount` | `number` | yes | - |
| `metrics.workItems.onTimeCount` | `number` | yes | - |
| `metrics.workItems.slaBreachedCount` | `number` | yes | - |
| `metrics.workItems.estimatedMinutes` | `number` | yes | - |
| `metrics.workItems.actualMinutes` | `number` | yes | - |
| `metrics.production` | `{ assignedOperationCount: number; completedOperationCount: number; totalProducedQty: number; totalScrapQty: number; yieldPct: number; pla...` | yes | - |
| `metrics.production.assignedOperationCount` | `number` | yes | - |
| `metrics.production.completedOperationCount` | `number` | yes | - |
| `metrics.production.totalProducedQty` | `number` | yes | - |
| `metrics.production.totalScrapQty` | `number` | yes | - |
| `metrics.production.yieldPct` | `number` | yes | - |
| `metrics.production.plannedMinutes` | `number` | yes | - |
| `metrics.production.actualMinutes` | `number` | yes | - |
| `metrics.production.efficiencyPct` | `number` | yes | - |
| `metrics.production.qcInspectedCount` | `number` | yes | - |
| `metrics.production.qcPassedCount` | `number` | yes | - |
| `metrics.production.qcPassRatePct` | `number` | yes | - |
| `metrics.goals` | `{ count: number; achievedCount: number; weightedProgressPct: number; }` | yes | - |
| `metrics.goals.count` | `number` | yes | - |
| `metrics.goals.achievedCount` | `number` | yes | - |
| `metrics.goals.weightedProgressPct` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.computeStaffKpiMetrics("staffId", {});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/performance/metrics/staff/{staffId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/performance/leaderboard

### Get Team Leaderboard

- SDK Method: `sdk.performance.getTeamLeaderboard`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[read]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | yes | - |
| `to` | `string` | yes | - |
| `departmentId` | `string` | no | - |
| `teamId` | `string` | no | - |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `window` | `{ from: string; to: string; }` | yes | - |
| `window.from` | `string` | yes | - |
| `window.to` | `string` | yes | - |
| `staffCount` | `number` | yes | - |
| `averageSystemScore` | `number` | yes | - |
| `leaderboard` | `({ staff: { departmentId: null \| string; displayName: string; employeeCode: null \| string; id: string; jobTitle: null \| string; managerSt...` | yes | - |
| `leaderboard.staff` | `{ departmentId: null \| string; displayName: string; employeeCode: null \| string; id: string; jobTitle: null \| string; managerStaffId: nul...` | yes | - |
| `leaderboard.staff.departmentId` | `string` | yes | nullable |
| `leaderboard.staff.displayName` | `string` | yes | - |
| `leaderboard.staff.employeeCode` | `string` | yes | nullable |
| `leaderboard.staff.id` | `string` | yes | - |
| `leaderboard.staff.jobTitle` | `string` | yes | nullable |
| `leaderboard.staff.managerStaffId` | `string` | yes | nullable |
| `leaderboard.window` | `{ from: string; to: string; }` | yes | - |
| `leaderboard.window.from` | `string` | yes | - |
| `leaderboard.window.to` | `string` | yes | - |
| `leaderboard.scores` | `{ attendanceScore: number; workItemScore: number; productionScore: number; goalScore: number; systemScore: number; ratingTier: "DEVELOPIN...` | yes | - |
| `leaderboard.scores.attendanceScore` | `number` | yes | - |
| `leaderboard.scores.workItemScore` | `number` | yes | - |
| `leaderboard.scores.productionScore` | `number` | yes | - |
| `leaderboard.scores.goalScore` | `number` | yes | - |
| `leaderboard.scores.systemScore` | `number` | yes | - |
| `leaderboard.scores.ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | yes | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `leaderboard.signals` | `{ hasAttendanceSignal: boolean; hasWorkItemSignal: boolean; hasProductionSignal: boolean; hasGoalSignal: boolean; }` | yes | - |
| `leaderboard.signals.hasAttendanceSignal` | `boolean` | yes | - |
| `leaderboard.signals.hasWorkItemSignal` | `boolean` | yes | - |
| `leaderboard.signals.hasProductionSignal` | `boolean` | yes | - |
| `leaderboard.signals.hasGoalSignal` | `boolean` | yes | - |
| `leaderboard.metrics` | `{ attendance: { scheduledShiftCount: number; completedShiftCount: number; noShowShiftCount: number; plannedShiftMinutes: number; totalClo...` | yes | - |
| `leaderboard.metrics.attendance` | `{ scheduledShiftCount: number; completedShiftCount: number; noShowShiftCount: number; plannedShiftMinutes: number; totalClockIns: number;...` | yes | - |
| `leaderboard.metrics.attendance.scheduledShiftCount` | `number` | yes | - |
| `leaderboard.metrics.attendance.completedShiftCount` | `number` | yes | - |
| `leaderboard.metrics.attendance.noShowShiftCount` | `number` | yes | - |
| `leaderboard.metrics.attendance.plannedShiftMinutes` | `number` | yes | - |
| `leaderboard.metrics.attendance.totalClockIns` | `number` | yes | - |
| `leaderboard.metrics.attendance.onTimeClockIns` | `number` | yes | - |
| `leaderboard.metrics.attendance.totalLateMinutes` | `number` | yes | - |
| `leaderboard.metrics.attendance.totalWorkedMinutes` | `number` | yes | - |
| `leaderboard.metrics.attendance.totalOvertimeMinutes` | `number` | yes | - |
| `leaderboard.metrics.workItems` | `{ assignedCount: number; completedCount: number; onTimeCount: number; slaBreachedCount: number; estimatedMinutes: number; actualMinutes: ...` | yes | - |
| `leaderboard.metrics.workItems.assignedCount` | `number` | yes | - |
| `leaderboard.metrics.workItems.completedCount` | `number` | yes | - |
| `leaderboard.metrics.workItems.onTimeCount` | `number` | yes | - |
| `leaderboard.metrics.workItems.slaBreachedCount` | `number` | yes | - |
| `leaderboard.metrics.workItems.estimatedMinutes` | `number` | yes | - |
| `leaderboard.metrics.workItems.actualMinutes` | `number` | yes | - |
| `leaderboard.metrics.production` | `{ assignedOperationCount: number; completedOperationCount: number; totalProducedQty: number; totalScrapQty: number; yieldPct: number; pla...` | yes | - |
| `leaderboard.metrics.production.assignedOperationCount` | `number` | yes | - |
| `leaderboard.metrics.production.completedOperationCount` | `number` | yes | - |
| `leaderboard.metrics.production.totalProducedQty` | `number` | yes | - |
| `leaderboard.metrics.production.totalScrapQty` | `number` | yes | - |
| `leaderboard.metrics.production.yieldPct` | `number` | yes | - |
| `leaderboard.metrics.production.plannedMinutes` | `number` | yes | - |
| `leaderboard.metrics.production.actualMinutes` | `number` | yes | - |
| `leaderboard.metrics.production.efficiencyPct` | `number` | yes | - |
| `leaderboard.metrics.production.qcInspectedCount` | `number` | yes | - |
| `leaderboard.metrics.production.qcPassedCount` | `number` | yes | - |
| `leaderboard.metrics.production.qcPassRatePct` | `number` | yes | - |
| `leaderboard.metrics.goals` | `{ count: number; achievedCount: number; weightedProgressPct: number; }` | yes | - |
| `leaderboard.metrics.goals.count` | `number` | yes | - |
| `leaderboard.metrics.goals.achievedCount` | `number` | yes | - |
| `leaderboard.metrics.goals.weightedProgressPct` | `number` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.getTeamLeaderboard({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/performance/leaderboard" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/performance/goals

### Create Goal

- SDK Method: `sdk.performance.createGoal`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[create]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | yes | - |
| `cycleId` | `string` | no | nullable |
| `title` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `metricName` | `string` | no | nullable |
| `targetValue` | `number` | yes | - |
| `currentValue` | `number` | no | - |
| `unit` | `string` | no | nullable |
| `weightPct` | `number` | no | - |
| `dueAt` | `string` | no | nullable |

#### Response Type

```ts
{ staff: { displayName: string; id: string; }; } & ({ id: string; organizationId: string; staffId: string; cycleId: null | string; title: string; description: null | string; metricName: null | string; targetValue: number; currentValue: number; unit: null | string; weightPct: number; progressPct: number; status: "ACHIEVED" | "ACTIVE" | "CANCELLED" | "DRAFT" | "MISSED"; dueAt: null | string; achievedAt: null | string; createdByUserId: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.performance.createGoal({
  "staffId": "staff_01J9XYZ",
  "cycleId": "cycle_01J9XYZ",
  "title": "string",
  "description": "string",
  "metricName": "Acme Operations",
  "targetValue": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/goals" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "cycleId": "cycle_01J9XYZ",
  "title": "string",
  "description": "string",
  "metricName": "Acme Operations",
  "targetValue": 1
}'
```

## GET /api/v1/performance/goals

### List Goals

- SDK Method: `sdk.performance.listGoals`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[read]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `cycleId` | `string` | no | - |
| `status` | `"ACHIEVED" \| "ACTIVE" \| "CANCELLED" \| "DRAFT" \| "MISSED"` | no | enum: ACHIEVED, ACTIVE, CANCELLED, DRAFT, MISSED |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ cycle: null \| { code: string; id: string; name: string; }; staff: { displayName: string; employeeCode: null \| string; id: string; }; ...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.listGoals({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/performance/goals" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/performance/goals/:goalId

### Update Goal Progress

- SDK Method: `sdk.performance.updateGoalProgress`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[evaluate]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `goalId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `currentValue` | `number` | no | - |
| `status` | `"ACHIEVED" \| "ACTIVE" \| "CANCELLED" \| "DRAFT" \| "MISSED"` | no | enum: ACHIEVED, ACTIVE, CANCELLED, DRAFT, MISSED |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `cycleId` | `string` | yes | nullable |
| `title` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `metricName` | `string` | yes | nullable |
| `targetValue` | `number` | yes | - |
| `currentValue` | `number` | yes | - |
| `unit` | `string` | yes | nullable |
| `weightPct` | `number` | yes | - |
| `progressPct` | `number` | yes | - |
| `status` | `"ACHIEVED" \| "ACTIVE" \| "CANCELLED" \| "DRAFT" \| "MISSED"` | yes | enum: ACHIEVED, ACTIVE, CANCELLED, DRAFT, MISSED |
| `dueAt` | `string` | yes | nullable |
| `achievedAt` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.updateGoalProgress("goalId", {
  "currentValue": 1,
  "status": "ACHIEVED",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/performance/goals/{goalId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "currentValue": 1,
  "status": "ACHIEVED",
  "notes": "string"
}'
```

## POST /api/v1/performance/cycles

### Create Review Cycle

- SDK Method: `sdk.performance.createReviewCycle`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[manageCycles]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `frequency` | `"AD_HOC" \| "ANNUAL" \| "MONTHLY" \| "PROBATION" \| "QUARTERLY" \| "WEEKLY"` | no | enum: AD_HOC, ANNUAL, MONTHLY, PROBATION, QUARTERLY, WEEKLY |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `selfReviewDueAt` | `string` | no | nullable |
| `managerReviewDueAt` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `competencyRubric` | `{ code: string; name: string; weightPct: number; }[]` | no | nullable |
| `competencyRubric.code` | `string` | yes | - |
| `competencyRubric.name` | `string` | yes | - |
| `competencyRubric.weightPct` | `number` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `frequency` | `"AD_HOC" \| "ANNUAL" \| "MONTHLY" \| "PROBATION" \| "QUARTERLY" \| "WEEKLY"` | yes | enum: AD_HOC, ANNUAL, MONTHLY, PROBATION, QUARTERLY, WEEKLY |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "CALIBRATING" \| "CLOSED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, CALIBRATING, CLOSED, DRAFT |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `selfReviewDueAt` | `string` | yes | nullable |
| `managerReviewDueAt` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `competencyRubric` | `JsonValue` | yes | - |
| `weightsSnapshot` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `closedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.createReviewCycle({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "frequency": "AD_HOC",
  "periodStart": "string",
  "periodEnd": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/cycles" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "frequency": "AD_HOC",
  "periodStart": "string",
  "periodEnd": "string"
}'
```

## GET /api/v1/performance/cycles

### List Review Cycles

- SDK Method: `sdk.performance.listReviewCycles`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[read]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "CALIBRATING" \| "CLOSED" \| "DRAFT"` | no | enum: ACTIVE, ARCHIVED, CALIBRATING, CLOSED, DRAFT |
| `frequency` | `"AD_HOC" \| "ANNUAL" \| "MONTHLY" \| "PROBATION" \| "QUARTERLY" \| "WEEKLY"` | no | enum: AD_HOC, ANNUAL, MONTHLY, PROBATION, QUARTERLY, WEEKLY |
| `departmentId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ _count: { goals: number; reviews: number; }; department: null \| { code: string; id: string; name: string; }; }) & ({ id: string; orga...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.listReviewCycles({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/performance/cycles" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/performance/cycles/:cycleId

### Get Review Cycle

- SDK Method: `sdk.performance.getReviewCycle`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[read]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `cycleId` | `string` |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; reviews: (({ reviewerStaff: null | { displayName: JsonValue; id: JsonValue; }; staff: { displayName: string; employeeCode: JsonValue; id: string; jobTitle: JsonValue; }; }) & ({ id: string; organizationId: string; reviewNumber: string; cycleId: string; staffId: string; reviewerStaffId: null | string; status: "ACKNOWLEDGED" | "CALIBRATED" | "DRAFT" | "MANAGER_REVIEW" | "SELF_REVIEW" | "SHARED"; periodStart: string; periodEnd: string; metricsSnapshot: JsonValue; attendanceScore: number; workItemScore: number; productionScore: ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.performance.getReviewCycle("cycleId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/performance/cycles/{cycleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/performance/cycles/:cycleId/launch

### Launch Review Cycle

- SDK Method: `sdk.performance.launchReviewCycle`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[manageCycles]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `cycleId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffIds` | `string[]` | no | - |
| `requireSelfReview` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cycle` | `{ id: string; organizationId: string; code: string; name: string; description: null \| string; frequency: "AD_HOC" \| "ANNUAL" \| "MONTHLY" ...` | yes | - |
| `cycle.id` | `string` | yes | - |
| `cycle.organizationId` | `string` | yes | - |
| `cycle.code` | `string` | yes | - |
| `cycle.name` | `string` | yes | - |
| `cycle.description` | `string` | yes | nullable |
| `cycle.frequency` | `"AD_HOC" \| "ANNUAL" \| "MONTHLY" \| "PROBATION" \| "QUARTERLY" \| "WEEKLY"` | yes | enum: AD_HOC, ANNUAL, MONTHLY, PROBATION, QUARTERLY, WEEKLY |
| `cycle.status` | `"ACTIVE" \| "ARCHIVED" \| "CALIBRATING" \| "CLOSED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, CALIBRATING, CLOSED, DRAFT |
| `cycle.periodStart` | `string` | yes | - |
| `cycle.periodEnd` | `string` | yes | - |
| `cycle.selfReviewDueAt` | `string` | yes | nullable |
| `cycle.managerReviewDueAt` | `string` | yes | nullable |
| `cycle.departmentId` | `string` | yes | nullable |
| `cycle.competencyRubric` | `JsonValue` | yes | - |
| `cycle.weightsSnapshot` | `JsonValue` | yes | - |
| `cycle.createdByUserId` | `string` | yes | nullable |
| `cycle.closedAt` | `string` | yes | nullable |
| `cycle.createdAt` | `string` | yes | - |
| `cycle.updatedAt` | `string` | yes | - |
| `reviewsCreated` | `number` | yes | - |
| `reviews` | `({ id: string; organizationId: string; reviewNumber: string; cycleId: string; staffId: string; reviewerStaffId: null \| string; status: "A...` | yes | - |
| `reviews.id` | `string` | yes | - |
| `reviews.organizationId` | `string` | yes | - |
| `reviews.reviewNumber` | `string` | yes | - |
| `reviews.cycleId` | `string` | yes | - |
| `reviews.staffId` | `string` | yes | - |
| `reviews.reviewerStaffId` | `string` | yes | nullable |
| `reviews.status` | `"ACKNOWLEDGED" \| "CALIBRATED" \| "DRAFT" \| "MANAGER_REVIEW" \| "SELF_REVIEW" \| "SHARED"` | yes | enum: ACKNOWLEDGED, CALIBRATED, DRAFT, MANAGER_REVIEW, SELF_REVIEW, SHARED |
| `reviews.periodStart` | `string` | yes | - |
| `reviews.periodEnd` | `string` | yes | - |
| `reviews.metricsSnapshot` | `JsonValue` | yes | - |
| `reviews.attendanceScore` | `number` | yes | - |
| `reviews.workItemScore` | `number` | yes | - |
| `reviews.productionScore` | `number` | yes | - |
| `reviews.goalScore` | `number` | yes | - |
| `reviews.systemScore` | `number` | yes | - |
| `reviews.selfRatingScore` | `number` | yes | nullable |
| `reviews.selfCompetencyRatings` | `JsonValue` | yes | - |
| `reviews.selfSummary` | `string` | yes | nullable |
| `reviews.selfSubmittedAt` | `string` | yes | nullable |
| `reviews.managerRatingScore` | `number` | yes | nullable |
| `reviews.managerCompetencyRatings` | `JsonValue` | yes | - |
| `reviews.managerSummary` | `string` | yes | nullable |
| `reviews.strengths` | `string` | yes | nullable |
| `reviews.improvements` | `string` | yes | nullable |
| `reviews.actionPlan` | `string` | yes | nullable |
| `reviews.managerSubmittedAt` | `string` | yes | nullable |
| `reviews.calibratedByUserId` | `string` | yes | nullable |
| `reviews.calibratedAt` | `string` | yes | nullable |
| `reviews.calibrationNotes` | `string` | yes | nullable |
| `reviews.finalScore` | `number` | yes | - |
| `reviews.ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | yes | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `reviews.sharedAt` | `string` | yes | nullable |
| `reviews.acknowledgedAt` | `string` | yes | nullable |
| `reviews.staffAcknowledgementNote` | `string` | yes | nullable |
| `reviews.createdAt` | `string` | yes | - |
| `reviews.updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.launchReviewCycle("cycleId", {
  "staffIds": [
    "string"
  ],
  "requireSelfReview": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/cycles/{cycleId}/launch" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffIds": [
    "string"
  ],
  "requireSelfReview": true
}'
```

## POST /api/v1/performance/cycles/:cycleId/close

### Close Review Cycle

- SDK Method: `sdk.performance.closeReviewCycle`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[manageCycles]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `cycleId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `frequency` | `"AD_HOC" \| "ANNUAL" \| "MONTHLY" \| "PROBATION" \| "QUARTERLY" \| "WEEKLY"` | yes | enum: AD_HOC, ANNUAL, MONTHLY, PROBATION, QUARTERLY, WEEKLY |
| `status` | `"ACTIVE" \| "ARCHIVED" \| "CALIBRATING" \| "CLOSED" \| "DRAFT"` | yes | enum: ACTIVE, ARCHIVED, CALIBRATING, CLOSED, DRAFT |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `selfReviewDueAt` | `string` | yes | nullable |
| `managerReviewDueAt` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `competencyRubric` | `JsonValue` | yes | - |
| `weightsSnapshot` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `closedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.closeReviewCycle("cycleId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/cycles/{cycleId}/close" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/performance/reviews

### List Reviews

- SDK Method: `sdk.performance.listReviews`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[read]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `cycleId` | `string` | no | - |
| `staffId` | `string` | no | - |
| `reviewerStaffId` | `string` | no | - |
| `status` | `"ACKNOWLEDGED" \| "CALIBRATED" \| "DRAFT" \| "MANAGER_REVIEW" \| "SELF_REVIEW" \| "SHARED"` | no | enum: ACKNOWLEDGED, CALIBRATED, DRAFT, MANAGER_REVIEW, SELF_REVIEW, SHARED |
| `ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | no | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ cycle: { code: string; id: string; name: string; status: "ACTIVE" \| "ARCHIVED" \| "CALIBRATING" \| "CLOSED" \| "DRAFT"; }; reviewerStaff...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.listReviews({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/performance/reviews" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/performance/reviews/:reviewId

### Get Review

- SDK Method: `sdk.performance.getReview`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[read]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `reviewId` | `string` |

#### Response Type

```ts
({ cycle: { id: string; organizationId: string; code: string; name: string; description: null | string; frequency: "AD_HOC" | "ANNUAL" | "MONTHLY" | "PROBATION" | "QUARTERLY" | "WEEKLY"; status: "ACTIVE" | "ARCHIVED" | "CALIBRATING" | "CLOSED" | "DRAFT"; periodStart: string; periodEnd: string; selfReviewDueAt: null | string; managerReviewDueAt: null | string; departmentId: null | string; competencyRubric: JsonValue; weightsSnapshot: JsonValue; createdByUserId: null | string; closedAt: null | string; createdAt: string; updatedAt: string; }; reviewerStaff: null | { displayName: string; id: st...
```

#### TypeScript SDK Example

```ts
const result = await sdk.performance.getReview("reviewId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/performance/reviews/{reviewId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/performance/reviews/:reviewId/refresh-metrics

### Refresh Review Metrics

- SDK Method: `sdk.performance.refreshReviewMetrics`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[evaluate]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `reviewId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `reviewNumber` | `string` | yes | - |
| `cycleId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `reviewerStaffId` | `string` | yes | nullable |
| `status` | `"ACKNOWLEDGED" \| "CALIBRATED" \| "DRAFT" \| "MANAGER_REVIEW" \| "SELF_REVIEW" \| "SHARED"` | yes | enum: ACKNOWLEDGED, CALIBRATED, DRAFT, MANAGER_REVIEW, SELF_REVIEW, SHARED |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `metricsSnapshot` | `JsonValue` | yes | - |
| `attendanceScore` | `number` | yes | - |
| `workItemScore` | `number` | yes | - |
| `productionScore` | `number` | yes | - |
| `goalScore` | `number` | yes | - |
| `systemScore` | `number` | yes | - |
| `selfRatingScore` | `number` | yes | nullable |
| `selfCompetencyRatings` | `JsonValue` | yes | - |
| `selfSummary` | `string` | yes | nullable |
| `selfSubmittedAt` | `string` | yes | nullable |
| `managerRatingScore` | `number` | yes | nullable |
| `managerCompetencyRatings` | `JsonValue` | yes | - |
| `managerSummary` | `string` | yes | nullable |
| `strengths` | `string` | yes | nullable |
| `improvements` | `string` | yes | nullable |
| `actionPlan` | `string` | yes | nullable |
| `managerSubmittedAt` | `string` | yes | nullable |
| `calibratedByUserId` | `string` | yes | nullable |
| `calibratedAt` | `string` | yes | nullable |
| `calibrationNotes` | `string` | yes | nullable |
| `finalScore` | `number` | yes | - |
| `ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | yes | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `sharedAt` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `staffAcknowledgementNote` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.refreshReviewMetrics("reviewId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/reviews/{reviewId}/refresh-metrics" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/performance/reviews/:reviewId/self-assessment

### Submit Self Assessment

- SDK Method: `sdk.performance.submitSelfAssessment`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[selfAssess]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `reviewId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `selfRatingScore` | `number` | yes | - |
| `selfCompetencyRatings` | `{ code: string; name?: string; score: number; comment?: string; }[]` | no | nullable |
| `selfCompetencyRatings.code` | `string` | yes | - |
| `selfCompetencyRatings.name` | `string` | no | - |
| `selfCompetencyRatings.score` | `number` | yes | - |
| `selfCompetencyRatings.comment` | `string` | no | - |
| `selfSummary` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `reviewNumber` | `string` | yes | - |
| `cycleId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `reviewerStaffId` | `string` | yes | nullable |
| `status` | `"ACKNOWLEDGED" \| "CALIBRATED" \| "DRAFT" \| "MANAGER_REVIEW" \| "SELF_REVIEW" \| "SHARED"` | yes | enum: ACKNOWLEDGED, CALIBRATED, DRAFT, MANAGER_REVIEW, SELF_REVIEW, SHARED |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `metricsSnapshot` | `JsonValue` | yes | - |
| `attendanceScore` | `number` | yes | - |
| `workItemScore` | `number` | yes | - |
| `productionScore` | `number` | yes | - |
| `goalScore` | `number` | yes | - |
| `systemScore` | `number` | yes | - |
| `selfRatingScore` | `number` | yes | nullable |
| `selfCompetencyRatings` | `JsonValue` | yes | - |
| `selfSummary` | `string` | yes | nullable |
| `selfSubmittedAt` | `string` | yes | nullable |
| `managerRatingScore` | `number` | yes | nullable |
| `managerCompetencyRatings` | `JsonValue` | yes | - |
| `managerSummary` | `string` | yes | nullable |
| `strengths` | `string` | yes | nullable |
| `improvements` | `string` | yes | nullable |
| `actionPlan` | `string` | yes | nullable |
| `managerSubmittedAt` | `string` | yes | nullable |
| `calibratedByUserId` | `string` | yes | nullable |
| `calibratedAt` | `string` | yes | nullable |
| `calibrationNotes` | `string` | yes | nullable |
| `finalScore` | `number` | yes | - |
| `ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | yes | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `sharedAt` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `staffAcknowledgementNote` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.submitSelfAssessment("reviewId", {
  "selfRatingScore": 1,
  "selfCompetencyRatings": [
    {
      "code": "string",
      "name": "Acme Operations",
      "score": 1,
      "comment": "string"
    }
  ],
  "selfSummary": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/reviews/{reviewId}/self-assessment" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "selfRatingScore": 1,
  "selfCompetencyRatings": [
    {
      "code": "string",
      "name": "Acme Operations",
      "score": 1,
      "comment": "string"
    }
  ],
  "selfSummary": "string"
}'
```

## POST /api/v1/performance/reviews/:reviewId/manager-evaluation

### Submit Manager Evaluation

- SDK Method: `sdk.performance.submitManagerEvaluation`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[evaluate]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `reviewId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `managerRatingScore` | `number` | yes | - |
| `managerCompetencyRatings` | `{ code: string; name?: string; score: number; comment?: string; }[]` | no | nullable |
| `managerCompetencyRatings.code` | `string` | yes | - |
| `managerCompetencyRatings.name` | `string` | no | - |
| `managerCompetencyRatings.score` | `number` | yes | - |
| `managerCompetencyRatings.comment` | `string` | no | - |
| `managerSummary` | `string` | no | nullable |
| `strengths` | `string` | no | nullable |
| `improvements` | `string` | no | nullable |
| `actionPlan` | `string` | no | nullable |
| `systemWeightPct` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `reviewNumber` | `string` | yes | - |
| `cycleId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `reviewerStaffId` | `string` | yes | nullable |
| `status` | `"ACKNOWLEDGED" \| "CALIBRATED" \| "DRAFT" \| "MANAGER_REVIEW" \| "SELF_REVIEW" \| "SHARED"` | yes | enum: ACKNOWLEDGED, CALIBRATED, DRAFT, MANAGER_REVIEW, SELF_REVIEW, SHARED |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `metricsSnapshot` | `JsonValue` | yes | - |
| `attendanceScore` | `number` | yes | - |
| `workItemScore` | `number` | yes | - |
| `productionScore` | `number` | yes | - |
| `goalScore` | `number` | yes | - |
| `systemScore` | `number` | yes | - |
| `selfRatingScore` | `number` | yes | nullable |
| `selfCompetencyRatings` | `JsonValue` | yes | - |
| `selfSummary` | `string` | yes | nullable |
| `selfSubmittedAt` | `string` | yes | nullable |
| `managerRatingScore` | `number` | yes | nullable |
| `managerCompetencyRatings` | `JsonValue` | yes | - |
| `managerSummary` | `string` | yes | nullable |
| `strengths` | `string` | yes | nullable |
| `improvements` | `string` | yes | nullable |
| `actionPlan` | `string` | yes | nullable |
| `managerSubmittedAt` | `string` | yes | nullable |
| `calibratedByUserId` | `string` | yes | nullable |
| `calibratedAt` | `string` | yes | nullable |
| `calibrationNotes` | `string` | yes | nullable |
| `finalScore` | `number` | yes | - |
| `ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | yes | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `sharedAt` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `staffAcknowledgementNote` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.submitManagerEvaluation("reviewId", {
  "managerRatingScore": 1,
  "managerCompetencyRatings": [
    {
      "code": "string",
      "name": "Acme Operations",
      "score": 1,
      "comment": "string"
    }
  ],
  "managerSummary": "string",
  "strengths": "string",
  "improvements": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/reviews/{reviewId}/manager-evaluation" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "managerRatingScore": 1,
  "managerCompetencyRatings": [
    {
      "code": "string",
      "name": "Acme Operations",
      "score": 1,
      "comment": "string"
    }
  ],
  "managerSummary": "string",
  "strengths": "string",
  "improvements": "string"
}'
```

## POST /api/v1/performance/reviews/:reviewId/calibrate

### Calibrate Review

- SDK Method: `sdk.performance.calibrateReview`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[calibrate]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `reviewId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `finalScore` | `number` | no | - |
| `ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | no | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `calibrationNotes` | `string` | no | nullable |
| `shareWithStaff` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `reviewNumber` | `string` | yes | - |
| `cycleId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `reviewerStaffId` | `string` | yes | nullable |
| `status` | `"ACKNOWLEDGED" \| "CALIBRATED" \| "DRAFT" \| "MANAGER_REVIEW" \| "SELF_REVIEW" \| "SHARED"` | yes | enum: ACKNOWLEDGED, CALIBRATED, DRAFT, MANAGER_REVIEW, SELF_REVIEW, SHARED |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `metricsSnapshot` | `JsonValue` | yes | - |
| `attendanceScore` | `number` | yes | - |
| `workItemScore` | `number` | yes | - |
| `productionScore` | `number` | yes | - |
| `goalScore` | `number` | yes | - |
| `systemScore` | `number` | yes | - |
| `selfRatingScore` | `number` | yes | nullable |
| `selfCompetencyRatings` | `JsonValue` | yes | - |
| `selfSummary` | `string` | yes | nullable |
| `selfSubmittedAt` | `string` | yes | nullable |
| `managerRatingScore` | `number` | yes | nullable |
| `managerCompetencyRatings` | `JsonValue` | yes | - |
| `managerSummary` | `string` | yes | nullable |
| `strengths` | `string` | yes | nullable |
| `improvements` | `string` | yes | nullable |
| `actionPlan` | `string` | yes | nullable |
| `managerSubmittedAt` | `string` | yes | nullable |
| `calibratedByUserId` | `string` | yes | nullable |
| `calibratedAt` | `string` | yes | nullable |
| `calibrationNotes` | `string` | yes | nullable |
| `finalScore` | `number` | yes | - |
| `ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | yes | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `sharedAt` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `staffAcknowledgementNote` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.calibrateReview("reviewId", {
  "finalScore": 1,
  "ratingTier": "DEVELOPING",
  "calibrationNotes": "string",
  "shareWithStaff": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/reviews/{reviewId}/calibrate" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "finalScore": 1,
  "ratingTier": "DEVELOPING",
  "calibrationNotes": "string",
  "shareWithStaff": true
}'
```

## POST /api/v1/performance/reviews/:reviewId/acknowledge

### Acknowledge Review

- SDK Method: `sdk.performance.acknowledgeReview`
- Auth Mode: `organization`
- Required Permissions: `performanceReview:[selfAssess]`
- Controller: `PerformanceController` (`apps/api/src/performance/performance.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `reviewId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `note` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `reviewNumber` | `string` | yes | - |
| `cycleId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `reviewerStaffId` | `string` | yes | nullable |
| `status` | `"ACKNOWLEDGED" \| "CALIBRATED" \| "DRAFT" \| "MANAGER_REVIEW" \| "SELF_REVIEW" \| "SHARED"` | yes | enum: ACKNOWLEDGED, CALIBRATED, DRAFT, MANAGER_REVIEW, SELF_REVIEW, SHARED |
| `periodStart` | `string` | yes | - |
| `periodEnd` | `string` | yes | - |
| `metricsSnapshot` | `JsonValue` | yes | - |
| `attendanceScore` | `number` | yes | - |
| `workItemScore` | `number` | yes | - |
| `productionScore` | `number` | yes | - |
| `goalScore` | `number` | yes | - |
| `systemScore` | `number` | yes | - |
| `selfRatingScore` | `number` | yes | nullable |
| `selfCompetencyRatings` | `JsonValue` | yes | - |
| `selfSummary` | `string` | yes | nullable |
| `selfSubmittedAt` | `string` | yes | nullable |
| `managerRatingScore` | `number` | yes | nullable |
| `managerCompetencyRatings` | `JsonValue` | yes | - |
| `managerSummary` | `string` | yes | nullable |
| `strengths` | `string` | yes | nullable |
| `improvements` | `string` | yes | nullable |
| `actionPlan` | `string` | yes | nullable |
| `managerSubmittedAt` | `string` | yes | nullable |
| `calibratedByUserId` | `string` | yes | nullable |
| `calibratedAt` | `string` | yes | nullable |
| `calibrationNotes` | `string` | yes | nullable |
| `finalScore` | `number` | yes | - |
| `ratingTier` | `"DEVELOPING" \| "EXCEEDS" \| "MEETS" \| "MEETS_PLUS" \| "NEEDS_IMPROVEMENT"` | yes | enum: DEVELOPING, EXCEEDS, MEETS, MEETS_PLUS, NEEDS_IMPROVEMENT |
| `sharedAt` | `string` | yes | nullable |
| `acknowledgedAt` | `string` | yes | nullable |
| `staffAcknowledgementNote` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.performance.acknowledgeReview("reviewId", {
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/performance/reviews/{reviewId}/acknowledge" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "note": "string"
}'
```
