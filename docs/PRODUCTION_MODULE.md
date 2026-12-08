# Scace Production Module — Complete Architecture & API Reference

> **Purpose**: Comprehensive engineering, functional, and API reference for the `@scace/api` **Production Module** (`/api/v1/production/*`). This document contains every data model, enum, state machine, costing formula, permission rule, device branch-lock rule, and all **52 HTTP endpoints** (plus companion reporting, storage, order-planning, and workforce integrations) needed to build a full standalone Production Web, Mobile, or Shop-Floor Kiosk application.

---

## Table of Contents

1. [Module Architecture & App Surfaces](#1-module-architecture--app-surfaces)
2. [Authentication, Headers, Billing Gates & Device Isolation](#2-authentication-headers-billing-gates--device-isolation)
3. [RBAC Permission Matrix & OAuth2 Scopes](#3-rbac-permission-matrix--oauth2-scopes)
4. [Data Model & Prisma Enums Reference](#4-data-model--prisma-enums-reference)
5. [Core Domain Mechanics & State Machines](#5-core-domain-mechanics--state-machines)
   - [5.1 Production Batch Lifecycle](#51-production-batch-lifecycle)
   - [5.2 Routing Operations, Timers & QC Gates](#52-routing-operations-timers--qc-gates)
   - [5.3 Multi-Level BOMs, Scrap & Sub-Assembly Explosion](#53-multi-level-boms-scrap--sub-assembly-explosion)
   - [5.4 Material Reservations, Bulk Units, FEFO/FIFO & Expiry Policy](#54-material-reservations-bulk-units-fefofifo--expiry-policy)
   - [5.5 Capacity Scheduling, Shift Coverage & Work Items](#55-capacity-scheduling-shift-coverage--work-items)
   - [5.6 QC Quarantine, Final Release & MTO Order Synchronization](#56-qc-quarantine-final-release--mto-order-synchronization)
   - [5.7 Standard Costing, Overhead Formulas & Variance Decomposition](#57-standard-costing-overhead-formulas--variance-decomposition)
   - [5.8 Temporal Workflow Orchestration](#58-temporal-workflow-orchestration)
6. [Complete Endpoint Reference (52 Endpoints)](#6-complete-endpoint-reference-52-endpoints)
   - [6.1 Work Centers (4 Endpoints)](#61-work-centers-4-endpoints)
   - [6.2 Multi-Level Bills of Materials — BOMs (8 Endpoints)](#62-multi-level-bills-of-materials--boms-8-endpoints)
   - [6.3 Routings & Operation Templates (5 Endpoints)](#63-routings--operation-templates-5-endpoints)
   - [6.4 Production Batches, Lot Consumption & Traceability (10 Endpoints)](#64-production-batches-lot-consumption--traceability-10-endpoints)
   - [6.5 Scheduling & Work Center Dispatch (3 Endpoints)](#65-scheduling--work-center-dispatch-3-endpoints)
   - [6.6 Shop-Floor Operations & Time Logs (6 Endpoints)](#66-shop-floor-operations--time-logs-6-endpoints)
   - [6.7 Quality Control Checkpoints & Release Gate (3 Endpoints)](#67-quality-control-checkpoints--release-gate-3-endpoints)
   - [6.8 Costing, Variance, Close & Electronic Batch Record (4 Endpoints)](#68-costing-variance-close--electronic-batch-record-4-endpoints)
   - [6.9 Document Attachments & Proof Files (9 Endpoints)](#69-document-attachments--proof-files-9-endpoints)
7. [Companion Cross-Module Endpoints](#7-companion-cross-module-endpoints)
8. [Building a Production App: Screen Blueprint & UX Patterns](#8-building-a-production-app-screen-blueprint--ux-patterns)

---

## 1. Module Architecture & App Surfaces

All production routes live under the NestJS prefix **`/api/v1/production`** and are implemented across three controllers inside `apps/api/src/production/`:

| Controller | `@scace/sdk` Namespace | Route Group | Endpoints |
| --- | --- | --- | --- |
| `ProductionEngineeringController` | `sdk.engineering` | Work Centers, Multi-Level BOMs, BOM Explosion, Routings, Effective Variant Engineering | **18** |
| `ProductionController` | `sdk.production` | Batch CRUD, Release, Start, Lot Suggestion, Material Consumption, Completion, Cancel, Traceability, Batch Files | **13** |
| `ProductionExecutionController` | `sdk.production` | Scheduling, Dispatch Queue, Operations, Time Logs, Operation Files, QC Checkpoints & Release, QC Files, Costing, Batch Close, eBR | **22** |
| **Total** | | | **53** |

### Recommended Production App Surfaces

Depending on your product architecture, you can unify these views into one Production App with role-based navigation or split them into dedicated terminals:

| Screen / App Area | Primary Users | Core SDK Calls |
| --- | --- | --- |
| **Engineering Studio** | Manufacturing Engineers, Managers | `sdk.engineering.*` (`createWorkCenter`, `createBom`, `activateBom`, `explodeBomPost`, `createRouting`, `activateRouting`), `sdk.items.listItems` |
| **Production Planner & Schedule Board** | Plant Managers, Schedulers | `sdk.production.getScheduleOverview`, `getWorkCenterDispatchQueue`, `createBatch`, `releaseBatch`, `scheduleBatch` |
| **Shop-Floor Operator Kiosk** | Machine Operators, Bakers, Crafters | `sdk.devices.*`, `sdk.production.startBatch`, `startOperation`, `pauseOperation`, `logTime`, `suggestLotsForBatch`, `consumeMaterials`, `completeOperation`, `completeBatch`, `addOperationFile` |
| **QA Inspection & Release Station** | Quality Inspectors, Supervisors | `sdk.production.listBatches({ status: "QC_HOLD" })`, `createQcCheckpoint`, `inspectQcCheckpoint`, `addQcCheckpointFile`, `qcReleaseBatch` |
| **Costing, Variance & eBR Compliance** | Cost Accountants, Auditors, Owners | `sdk.production.getBatchCosting`, `addCostEntry`, `closeBatch`, `getBatchTraceability`, `getElectronicBatchRecord`, `sdk.reports.getProductionCostingReport` |

---

## 2. Authentication, Headers, Billing Gates & Device Isolation

Every endpoint in `/api/v1/production/*` is protected by:
1. `@RequireActiveOrganization()` — resolves active organization + user/service-principal permissions + billing state.
2. `@RequiredBillingFeature("production")` — verifies the organization's subscription plan includes the `"production"` feature and is not locked out.
3. `@RequiredOrgPermissions({ production: [...] })` — enforces granular RBAC / OAuth scope checks per route.

### 2.1 Supported Authentication Methods & Required Headers

| Auth Mode | Transport Headers | Best Used For |
| --- | --- | --- |
| **Better Auth Session** (Web SPA) | Cookie session (`credentials: "include"`) + `X-Organization-Id: <orgId>` | ERP/Engineering web console |
| **Bearer JWT / OAuth2 PKCE** (Mobile / External App) | `Authorization: Bearer <accessToken>` + `X-Organization-Id: <orgId>` | Android/iOS production app, external integrations |
| **Personal Access Token (PAT)** | `Authorization: Bearer scace_pat_<token>` + `X-Organization-Id: <orgId>` | Automation scripts, headless scanners |
| **Hardware Terminal / Floor Kiosk** | `Authorization: Bearer scace_dev_<credential>` + `X-Organization-Id: <orgId>` + `X-Device-Checkin-Token: <checkInToken>` | Shared factory floor tablets & weigh/QC stations |

#### `@scace/sdk` Initialization

```ts
import { createScaceClient } from "@scace/sdk";

// Option A: User / OAuth2 Bearer Session
const sdk = createScaceClient({ baseUrl: "https://api.scace.io" });
sdk.setBearerToken(accessToken);
sdk.setOrganizationId(organizationId);

// Option B: Shop-Floor Kiosk Terminal (Device Credential + Staff PIN Check-In)
const kioskSdk = createScaceClient({ baseUrl: "https://api.scace.io" });
const init = await kioskSdk.devices.initialize({ setupToken });
kioskSdk.setDeviceCredential(init.deviceCredential); // scace_dev_*
kioskSdk.setOrganizationId(init.device.organizationId);

// Operator unlocks kiosk with PIN or badge:
const checkIn = await kioskSdk.devices.checkIn({ staffId, pin });
kioskSdk.setDeviceCheckInToken(checkIn.checkInToken);
```

### 2.2 Device Branch Isolation & Check-In Enforcement

- **Operator Check-In Gate**: When authenticating with `scace_dev_*` (and `deviceRequiresUserCheckIn !== false`), calling any production endpoint without a valid `X-Device-Checkin-Token` fails with **`403 Forbidden`**:
  ```json
  {
    "code": "DEVICE_CHECKIN_REQUIRED",
    "message": "An active staff user check-in is required on this device before performing actions. Check in via POST /api/v1/devices/check-in and include the X-Device-Checkin-Token header."
  }
  ```
- **Branch Lock Enforcement**: A registered device is bound to a specific `deviceLocationId`.
  - Globally in `OrganizationGuard`, passing a mismatched branch header is rejected (`403`).
  - Additionally, the following production execution endpoints explicitly verify `batch.locationId === tenant.deviceLocationId` and throw **`403 Forbidden`** if a terminal from Branch A attempts to act on a Batch belonging to Branch B:
    - `POST /api/v1/production/batches/:batchId/start`
    - `POST /api/v1/production/batches/:batchId/consume`
    - `POST /api/v1/production/batches/:batchId/complete`
    - `POST /api/v1/production/batches/:batchId/operations/:operationId/start`
    - `POST /api/v1/production/batches/:batchId/operations/:operationId/complete`

### 2.3 Billing Headers & Plan Lockouts

Every authenticated response includes billing metadata headers:
- `X-Scace-Billing-Status`: e.g. `TRIALING`, `ACTIVE`, `PAST_DUE`, `SUSPENDED`
- `X-Scace-Plan-Code`: active subscription plan code
- `X-Scace-Grace-Ends-At`: ISO timestamp (present only when `inGracePeriod` is `true`)

Error responses from billing guards:
- **`402 Payment Required`** (`code: "SUBSCRIPTION_LOCKED"`): Trial/subscription expired past grace period; includes `billingRecoveryPath: "/api/v1/billing/subscription"`.
- **`403 Forbidden`** (`code: "FEATURE_NOT_IN_PLAN"`, `featureKey: "production"`): Plan does not include the `production` module.

---

## 3. RBAC Permission Matrix & OAuth2 Scopes

The `production` RBAC resource in `apps/api/src/auth/permissions.ts` defines **10 granular actions**:
`read`, `create`, `update`, `release`, `schedule`, `consume`, `qc`, `costing`, `complete`, `cancel`.

For OAuth2 / PAT clients, token scopes use the format `production:<action>` (e.g., `production:read`, `production:consume`). Effective permissions are the intersection of the member's organization role and the token's `grantedScopes`.

| Action | `owner` | `admin` | `manager` | `member` | `viewer` | Endpoints Requiring This Action |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| `production:read` | Y | Y | Y | Y | Y | All `GET` endpoints, `POST /boms/:bomId/explode`, `POST /batches/:batchId/suggest-lots` |
| `production:create` | Y | Y | Y | Y | - | `POST /work-centers`, `POST /boms`, `POST /boms/:bomId/clone-version`, `POST /routings`, `POST /batches` |
| `production:update` | Y | Y | Y | Y | - | `PATCH /work-centers/:id`, `PATCH /boms/:id`, `POST /boms/:id/activate`, `PATCH /routings/:id`, `POST /routings/:id/activate`, `POST /batches/:id/start`, batch/operation file uploads/deletes, `POST .../operations/:opId/{start,pause,time-logs,complete}` |
| `production:release` | Y | Y | Y | - | - | `POST /batches/:batchId/release` |
| `production:schedule` | Y | Y | Y | - | - | `POST /batches/:batchId/schedule` |
| `production:consume` | Y | Y | Y | Y | - | `POST /batches/:batchId/consume` |
| `production:qc` | Y | Y | Y | - | - | `POST .../qc-checkpoints`, `POST .../qc-checkpoints/:id/inspect`, `POST|DELETE .../qc-checkpoints/:id/files`, `POST /batches/:batchId/qc-release` |
| `production:costing` | Y | Y | Y | - | - | `POST /batches/:batchId/cost-entries`, `POST /batches/:batchId/close` |
| `production:complete` | Y | Y | Y | Y | - | `POST /batches/:batchId/complete` |
| `production:cancel` | Y | Y | Y | - | - | `POST /batches/:batchId/cancel` |

> **Companion Permissions Often Needed in a Production App**:
> - `item:read` (item/pack lookup), `location:read` (branch selector), `inventory:read` (lot/balance lookup), `staff:read` (operator assignment), `storage:upload` / `storage:read` (presigned file upload & download), `workItem:read` / `workItem:update` / `workItem:logTime` (My Work Queue), `report:read` (`GET /api/v1/reports/production-costing`).

---

## 4. Data Model & Prisma Enums Reference

All records are tenant-isolated by `organizationId`.

### 4.1 Enumerations

| Enum | Values | Notes |
| --- | --- | --- |
| `WorkCenterStatus` | `ACTIVE`, `MAINTENANCE`, `ARCHIVED` *(schema also contains `INACTIVE`, `DECOMMISSIONED`)* | Engineering DTO accepts `ACTIVE`, `MAINTENANCE`, `ARCHIVED`. `ARCHIVED` sets `isActive: false` and cannot be assigned to routing operations. |
| `OverheadAllocationType` | `FIXED_PER_HOUR`, `PERCENT_OF_LABOR`, `PER_UNIT` | Controls how `WorkCenter.overheadRateCents` is applied (see Section 5.7). |
| `BomStatus` | `DRAFT`, `ACTIVE`, `REVISED`, `OBSOLETE` | Controller filters/creates `DRAFT`, `ACTIVE`, `OBSOLETE`. Only `ACTIVE` BOMs are picked as defaults or for sub-assembly explosion. |
| `BomIssueMethod` | `MANUAL`, `BACKFLUSH` | `MANUAL` requires explicit `/consume` calls; `BACKFLUSH` auto-consumes remaining quantities on operation or batch completion. |
| `SubAssemblyStrategy` | `CONSUME_STOCK_OR_EXPLODE`, `ALWAYS_EXPLODE`, `CONSUME_STOCK_ONLY`, `MAKE_TO_STOCK` | DTO validates the first three. Controls whether sub-assembly components use on-hand stock, explode into child BOMs/batches, or only consume stock. |
| `RoutingStatus` | `DRAFT`, `ACTIVE`, `ARCHIVED`, `OBSOLETE` | Controller accepts `DRAFT`, `ACTIVE`, `OBSOLETE`. Cannot edit `operations` while `ACTIVE`; `OBSOLETE` cannot be edited. |
| `ProductionBatchStatus` | `PLANNED`, `RELEASED`, `IN_PROGRESS`, `QC_HOLD`, `COMPLETED`, `CLOSED`, `CANCELLED` | Main batch lifecycle state. |
| `ProductionPriority` | `LOW`, `NORMAL`, `HIGH`, `URGENT` | Used for queue sorting (`URGENT=4, HIGH=3, NORMAL=2, LOW=1`) and `WorkItem` priority mapping. |
| `ProductionQcStatus` | `NOT_REQUIRED`, `PENDING`, `PASSED`, `FAILED`, `WAIVED` | Aggregate batch quality status. |
| `ProductionOperationStatus` | `PENDING`, `SCHEDULED`, `READY`, `IN_PROGRESS`, `PAUSED`, `QC_PENDING`, `COMPLETED`, `SKIPPED`, `CANCELLED` | Active execution uses `PENDING`, `READY`, `IN_PROGRESS`, `PAUSED`, `QC_PENDING`, `COMPLETED`, `SKIPPED`. |
| `ProductionQcCheckpointType` | `IN_PROCESS`, `FINAL_RELEASE` | Defaults to `IN_PROCESS` when linked to `productionOperationId`, otherwise `FINAL_RELEASE`. |
| `ProductionQcCheckpointStatus` | `PENDING`, `PASSED`, `FAILED`, `WAIVED` | Individual QC checkpoint status. |
| `ProductionCostCategory` | `MATERIAL`, `LABOR`, `MACHINE`, `OVERHEAD`, `SCRAP`, `ADJUSTMENT` | Categories for manual `ProductionCostEntry` adjustments. |

### 4.2 Core Models Summary

| Model (`@@map`) | Key Fields | Uniqueness & Relations |
| --- | --- | --- |
| `WorkCenter` (`work_center`) | `id`, `code`, `name`, `locationId`, `status`, `dailyCapacityMinutes` (480), `hourlyLaborRateCents`, `hourlyMachineRateCents`, `overheadRateCents`, `overheadType`, `isActive`, `metadata` | `@@unique([organizationId, code])`; belongs to `Location`; referenced by `RoutingOperation`, `ProductionOperation`, `ProductionTimeLog`, `StaffShift`, `WorkItem`, `RegisteredDevice`. |
| `BillOfMaterial` (`bill_of_material`) | `id`, `itemId`, `packId`, `code`, `name`, `version`, `yieldQty`, `status`, `isDefault`, `effectiveFrom`, `effectiveTo`, `standardOverheadCents`, `approvedByUserId`, `approvedAt` | `@@unique([organizationId, code])` *(see Note below)*; has many `BomLine` and `ProductionBatch`. |
| `BomLine` (`bom_line`) | `id`, `bomId`, `lineNumber`, `componentItemId`, `packId`, `unitsPerPack`, `quantity`, `baseQuantity`, `scrapBps`, `issueMethod`, `subAssemblyStrategy`, `operationSequence`, `isOptional` | Child of `BillOfMaterial`; references component `Item` and optional `ItemPack`. |
| `Routing` (`routing`) | `id`, `itemId`, `code`, `name`, `version`, `status`, `isDefault`, `effectiveFrom`, `effectiveTo` | `@@unique([organizationId, code])` *(see Note below)*; has many `RoutingOperation`. |
| `RoutingOperation` (`routing_operation`) | `id`, `routingId`, `workCenterId`, `sequence`, `operationCode`, `name`, `setupMinutes`, `runMinutesPerUnit` (`Float`), `requiresQcGate`, `qcChecklistTemplate`, `instructions` | `@@unique([routingId, sequence])`. |
| `ProductionBatch` (`production_batch`) | `id`, `batchNumber`, `locationId`, `outputItemId`, `bomId`, `routingId`, `orderId`, `orderLineId`, `orderFulfillmentId`, `parentBatchId`, `status`, `priority`, `qcStatus`, `plannedOutputQty`, `actualOutputQty`, `scrapQty`, `outputLotId`, `scheduledStartAt`, `scheduledEndAt`, `releasedAt`, `startedAt`, `completedAt`, `qcReleasedAt`, `closedAt`, `cancelledAt`, `requiresFinalQcRelease`, `standard*CostCents`, `actual*CostCents`, `costVarianceCents` | `@@unique([organizationId, batchNumber])`; self-relates via `parentBatch`/`childBatches`; owns `reservations`, `operations`, `timeLogs`, `qcCheckpoints`, `costEntries`, `consumptions`, `documentAttachments`. |
| `ProductionMaterialReservation` (`production_material_reservation`) | `id`, `productionBatchId`, `bomLineId`, `itemId`, `packId`, `locationId`, `stockLotId`, `unitsPerPack`, `requiredBaseQty`, `scrapAllowanceQty`, `reservedBaseQty`, `issuedBaseQty`, `issueMethod`, `subAssemblyStrategy`, `allocationStrategy`, `operationSequence`, `isReleased` | Tracks planned vs reserved vs issued quantities per BOM requirement. |
| `ProductionOperation` (`production_operation`) | `id`, `productionBatchId`, `routingOperationId`, `workCenterId`, `assignedStaffId`, `sequence`, `operationCode`, `name`, `status`, `plannedSetupMinutes`, `plannedRunMinutes`, `actualSetupMinutes`, `actualRunMinutes`, `plannedQty`, `completedQty`, `scrapQty`, `scheduledStartAt`, `scheduledEndAt`, `actualStartAt`, `actualEndAt`, `operatorSignOffUserId`, `signedOffAt`, `backflushedAt`, `requiresQcGate`, `instructions` | `@@unique([productionBatchId, sequence])`. |
| `ProductionTimeLog` (`production_time_log`) | `id`, `productionBatchId`, `productionOperationId`, `workCenterId`, `staffId`, `userId`, `logType` (`SETUP`/`RUN`/`REWORK`), `startedAt`, `endedAt`, `durationMinutes`, snapshot rate fields, `laborCostCents`, `machineCostCents`, `overheadCostCents` | Open timers have `endedAt = null` and `durationMinutes = 0` until stopped. |
| `ProductionQcCheckpoint` (`production_qc_checkpoint`) | `id`, `productionBatchId`, `productionOperationId`, `checkpointType`, `code`, `name`, `status`, `checklistTemplate`, `checklistResults`, `disposition`, `notes`, `inspectorUserId`, `inspectedAt` | Supports attachments via `documentAttachments`. |
| `ProductionCostEntry` (`production_cost_entry`) | `id`, `productionBatchId`, `category`, `description`, `quantity`, `unitCostCents`, `totalCostCents`, `isStandard`, `createdByUserId` | Manual cost adjustments (`isStandard = false`). |
| `ProductionConsumption` (`production_consumption`) | `id`, `productionBatchId`, `productionOperationId`, `itemId`, `locationId`, `packId`, `stockLotId`, `unitsPerPack`, `packQty`, `looseBaseQty`, `consumedBaseQty`, `unitCostCents`, `totalCostCents`, `allocationStrategy`, `consumedByUserId`, `consumedAt` | Immutable lot-level consumption ledger linked to `StockLot` and `StockMovement`. |

> **Schema Note on BOM & Routing `code` Uniqueness**: In `packages/db/prisma/schema.prisma`, `BillOfMaterial` and `Routing` currently declare `@@unique([organizationId, code])` while also storing a `version` integer (`cloneBomVersion` increments `version` using the same `source.code`). Until that unique index is expanded to `[organizationId, code, version]` in Prisma, creating or cloning a second revision with an identical `code` will hit PostgreSQL unique constraint `P2002` (unless distinct revision codes such as `BOM-CAKE-V2` are used or the schema constraint is updated).

---

## 5. Core Domain Mechanics & State Machines

### 5.1 Production Batch Lifecycle

```
                         +---> [CANCELLED]  (only if consumptions == 0 && timeLogs == 0)
                         |
[PLANNED] --release()--> [RELEASED] --start() / consume() / startOp()--> [IN_PROGRESS]
   |                                                                          |
   +---------------------- start() / consume() / complete() ------------------+
                                                                              |
                         +----------------------------------------------------+
                         |  completeBatch()
                         v
      +------------------+------------------+
      | (Open/Failed QC checkpoints OR      | (No open/failed QC checkpoints AND
      |  requiresFinalQcRelease && 0 CPs)   |  !(requiresFinalQcRelease && 0 CPs))
      v                                     v
  [QC_HOLD]                            [COMPLETED] <-------+
   - StockLot.quarantinedQty = output       |              |
   - StockLot.onHandQty = 0                 |              |
   - StockBalance NOT credited              |              |
      |                                     |              |
      +-- qcReleaseBatch(QUARANTINE) -> stays QC_HOLD (qcStatus: FAILED)
      +-- qcReleaseBatch(SCRAP)      -> [COMPLETED] (qcStatus: FAILED, actualOutputQty=0, scrapQty += quarantined)
      +-- qcReleaseBatch(RELEASE) -------------------------+
                                            |
                                            | closeBatch()
                                            v
                                         [CLOSED]
```

**Key Transition Rules**:
- **Auto-start convenience**: Calling `consumeMaterials`, `startOperation`, `completeOperation`, or `completeBatch` on a `PLANNED` or `RELEASED` batch automatically transitions the batch to `IN_PROGRESS` and stamps `startedAt`.
- **Optimistic Concurrency**: `startBatch`, `completeBatch`, and `cancelBatch` use atomic `updateMany` with `where: { status: existing.status }`, returning **`409 Conflict`** if another worker modified the batch concurrently.
- **Cancellation Guardrail**: `cancelBatch` is permitted from `PLANNED`, `RELEASED`, or `IN_PROGRESS`, **only** when `consumptions === 0` and `timeLogs === 0`. Cancelling releases unused `ProductionMaterialReservation` quantities back to `StockBalance.reservedQty` and calls `markOrderLinkedBatchAttentionInTx` (setting any linked `Order.planningStatus = PENDING_REVIEW`).
- **Financial Close**: `closeBatch` is only allowed from `COMPLETED`, releases any residual un-released reservations, runs final cost recalculation, and sets `status = CLOSED` + `closedAt`.

---

### 5.2 Routing Operations, Timers & QC Gates

When a batch is created with a routing, `ProductionOperation` rows are copied from `RoutingOperation` in `PENDING` status:
- `plannedRunMinutes = Math.ceil(op.runMinutesPerUnit * Math.max(1, plannedOutputQty))`

**Sequence Progression**:
1. `releaseBatch` or `startBatch` promotes the **first operation** (`sequence` lowest) from `PENDING` -> `READY`.
2. `startOperation`: Allowed when operation is `PENDING`, `READY`, or `PAUSED` (and batch is `PLANNED`, `RELEASED`, or `IN_PROGRESS`). Moves operation to `IN_PROGRESS` and stamps `actualStartAt`.
3. `pauseOperation`: Allowed only from `IN_PROGRESS`; sets status to `PAUSED`.
4. `logTime`:
   - Can start an **open timer** (`endedAt: null`, `durationMinutes: 0`), stop an existing timer via `timeLogId`, or log a **completed manual entry** (`durationMinutes` or `startedAt + endedAt`).
   - Snapshots `WorkCenter` rates (`hourlyLaborRateCents`, `hourlyMachineRateCents`, `overheadRateCents`, `overheadType`) onto `ProductionTimeLog` at creation time.
   - Rolls up `actualSetupMinutes` (`logType === "SETUP"`) and `actualRunMinutes` (`logType !== "SETUP"`) onto `ProductionOperation` and recalculates batch costing.
5. `completeOperation`:
   - Cannot be called if already `COMPLETED` or `SKIPPED`.
   - **Auto-closes open timers** (`endedAt === null`) on that operation, calculating `Math.max(1, Math.round((now - startedAt) / 60000))` minutes and costs.
   - **Backflushes materials** (unless `backflushMaterials: false`) for all `BACKFLUSH` BOM reservations where `operationSequence === op.sequence`, setting `backflushedAt`.
   - **Evaluates QC Gate**:
     - If `op.requiresQcGate === true` and the operation has 0 checkpoints, auto-creates checkpoint `QC-OP-<sequence>` (`IN_PROCESS`, `PENDING`, copying `routingOperation.qcChecklistTemplate`).
     - If any checkpoint on the operation is neither `PASSED` nor `WAIVED`, sets operation `status = QC_PENDING` (blocking automatic progression to the next operation!).
     - Otherwise sets operation `status = COMPLETED` and promotes the next `PENDING` operation (`sequence > op.sequence`) to `READY`.
6. **Automatic Gate Unlock on `inspectQcCheckpoint`**:
   - When an inspector marks a checkpoint linked to a `QC_PENDING` operation as `PASSED` or `WAIVED`, if **all** checkpoints on that operation are now `PASSED`/`WAIVED`, the operation automatically transitions to `COMPLETED` and the next `PENDING` operation becomes `READY`.

---

### 5.3 Multi-Level BOMs, Scrap & Sub-Assembly Explosion

Each `BomLine` defines:
- `quantity` (in pack units if `packId` is provided, else base units) -> stored as `baseQuantity = quantity * unitsPerPack`.
- `scrapBps` (0–9999 basis points, where `10000` = 100%).
- `issueMethod`: `MANUAL` or `BACKFLUSH`.
- `subAssemblyStrategy`:
  - `CONSUME_STOCK_OR_EXPLODE` *(default)*: Checks unreserved stock `(onHandQty - reservedQty)` at `locationId`; only explodes/spawns child production for the shortfall `Math.max(0, grossRequired - onHandAvailable)`.
  - `ALWAYS_EXPLODE`: Always explodes / spawns child sub-assembly production for the full `grossRequired`.
  - `CONSUME_STOCK_ONLY`: Never explodes into child BOM/batches; treats component as direct stock consumption.

**Scaling & Scrap Formula** (used identically in `explodeBom` and `createBatch`):
```ts
const scale = targetOutputQty / Math.max(1, bom.yieldQty);
const netRequiredBaseQty = Math.max(1, Math.ceil(line.baseQuantity * scale));
const scrapAllowanceBaseQty =
  line.scrapBps > 0 ? Math.ceil((netRequiredBaseQty * line.scrapBps) / 10000) : 0;
const grossRequiredBaseQty = netRequiredBaseQty + scrapAllowanceBaseQty;
```

- **Circular Reference Protection**: `explodeBom` tracks `visitedItemPath`; self-referencing or cyclic BOMs return `400 Bad Request` (`Circular BOM reference detected involving SKU "..."`).
- **Leaf Costing**: `explodeBom` calculates `leafMaterialCostCents` by summing `standardTotalCostCents` for non-exploded items (and stock-consumed portions), preventing double-counting of exploded sub-assemblies, then adds optional `routing` conversion costs (`labor + machine + overhead`).
- **Recursive Sub-Assembly Batch Creation**: Passing `autoCreateSubAssemblyBatches: true` to `POST /batches` recursively spawns child batches named `<parentBatchNumber>-SUB1`, `<parentBatchNumber>-SUB2`, etc. with `parentBatchId` set and `requiresFinalQcRelease: false`.

---

### 5.4 Material Reservations, Bulk Units, FEFO/FIFO & Expiry Policy

1. **Reservation on `releaseBatch`**:
   - Iterates `ProductionMaterialReservation` rows (`isReleased = false`).
   - Needed to reserve = `requiredBaseQty - issuedBaseQty - reservedBaseQty`.
   - If `strictReserve` is `true` *(default)* and `!item.allowNegativeStock` and unreserved `(StockBalance.onHandQty - StockBalance.reservedQty) < needed`, throws **`400 Bad Request`**.
   - If `strictReserve: false`, reserves whatever is available (`Math.min(needed, available)`).
   - Increments both `StockBalance.reservedQty` and `ProductionMaterialReservation.reservedBaseQty`.

2. **Bulk Pack / Loose Quantity Normalization (`normalizeBulkQuantity`)**:
   - On `/suggest-lots` and `/consume`, specify either:
     - `baseQty` (integer >= 1), **OR**
     - `packQty` / `looseBaseQty` (non-negative integers; if `packId` is provided, `totalBaseQty = packQty * pack.unitsPerPack + looseBaseQty`).
   - If both `packQty`/`looseBaseQty` and `baseQty` are provided and do not match, returns **`400 Bad Request`** (`Ambiguous ...`).

3. **Lot Selection & Expiry Enforcement**:
   - **Manual (`stockLotId`)**: Validates lot belongs to `itemId` & `locationId`, has `onHandQty >= totalBaseQty`, and is not expired unless `includeExpired: true`.
   - **Automatic (`FEFO` or `FIFO`)**: Uses `reqLine.allocationStrategy`, falling back to `item.lotAllocationStrategy`, defaulting to `FEFO`.
     - `FEFO` sorts by `expiresAt ASC` (nulls last), then `createdAt ASC`, then `id ASC`.
     - `FIFO` sorts by `createdAt ASC`, then `id ASC`.
   - **Organization Expiry Policy (`ExpiryEnforcementMode`)**: If the organization enforces `BLOCK_EXPIRED`, passing `includeExpired: true` is rejected with **`400 Bad Request`**.
   - **Atomic Deduction & Side Effects per Lot**:
     - Decrements `StockLot.onHandQty` and increments `StockLot.consumedQty` using atomic conditional `updateMany({ where: { onHandQty: { gte: takeQty } } })` (throws **`409 Conflict`** on concurrent depletion).
     - If `onHandQty` reaches `0` and `quarantinedQty === 0`, automatically marks any `OPEN` / `ACKNOWLEDGED` `StockExpiryAlert` rows for that lot as `RESOLVED`.
     - Releases matched `ProductionMaterialReservation.reservedBaseQty`, increments `issuedBaseQty`, decrements `StockBalance.onHandQty` & `reservedQty`, creates `StockMovement` (`PRODUCTION_CONSUMPTION`), and records `ProductionConsumption` with `unitCostCents` & `totalCostCents`.

4. **Backflushing & Unused Reservation Release**:
   - `completeOperation` backflushes `BACKFLUSH` lines matching `operationSequence` (remaining = `requiredBaseQty - issuedBaseQty`).
   - `completeBatch` (unless `backflushRemaining: false`) backflushes all remaining `BACKFLUSH` lines across the batch, then releases all remaining `reservedBaseQty` back to `StockBalance.reservedQty` (`isReleased = true`).

---

### 5.5 Capacity Scheduling, Shift Coverage & Work Items

`POST /api/v1/production/batches/:batchId/schedule` schedules every operation sequentially starting from `startAt ?? batch.scheduledStartAt ?? now`:

1. **Finite Capacity & Non-Overlap Placement**:
   - Duration per operation = `Math.max(1, plannedSetupMinutes + plannedRunMinutes)`.
   - Queries active operations (`PENDING`, `READY`, `IN_PROGRESS`, `PAUSED`, `QC_PENDING`) on the target `workCenterId` (excluding the current batch).
   - Ensures daily scheduled minutes do not exceed `WorkCenter.dailyCapacityMinutes` (unless the single operation exceeds `dailyCapacityMinutes`) and pushes `slotStart` past overlapping operations (`candidateStart = exEnd`). If a day overflows, advances to next UTC day at `08:00 UTC`.
2. **Shift Coverage & Skill Matching**:
   - Queries `StaffShift` (`PUBLISHED`, `CLAIMED`, `IN_PROGRESS`, `staffId != null`) matching `workCenterId`, `locationId`, and `requiredSkills`.
   - If `respectStaffShifts: true`, skips days without matching shift coverage (up to 60 days lookahead).
   - Emits `staffingWarnings[]` for any operation window not fully enclosed (`shift.startAt <= slotStart && shift.endAt >= slotEnd`) by a valid shift.
   - If `autoAssignOperators: true` and `op.assignedStaffId` is unset, assigns the first covering shift's `staffId`.
3. **Work Item Synchronization**:
   - If `createWorkItems: true`, creates or updates a linked `WorkItem` (`sourceType: PRODUCTION_OPERATION`, status `TODO` if operation is `READY` else `BACKLOG`, `staffShiftId`, `assignedStaffId`, `scheduledStartAt`, `scheduledEndAt`, `dueAt`, `estimatedMinutes`).

---

### 5.6 QC Quarantine, Final Release & MTO Order Synchronization

1. **On `completeBatch`**:
   - Evaluates hold gate:
     ```ts
     const hasOpenOrFailedQc =
       batch.qcCheckpoints.some(cp => cp.status === "PENDING" || cp.status === "FAILED") ||
       (batch.requiresFinalQcRelease && batch.qcCheckpoints.length === 0);
     const holdForQc = hasOpenOrFailedQc && batch.qcStatus !== "PASSED";
     ```
   - Computes `expiresAt` from explicit input or `outputItem.shelfLifeDays` (`computeExpiresAtFromShelfLife`).
   - Creates output `StockLot` (unless `createOutputLot: false`, default lot number `${batchNumber}-${outputItem.sku}`.slice(0, 80)):
     - **If `holdForQc === true`**: Batch becomes `QC_HOLD` (`qcStatus` = `FAILED` or `PENDING`). `StockLot.quarantinedQty = actualOutputQty`, `StockLot.onHandQty = 0`. **`StockBalance` is NOT incremented.**
     - **If `holdForQc === false`**: Batch becomes `COMPLETED` (`qcStatus` = `PASSED` if checkpoints exist else `NOT_REQUIRED`). `StockLot.onHandQty = actualOutputQty`, `StockLot.quarantinedQty = 0`. Credits `StockBalance` with `StockMovementType.PRODUCTION_OUTPUT`.

2. **On `qcReleaseBatch`** (allowed when batch is `QC_HOLD`, OR `COMPLETED` with `qcStatus === "PENDING"`):
   - `disposition: "RELEASE"`:
     - Blocked (`400`) if any checkpoint is `FAILED`.
     - Blocked (`400`) if any checkpoint is `PENDING` unless `waivePendingCheckpoints: true` (marks pending checkpoints `WAIVED`).
     - Moves `StockLot.quarantinedQty -> onHandQty`, credits `StockBalance` (`PRODUCTION_OUTPUT`), sets `status = COMPLETED`, `qcStatus = PASSED`, `qcReleasedAt`, `qcReleasedByUserId`.
   - `disposition: "SCRAP"`:
     - Zeroes `quarantinedQty`, increments `StockLot.consumedQty`, sets `status = COMPLETED`, `qcStatus = FAILED`, `actualOutputQty = 0`, increments `scrapQty`.
   - `disposition: "QUARANTINE"`:
     - Keeps batch in `QC_HOLD` with `qcStatus = FAILED`.

3. **Closed-Loop Order & Fulfillment Sync (`allocateProducedStockToLinkedOrderInTx`)**:
   - Whenever a batch finishes cleanly (`completeBatch` without QC hold, or `qcReleaseBatch` with `RELEASE`) and has `batch.orderId`:
     - Reserves newly produced stock onto the matching `OrderLine` (`orderLineId` or `itemId === outputItemId`), incrementing `OrderLine.reservedBaseQty`, `StockBalance.reservedQty`, and decrementing `OrderLine.productionRequiredBaseQty`.
     - Re-evaluates all order lines and open linked batches (`PLANNED`, `RELEASED`, `IN_PROGRESS`, `QC_HOLD`):
       - When all lines are covered and 0 open batches remain: sets `Order.planningStatus = READY`, `OrderFulfillment.status = READY` (`stockReserved = true`, `readyAt`), marks `OrderCapacityReservation.status = CONSUMED`, and auto-dispatches `NotificationEventType.PREORDER_READY` (email/SMS) if enabled on the fulfillment.
     - Conversely, `qcReleaseBatch(SCRAP)`, `qcReleaseBatch(QUARANTINE)`, or `cancelBatch` marks `Order.planningStatus = PENDING_REVIEW` so supervisors see the exception.

---

### 5.7 Standard Costing, Overhead Formulas & Variance Decomposition

Implemented in `apps/api/src/production/production-costing.utils.ts`. All monetary values are integer **cents**.

#### 1. Overhead Calculation (`computeOverheadCents`)
```ts
switch (overheadType) {
  case "FIXED_PER_HOUR":
    return Math.round((durationMinutes / 60) * overheadRateCents);
  case "PERCENT_OF_LABOR":
    // overheadRateCents is in basis points: 2500 = 25.00% of laborCostCents
    return Math.round((laborCostCents * overheadRateCents) / 10000);
  case "PER_UNIT":
    return Math.max(0, Math.round(units * overheadRateCents));
}
```

#### 2. Time Log Costs (`computeTimeLogCosts`)
- `laborCostCents = Math.round((durationMinutes / 60) * hourlyLaborRateCents)`
- `machineCostCents = Math.round((durationMinutes / 60) * hourlyMachineRateCents)`
- `overheadCostCents = computeOverheadCents(...)`

#### 3. Material Unit Cost Resolution
- **Standard Cost (`createBatch` / `explodeBom`)**: Uses `Item.costPriceCents` if `> 0`, otherwise falls back to preferred active `SupplierItem.unitCostCents`, else `0`.
- **Actual Consumed Lot Cost (`resolveLotUnitCostCents`)**: Priority order:
  1. `StockLot.unitCostCents` (if `> 0`)
  2. `Math.round(goodsReceiptLine.unitCostCents / Math.max(1, goodsReceiptLine.unitsPerPack))` (if `> 0`)
  3. `SupplierItem.unitCostCents` (if `> 0`)
  4. `Item.costPriceCents ?? 0`

#### 4. Actual Costing & Output Lot Valuation (`recalculateBatchCosting`)
- `actualMaterialCostCents = sum(consumptions.totalCostCents) + sum(manual MATERIAL entries)`
- `actualLaborCostCents = sum(timeLogs.laborCostCents) + sum(manual LABOR entries)`
- `actualMachineCostCents = sum(timeLogs.machineCostCents) + sum(manual MACHINE entries)`
- `actualOverheadCostCents = sum(timeLogs.overheadCostCents) + sum(manual OVERHEAD + ADJUSTMENT entries)`
- `grossActual = actualMaterial + actualLabor + actualMachine + actualOverhead`
- **Scrap Cost**: If explicit manual `SCRAP` entries exist (`> 0`), uses their sum; otherwise if `scrapQty > 0`, allocates proportionally: `Math.round((grossActual * scrapQty) / (actualOutputQty + scrapQty))`.
- `actualTotalCostCents = grossActual + manualScrap`
- `actualUnitCostCents = actualOutputQty > 0 ? Math.round(actualTotalCostCents / actualOutputQty) : 0` (automatically updates `outputLot.unitCostCents` when `> 0`).

#### 5. Variance Decomposition
All variances follow **Actual - Standard** (positive = unfavorable / over budget; negative = favorable / under budget):
- `materialPriceVarianceCents`: `sum((actualUnitCost - stdUnitCost) * actualQty)` across reserved BOM items
- `materialUsageVarianceCents`: `sum((actualQty - requiredBaseQty) * stdUnitCost)` + full cost of any unreserved/ad-hoc consumed items
- `laborEfficiencyVarianceCents`: `Math.round((actualMinutes - plannedMinutes) * (standardLaborCostCents / plannedMinutes))`
- `laborRateVarianceCents`: `(actualLaborCostCents - standardLaborCostCents) - laborEfficiencyVarianceCents`
- `machineVarianceCents`: `actualMachineCostCents - standardMachineCostCents`
- `overheadVarianceCents`: `actualOverheadCostCents - standardOverheadCostCents`
- `scrapVarianceCents`: `actualScrapCostCents`
- `totalVarianceCents`: `actualTotalCostCents - standardTotalCostCents`

---

### 5.8 Temporal Workflow Orchestration

When Temporal is enabled and the `PRODUCTION_BATCH` organization policy is active:
- `releaseBatch` fires `temporalService.startProductionBatchWorkflow` (`workflowId`: `<orgId>:PRODUCTION_BATCH:<batchId>`, `triggerSource: "BATCH_RELEASED"`).
- `completeOperation` signals `operationCompleted({ operationId })`.
- `completeBatch` signals `batchCompleted()`.
- Inside `productionBatchWorkflow` (`apps/api/src/temporal/workflows/commerce-operations.workflows.ts`), if `batchCompleted` is not received within `targetCompletionHours` (default **48 hours**), the workflow verifies batch status via DB activity and emits an organization notification (`PRODUCTION_BATCH_SLA_ALERT`) to `owner`, `admin`, and `manager` roles.
- Calls to Temporal are fire-and-forget (`void ...catch(() => undefined)`) so API endpoints remain responsive even if Temporal is offline.

---

## 6. Complete Endpoint Reference (52 Endpoints)

> **Conventions**:
> - Base URL: `/api/v1/production`
> - Pagination: Cursor-based (`limit` + `cursor` -> `{ organizationId, items, nextCursor }`).
> - Validation errors return **`400 Bad Request`**: `{ statusCode: 400, message: "...", issues: ZodIssue[] }`.
> - Not found records (or cross-org IDs due to tenant scoping) return **`404 Not Found`**.

---

### 6.1 Work Centers (4 Endpoints)

#### 1. Create Work Center
- **Endpoint**: `POST /api/v1/production/work-centers`
- **SDK**: `sdk.engineering.createWorkCenter(body)`
- **Permission**: `production:create`
- **Body Schema**:
  - `code`: `string` *(required, trimmed, 1–64 chars, `/^[A-Za-z0-9._-]+$/`, uppercased on save)*
  - `name`: `string` *(required, trimmed, 1–200 chars)*
  - `description`: `string | null` *(optional, max 1000)*
  - `locationId`: `string` *(required, must exist in org and be `ACTIVE`)*
  - `status`: `"ACTIVE" | "MAINTENANCE" | "ARCHIVED"` *(optional, default `"ACTIVE"`)*
  - `dailyCapacityMinutes`: `integer` *(optional, `1..1440`, default `480`)*
  - `hourlyLaborRateCents`: `integer` *(optional, `0..100000000`, default `0`)*
  - `hourlyMachineRateCents`: `integer` *(optional, `0..100000000`, default `0`)*
  - `overheadRateCents`: `integer` *(optional, `0..100000000`, default `0`)*
  - `overheadType`: `"FIXED_PER_HOUR" | "PERCENT_OF_LABOR" | "PER_UNIT"` *(optional, default `"FIXED_PER_HOUR"`)*
  - `metadata`: `Record<string, unknown> | null` *(optional)*
- **Errors**: `400` invalid payload or inactive location; `409` duplicate `code` in org.
- **Example Request**:
```json
{
  "code": "OVEN-01",
  "name": "Deck Oven Line 1",
  "locationId": "loc_main_bakery",
  "dailyCapacityMinutes": 600,
  "hourlyLaborRateCents": 1800,
  "hourlyMachineRateCents": 1200,
  "overheadRateCents": 2500,
  "overheadType": "PERCENT_OF_LABOR"
}
```
- **Example Response**:
```json
{
  "id": "wc_01abc",
  "organizationId": "org_123",
  "locationId": "loc_main_bakery",
  "code": "OVEN-01",
  "name": "Deck Oven Line 1",
  "description": null,
  "status": "ACTIVE",
  "dailyCapacityMinutes": 600,
  "hourlyLaborRateCents": 1800,
  "hourlyMachineRateCents": 1200,
  "overheadRateCents": 2500,
  "overheadType": "PERCENT_OF_LABOR",
  "isActive": true,
  "metadata": null,
  "location": { "id": "loc_main_bakery", "code": "MAIN", "name": "Main Plant", "type": "WAREHOUSE" }
}
```

#### 2. List Work Centers
- **Endpoint**: `GET /api/v1/production/work-centers`
- **SDK**: `sdk.engineering.listWorkCenters(query)`
- **Permission**: `production:read`
- **Query Params**: `locationId?`, `status?` (`ACTIVE` | `MAINTENANCE` | `ARCHIVED`), `search?` (1–100 chars, matches `code`/`name`), `limit` (`1..100`, default `25`), `cursor?`.
- **Response**: `{ organizationId, items: WorkCenterWithLocation[], nextCursor: string | null }` (ordered `code asc`).

#### 3. Get Work Center
- **Endpoint**: `GET /api/v1/production/work-centers/:workCenterId`
- **SDK**: `sdk.engineering.getWorkCenter(workCenterId)`
- **Permission**: `production:read`
- **Response**: `WorkCenter` with `location: { id, code, name, type }`. Throws `404` if not found.

#### 4. Update Work Center
- **Endpoint**: `PATCH /api/v1/production/work-centers/:workCenterId`
- **SDK**: `sdk.engineering.updateWorkCenter(workCenterId, body)`
- **Permission**: `production:update`
- **Body Schema**: Any subset of `name`, `description`, `locationId` (must be `ACTIVE`), `status`, `dailyCapacityMinutes`, `hourlyLaborRateCents`, `hourlyMachineRateCents`, `overheadRateCents`, `overheadType`, `isActive` (boolean; auto-derived from `status !== "ARCHIVED"` if `status` changes and `isActive` is omitted), `metadata`.
- **Response**: Updated `WorkCenter` with `location`.

---

### 6.2 Multi-Level Bills of Materials — BOMs (8 Endpoints)

#### 5. Create BOM
- **Endpoint**: `POST /api/v1/production/boms`
- **SDK**: `sdk.engineering.createBom(body)`
- **Permission**: `production:create`
- **Body Schema**:
  - `code`: `string` *(required, 1–64 chars, `/^[A-Za-z0-9._-]+$/`, uppercased)*
  - `name`: `string` *(required, 1–200 chars)*
  - `description`: `string | null` *(optional, max 1000)*
  - `itemId`: `string` *(required, output catalog item; cannot be `ARCHIVED`)*
  - `packId`: `string | null` *(optional, active `ItemPack` belonging to `itemId`)*
  - `version`: `integer` *(optional, `1..10000`, default `1`)*
  - `yieldQty`: `integer` *(optional, `1..10000000`, default `1`)*
  - `isDefault`: `boolean` *(optional, default `false`; if `true` and `activate: true`, clears `isDefault` on other BOMs for `itemId`)*
  - `effectiveFrom`: ISO datetime `| null` *(optional)*
  - `effectiveTo`: ISO datetime `| null` *(optional; must be > `effectiveFrom`)*
  - `standardOverheadCents`: `integer` *(optional, `0..100000000`, default `0`)*
  - `notes`: `string | null` *(optional, max 2000)*
  - `activate`: `boolean` *(optional; `true` sets `status: "ACTIVE"`, `approvedByUserId`, `approvedAt`; otherwise `"DRAFT"`)*
  - `lines`: `BomLineInput[]` *(required, min `1`, max `200`)*:
    - `lineNumber`: `integer` *(optional, `1..10000`, default `index + 1`)*
    - `componentItemId`: `string` *(required; cannot equal `itemId`, cannot be `ARCHIVED` or `SERVICE`)*
    - `packId`: `string | null` *(optional; active pack for `componentItemId`)*
    - `quantity`: `integer` *(required, `1..10000000`; `baseQuantity` computed as `quantity * unitsPerPack`)*
    - `scrapBps`: `integer` *(optional, `0..9999`, default `0`)*
    - `issueMethod`: `"MANUAL" | "BACKFLUSH"` *(optional, default `"MANUAL"`)*
    - `subAssemblyStrategy`: `"CONSUME_STOCK_OR_EXPLODE" | "ALWAYS_EXPLODE" | "CONSUME_STOCK_ONLY"` *(optional, default `"CONSUME_STOCK_OR_EXPLODE"`)*
    - `operationSequence`: `integer | null` *(optional, `1..10000`, binds backflush to a routing operation sequence)*
    - `isOptional`: `boolean` *(optional, default `false`)*
    - `notes`: `string | null` *(optional, max 500)*
- **Errors**: `400` validation/self-reference/archived/service component; `404` item/component not found; `409` duplicate `code`.

#### 6. List BOMs
- **Endpoint**: `GET /api/v1/production/boms`
- **SDK**: `sdk.engineering.listBoms(query)`
- **Permission**: `production:read`
- **Query Params**: `itemId?`, `status?` (`DRAFT` | `ACTIVE` | `OBSOLETE`), `search?`, `limit` (`1..100`, default `25`), `cursor?`.
- **Response**: `{ organizationId, items, nextCursor }` (each item includes `item`, `pack`, `_count: { lines, productionBatches }`, ordered `code asc, version desc`).

#### 7. Get BOM
- **Endpoint**: `GET /api/v1/production/boms/:bomId`
- **SDK**: `sdk.engineering.getBom(bomId)`
- **Permission**: `production:read`
- **Response**: Full `BillOfMaterial` with `item`, `pack`, and `lines[]` (including `componentItem` & `pack`).

#### 8. Update BOM
- **Endpoint**: `PATCH /api/v1/production/boms/:bomId`
- **SDK**: `sdk.engineering.updateBom(bomId, body)`
- **Permission**: `production:update`
- **Body Schema**: Optional `name`, `description`, `packId`, `yieldQty`, `isDefault`, `effectiveFrom`, `effectiveTo`, `standardOverheadCents`, `notes`, `lines` (replaces all `BomLine` rows).
- **Rules & Errors**:
  - `400` if BOM status is `OBSOLETE`.
  - `400` if `lines` is supplied while BOM status is `ACTIVE` (header fields like `isDefault` or `notes` *can* still be updated on `ACTIVE` BOMs).

#### 9. Activate BOM
- **Endpoint**: `POST /api/v1/production/boms/:bomId/activate`
- **SDK**: `sdk.engineering.activateBom(bomId, body)`
- **Permission**: `production:update`
- **Body Schema**: `{ makeDefault?: boolean }`
- **Behavior**: Requires at least 1 BOM line (`400` if empty). Sets `status = "ACTIVE"`, `approvedByUserId`, `approvedAt`, and if `makeDefault ?? existing.isDefault` is `true`, unsets `isDefault` on sibling BOMs for the same `itemId`.

#### 10. Clone BOM Version
- **Endpoint**: `POST /api/v1/production/boms/:bomId/clone-version`
- **SDK**: `sdk.engineering.cloneBomVersion(bomId)`
- **Permission**: `production:create`
- **Behavior**: Clones header and all `BomLine` rows into a new `DRAFT` BOM with `isDefault: false` and `version: maxVersion + 1`. *(See Prisma `code` uniqueness note in Section 4.2.)*

#### 11 & 12. Multi-Level BOM Explosion (`GET` & `POST`)
- **Endpoints**:
  - `GET /api/v1/production/boms/:bomId/explode` — `sdk.engineering.explodeBomGet(bomId, query)`
  - `POST /api/v1/production/boms/:bomId/explode` — `sdk.engineering.explodeBomPost(bomId, body)`
- **Permission**: `production:read`
- **Query / Body Schema**:
  - `quantity`: `integer` *(optional, `1..10000000`, defaults to `bom.yieldQty`)*
  - `locationId`: `string` *(optional; when supplied, checks on-hand unreserved stock at this branch for `CONSUME_STOCK_OR_EXPLODE` sub-assemblies)*
  - `routingId`: `string` *(optional; overrides default `ACTIVE` routing for conversion cost estimation)*
- **Example Response**:
```json
{
  "bom": {
    "id": "bom_cake",
    "code": "BOM-CAKE",
    "name": "Artisan Chocolate Cake",
    "version": 1,
    "yieldQty": 10,
    "item": { "id": "item_cake", "sku": "CAKE-01", "name": "Chocolate Cake", "costPriceCents": 1200 }
  },
  "targetOutputQty": 20,
  "requirements": [
    {
      "level": 1,
      "bomId": "bom_cake",
      "bomCode": "BOM-CAKE",
      "bomLineId": "bl_1",
      "componentItemId": "item_ganache",
      "sku": "SUB-GANACHE",
      "name": "Dark Ganache",
      "itemType": "RAW_MATERIAL",
      "unitOfMeasure": "g",
      "packId": null,
      "unitsPerPack": 1,
      "netRequiredBaseQty": 2000,
      "scrapAllowanceBaseQty": 100,
      "grossRequiredBaseQty": 2100,
      "issueMethod": "MANUAL",
      "subAssemblyStrategy": "CONSUME_STOCK_OR_EXPLODE",
      "operationSequence": 10,
      "standardUnitCostCents": 2,
      "standardTotalCostCents": 4200,
      "explodedSubAssembly": true,
      "parentItemId": "item_cake"
    }
  ],
  "subAssemblies": [
    {
      "level": 1,
      "itemId": "item_ganache",
      "sku": "SUB-GANACHE",
      "name": "Dark Ganache",
      "bomId": "bom_ganache",
      "bomCode": "BOM-GANACHE",
      "bomVersion": 1,
      "requiredBaseQty": 2100,
      "strategy": "CONSUME_STOCK_OR_EXPLODE",
      "onHandAvailableQty": 500,
      "explodeQty": 1600
    }
  ],
  "routing": { "id": "rtg_cake", "code": "RTG-CAKE", "name": "Bakery Flow", "version": 1 },
  "standardCostEstimate": {
    "materialCostCents": 6800,
    "laborCostCents": 1800,
    "machineCostCents": 900,
    "overheadCostCents": 450,
    "totalCostCents": 9950,
    "unitCostCents": 498
  }
}
```

---

### 6.3 Routings & Operation Templates (5 Endpoints)

#### 13. Create Routing
- **Endpoint**: `POST /api/v1/production/routings`
- **SDK**: `sdk.engineering.createRouting(body)`
- **Permission**: `production:create`
- **Body Schema**:
  - `code`: `string` *(required, 1–64 chars, `/^[A-Za-z0-9._-]+$/`, uppercased)*
  - `name`: `string` *(required, 1–200 chars)*
  - `description`: `string | null` *(optional, max 1000)*
  - `itemId`: `string | null` *(optional target item)*
  - `version`: `integer` *(optional, `1..10000`, default `1`)*
  - `isDefault`: `boolean` *(optional, default `false`)*
  - `effectiveFrom`, `effectiveTo`: ISO datetime `| null` *(optional)*
  - `notes`: `string | null` *(optional, max 2000)*
  - `activate`: `boolean` *(optional; `true` creates as `ACTIVE`, else `DRAFT`)*
  - `operations`: `RoutingOperationInput[]` *(required, min `1`, max `100`)*:
    - `sequence`: `integer` *(required, `1..10000`, must be unique within routing)*
    - `operationCode`: `string` *(required, 1–64 chars, `/^[A-Za-z0-9._-]+$/`, uppercased)*
    - `name`: `string` *(required, 1–200 chars)*
    - `workCenterId`: `string` *(required, cannot be `ARCHIVED`)*
    - `setupMinutes`: `integer` *(optional, `0..100000`, default `0`)*
    - `runMinutesPerUnit`: `number` *(optional, float `0..100000`, default `0`)*
    - `requiresQcGate`: `boolean` *(optional, default `false`)*
    - `qcChecklistTemplate`: `Record<string, unknown>[] | Record<string, unknown> | null` *(optional)*
    - `instructions`: `string | null` *(optional, max 2000)*
- **Errors**: `400` duplicate `sequence` or archived work center; `404` item or work center not found; `409` duplicate `code`.

#### 14. List Routings
- **Endpoint**: `GET /api/v1/production/routings`
- **SDK**: `sdk.engineering.listRoutings(query)`
- **Permission**: `production:read`
- **Query Params**: `itemId?`, `status?` (`DRAFT` | `ACTIVE` | `OBSOLETE`), `search?`, `limit` (`1..100`, default `25`), `cursor?`.
- **Response**: `{ organizationId, items, nextCursor }` (includes `item` and `_count: { operations, productionBatches }`).

#### 15. Get Routing
- **Endpoint**: `GET /api/v1/production/routings/:routingId`
- **SDK**: `sdk.engineering.getRouting(routingId)`
- **Permission**: `production:read`
- **Response**: Full `Routing` with `item` and ordered `operations[]` + embedded `workCenter` cost/capacity rates.

#### 16. Update Routing
- **Endpoint**: `PATCH /api/v1/production/routings/:routingId`
- **SDK**: `sdk.engineering.updateRouting(routingId, body)`
- **Permission**: `production:update`
- **Body Schema**: Optional `name`, `description`, `itemId`, `isDefault`, `effectiveFrom`, `effectiveTo`, `notes`, `operations` (replaces all `RoutingOperation` rows).
- **Rules**: `400` if `OBSOLETE`; `400` if `operations` supplied while `ACTIVE`.

#### 17. Activate Routing
- **Endpoint**: `POST /api/v1/production/routings/:routingId/activate`
- **SDK**: `sdk.engineering.activateRouting(routingId, body)`
- **Permission**: `production:update`
- **Body Schema**: `{ makeDefault?: boolean }`
- **Behavior**: Requires `operations.length > 0`. Sets `status: "ACTIVE"` and manages `isDefault` uniqueness per `itemId`.
 
#### 17b. Effective Variant Engineering (BOM & Routing Fallback)
- **Endpoint**: `GET /api/v1/production/items/:itemId/effective-engineering`
- **SDK**: `sdk.engineering.getEffectiveEngineering(itemId)`
- **Permission**: `production:read`
- **Behavior**: For a concrete product variant or catalog item, resolves the active Bill of Materials and Routing. If the variant does not have an explicit BOM/Routing, it automatically looks up and inherits the parent product template's active BOM and Routing with `inheritedFromTemplate: true`. See [`docs/PRODUCTS_VARIANTS_ADDONS.md`](./PRODUCTS_VARIANTS_ADDONS.md) for full details.

---

### 6.4 Production Batches, Lot Consumption & Traceability (10 Endpoints)

#### 18. Create Production Batch
- **Endpoint**: `POST /api/v1/production/batches`
- **SDK**: `sdk.production.createBatch(body)`
- **Permission**: `production:create`
- **Body Schema**:
  - `batchNumber`: `string` *(optional, 1–64 chars, `/^[A-Za-z0-9._-]+$/`, uppercased; auto-generates `PRD-<ts>-<rand>` if omitted)*
  - `name`: `string | null` *(optional, max 200)*
  - `locationId`: `string` *(required, must be `ACTIVE`)*
  - `outputItemId`: `string | null` *(optional; if `bomId` is supplied, inferred or validated to match `bom.itemId`)*
  - `bomId`: `string | null` *(optional; cannot be `OBSOLETE`)*
  - `routingId`: `string | null` *(optional; cannot be `OBSOLETE`)*
  - `useDefaultEngineering`: `boolean` *(optional, default `true`; auto-resolves default `ACTIVE` BOM and Routing for `outputItemId` when explicit IDs are omitted)*
  - `autoCreateSubAssemblyBatches`: `boolean` *(optional, default `false`; recursively spawns `-SUBn` child batches)*
  - `parentBatchId`: `string | null` *(optional)*
  - `plannedOutputQty`: `integer` *(optional, `0..10000000`; defaults to `bom.yieldQty` or `0`)*
  - `priority`: `"LOW" | "NORMAL" | "HIGH" | "URGENT"` *(optional, default `"NORMAL"`)*
  - `requiresFinalQcRelease`: `boolean` *(optional, default `false`; when `true`, auto-creates checkpoint `FINAL-QA-RELEASE`)*
  - `scheduledStartAt`: ISO datetime `| null` *(optional)*
  - `notes`: `string | null` *(optional, max 2000)*
  - `metadata`: `Record<string, unknown> | null` *(optional)*
  - `attachments`: `{ storedObjectId, documentType?, caption? }[]` *(optional, max 20)*
- **Side Effects**: Computes `standardMaterialCostCents`, `standardLaborCostCents`, `standardMachineCostCents`, `standardOverheadCostCents`, `standardTotalCostCents`; creates `ProductionMaterialReservation` and `ProductionOperation` records (`PENDING`). Sets `qcStatus = PENDING` if `requiresFinalQcRelease` or any operation has `requiresQcGate`, else `NOT_REQUIRED`.

#### 19. List Production Batches
- **Endpoint**: `GET /api/v1/production/batches`
- **SDK**: `sdk.production.listBatches(query)`
- **Permission**: `production:read`
- **Query Params**: `status?` (`PLANNED` | `RELEASED` | `IN_PROGRESS` | `QC_HOLD` | `COMPLETED` | `CLOSED` | `CANCELLED`), `priority?`, `locationId?`, `outputItemId?`, `search?` (matches `batchNumber` or `name`), `limit` (`1..100`, default `25`), `cursor?`.
- **Response**: `{ organizationId, items, nextCursor }` (includes `location`, `bom`, `routing`, `outputItem`, `outputLot`, `_count: { consumptions, operations, reservations, qcCheckpoints, documentAttachments }`).

#### 20. Get Production Batch Details
- **Endpoint**: `GET /api/v1/production/batches/:batchId`
- **SDK**: `sdk.production.getBatch(batchId)`
- **Permission**: `production:read`
- **Response**: Full `ProductionBatch` with `location`, `bom`, `routing`, `parentBatch`, `childBatches`, `outputItem`, `outputLot`, `reservations[]`, `operations[]`, `qcCheckpoints[]`, serialized `documentAttachments[]`, and `consumptions[]` (with lot & supplier details).

#### 21. Release Production Batch
- **Endpoint**: `POST /api/v1/production/batches/:batchId/release`
- **SDK**: `sdk.production.releaseBatch(batchId, body)`
- **Permission**: `production:release`
- **Body Schema**: `{ strictReserve?: boolean, autoSchedule?: boolean, scheduledStartAt?: string | null }` (`strictReserve` defaults `true`).
- **Behavior**:
  1. Validates batch is `PLANNED` (`400` otherwise).
  2. Reserves BOM component stock onto `StockBalance.reservedQty`.
  3. Sets first routing operation (`PENDING` -> `READY`).
  4. Transitions batch to `RELEASED` (`releasedAt`, `releasedByUserId`).
  5. Optionally runs `scheduleBatch` if `autoSchedule: true` and operations exist.
  6. Triggers Temporal `productionBatchWorkflow`.

#### 22. Start Production Batch
- **Endpoint**: `POST /api/v1/production/batches/:batchId/start`
- **SDK**: `sdk.production.startBatch(batchId)`
- **Permission**: `production:update` | **Device Check**: Branch-locked (`403` on branch mismatch)
- **Body**: None.
- **Behavior**: Allowed from `PLANNED` or `RELEASED`. Atomically moves batch to `IN_PROGRESS` (`409` on concurrent transition), promotes first `PENDING` operation to `READY`.

#### 23. Suggest Lots for Batch Material Consumption
- **Endpoint**: `POST /api/v1/production/batches/:batchId/suggest-lots`
- **SDK**: `sdk.production.suggestLotsForBatch(batchId, body)`
- **Permission**: `production:read`
- **Body Schema**:
  - `itemId`: `string` *(required)*
  - `locationId`: `string` *(optional; defaults to `batch.locationId`)*
  - `strategy`: `"FEFO" | "FIFO"` *(optional, default `"FEFO"`)*
  - `packId`: `string | null` *(optional)*
  - `packQty`: `integer` *(optional, `0..1000000`)*
  - `looseBaseQty`: `integer` *(optional, `0..10000000`)*
  - `baseQty`: `integer` *(optional, `1..10000000`)*
  - `includeExpired`: `boolean` *(optional)*
- **Response**: `{ organizationId, itemId, sku, itemName, itemType, locationId, locationCode, strategy, includeExpired, requestedBaseQty, requestedSummary, totalAllocatedQty, shortfallQty, fullySatisfied, allocations: [{ stockLotId, lotNumber, batchCode, supplierBatchNumber, supplier, supplierItem, supplierSku, manufacturedAt, expiresAt, availableQty, suggestedQty, suggestedBreakdown }] }`.

#### 24. Consume Materials
- **Endpoint**: `POST /api/v1/production/batches/:batchId/consume`
- **SDK**: `sdk.production.consumeMaterials(batchId, body)`
- **Permission**: `production:consume` | **Device Check**: Branch-locked (`403` on branch mismatch)
- **Body Schema**: Accepts **either** `{ lines: ConsumeMaterialLine[] }` (1–200 lines) **or** a single `ConsumeMaterialLine` object directly:
  - `itemId`: `string` *(required; cannot be `ARCHIVED` or `SERVICE`)*
  - `locationId`: `string` *(optional; defaults to `batch.locationId`)*
  - `packId`: `string | null` *(optional)*
  - `packQty`: `integer` *(optional, `>= 0`)*
  - `looseBaseQty`: `integer` *(optional, `>= 0`)*
  - `baseQty`: `integer` *(optional, `>= 1`)*
  - `stockLotId`: `string | null` *(optional; switches strategy to `MANUAL`)*
  - `allocationStrategy`: `"FEFO" | "FIFO"` *(optional)*
  - `includeExpired`: `boolean` *(optional; blocked with `400` under `BLOCK_EXPIRED` org policy)*
  - `notes`: `string | null` *(optional, max 500)*
  - `productionOperationId`: `string | null` *(optional, verified to belong to `batchId`)*
  - `reservationId`: `string | null` *(optional)*
- **Side Effects**: Auto-starts `PLANNED`/`RELEASED` batch to `IN_PROGRESS`, deducts lots atomically (`409` if depleted concurrently), resolves depleted expiry alerts, updates `StockBalance` & `StockMovement` (`PRODUCTION_CONSUMPTION`), updates reservations, creates `ProductionConsumption`, and recalculates batch costing. Returns full updated `getBatch` response.

#### 25. Complete Production Batch
- **Endpoint**: `POST /api/v1/production/batches/:batchId/complete`
- **SDK**: `sdk.production.completeBatch(batchId, body)`
- **Permission**: `production:complete` | **Device Check**: Branch-locked (`403` on branch mismatch)
- **Body Schema**:
  - `actualOutputQty`: `integer` *(optional, `0..10000000`, defaults to `batch.plannedOutputQty`)*
  - `scrapQty`: `integer` *(optional, `0..10000000`, defaults to `batch.scrapQty`)*
  - `createOutputLot`: `boolean` *(optional, default `true`)*
  - `outputLotNumber`: `string | null` *(optional, max 80; defaults to `${batchNumber}-${outputItem.sku}`)*
  - `outputBatchCode`: `string | null` *(optional, max 80; defaults to `batchNumber`)*
  - `manufacturedAt`: ISO datetime `| null` *(optional, defaults to `now`)*
  - `expiresAt`: ISO datetime `| null` *(optional; auto-computed from `outputItem.shelfLifeDays` if omitted; must be > `manufacturedAt`)*
  - `backflushRemaining`: `boolean` *(optional, default `true`)*
  - `includeExpired`: `boolean` *(optional)*
  - `notes`: `string | null` *(optional, max 2000)*
- **Side Effects**: Backflushes remaining `BACKFLUSH` materials, releases unused reservations, evaluates QC hold gate (`QC_HOLD` vs `COMPLETED`), recalculates actual unit cost, creates output `StockLot` (quarantined if `QC_HOLD`), credits `StockBalance` if not `QC_HOLD`, syncs linked `Order`/`OrderFulfillment` & sends `PREORDER_READY` notification if not `QC_HOLD`, signals Temporal `batchCompleted`.

#### 26. Cancel Production Batch
- **Endpoint**: `POST /api/v1/production/batches/:batchId/cancel`
- **SDK**: `sdk.production.cancelBatch(batchId, body)`
- **Permission**: `production:cancel`
- **Body Schema**: `{ reason?: string }` (1–500 chars)
- **Rules**: Allowed only in `PLANNED`, `RELEASED`, or `IN_PROGRESS` **and** requires `consumptions === 0 && timeLogs === 0`. Releases reservations, flags linked order as `PENDING_REVIEW`, sets `status = CANCELLED`. Returns `409` on concurrent state change.

#### 27. Get Batch Lot Traceability (Genealogy)
- **Endpoint**: `GET /api/v1/production/batches/:batchId/traceability`
- **SDK**: `sdk.production.getBatchTraceability(batchId)`
- **Permission**: `production:read`
- **Response**: Returns batch metadata, `outputLot`, `documentAttachments`, and full backward supply-chain genealogy for every `consumptions[]` record: `stockLot` -> `supplier` + `supplierItem` + lot attachments -> `goodsReceiptLine` (lot/supplier batch & attachments) -> `goodsReceipt` (receipt number, dates, packing slip, attachments) -> `purchaseOrder` (`poNumber`).

---

### 6.5 Scheduling & Work Center Dispatch (3 Endpoints)

#### 28. Get Plant Schedule Overview
- **Endpoint**: `GET /api/v1/production/schedule`
- **SDK**: `sdk.production.getScheduleOverview(query)`
- **Permission**: `production:read`
- **Query Params**: `from?` (ISO datetime, default `now`), `to?` (ISO datetime, default `from + 7d`), `locationId?`, `workCenterId?`.
- **Response**:
  - `window: { from, to }`
  - `summary: { workCenterCount, operationCount, unassignedOperationCount, scheduledOperationMinutes, shiftCount, shiftStaffMinutes }`
  - `workCenters`: active work centers matching filter
  - `operations`: open operations (`PENDING`, `READY`, `IN_PROGRESS`, `PAUSED`, `QC_PENDING`) scheduled in window or unscheduled (`scheduledStartAt: null`)
  - `shifts`: active `StaffShift` rows overlapping the window

#### 29. Get Work Center Dispatch Queue
- **Endpoint**: `GET /api/v1/production/work-centers/:workCenterId/dispatch-queue`
- **SDK**: `sdk.production.getWorkCenterDispatchQueue(workCenterId, query)`
- **Permission**: `production:read`
- **Query Params**:
  - `statuses`: comma-separated string or array of `ProductionOperationStatus` *(defaults to `IN_PROGRESS`, `PAUSED`, `READY`, `QC_PENDING`, `PENDING`)*
  - `from?`, `to?` (ISO datetimes filtering `scheduledStartAt`)
  - `limit`: `integer` (`1..200`, default `50`)
- **Response**: `{ workCenter, queueCount, dailyLoad: [{ date, scheduledMinutes, dailyCapacityMinutes, utilizationPct }], queue }` sorted by **batch priority DESC**, then **scheduledStartAt ASC**, then **sequence ASC**.

#### 30. Schedule Batch Operations
- **Endpoint**: `POST /api/v1/production/batches/:batchId/schedule`
- **SDK**: `sdk.production.scheduleBatch(batchId, body)`
- **Permission**: `production:schedule`
- **Body Schema**:
  - `startAt`: ISO datetime `| null` *(optional; defaults to `batch.scheduledStartAt ?? now`)*
  - `respectStaffShifts`: `boolean` *(optional)*
  - `autoAssignOperators`: `boolean` *(optional)*
  - `createWorkItems`: `boolean` *(optional)*
  - `requiredSkills`: `string[]` *(optional, max 30 tags)*
- **Rules**: Rejected (`400`) if batch is `COMPLETED`, `CLOSED`, `CANCELLED`, or has 0 operations.
- **Response**: `{ productionBatchId, batchNumber, scheduledStartAt, scheduledEndAt, operations, staffingSummary: { coveredOperations, uncoveredOperations, assignedOperators }, staffingWarnings[] }`.

---

### 6.6 Shop-Floor Operations & Time Logs (6 Endpoints)

#### 31. List Batch Operations
- **Endpoint**: `GET /api/v1/production/batches/:batchId/operations`
- **SDK**: `sdk.production.listOperations(batchId)`
- **Permission**: `production:read`
- **Response**: `{ productionBatchId, batchNumber, items: OperationDetail[] }` (ordered `sequence asc`, includes `workCenter`, `assignedStaff`, `timeLogs`, `qcCheckpoints`, serialized `documentAttachments`).

#### 32. Get Single Operation
- **Endpoint**: `GET /api/v1/production/batches/:batchId/operations/:operationId`
- **SDK**: `sdk.production.getOperation(batchId, operationId)`
- **Permission**: `production:read`
- **Response**: Single `OperationDetail`. Throws `404` if operation does not belong to `batchId`.

#### 33. Start Operation
- **Endpoint**: `POST /api/v1/production/batches/:batchId/operations/:operationId/start`
- **SDK**: `sdk.production.startOperation(batchId, operationId, body)`
- **Permission**: `production:update` | **Device Check**: Branch-locked (`403` on branch mismatch)
- **Body Schema**: `{ assignedStaffId?: string | null }`
- **Behavior**: Allowed when batch is `PLANNED`/`RELEASED`/`IN_PROGRESS` and operation is `PENDING`/`READY`/`PAUSED`. Promotes batch to `IN_PROGRESS`, sets operation to `IN_PROGRESS`, stamps `actualStartAt`, optionally updates `assignedStaffId`.

#### 34. Pause Operation
- **Endpoint**: `POST /api/v1/production/batches/:batchId/operations/:operationId/pause`
- **SDK**: `sdk.production.pauseOperation(batchId, operationId)`
- **Permission**: `production:update`
- **Behavior**: Allowed only when operation is `IN_PROGRESS`; sets operation status to `PAUSED`.

#### 35. Log Operation Time (Start Timer / Stop Timer / Manual Entry)
- **Endpoint**: `POST /api/v1/production/batches/:batchId/operations/:operationId/time-logs`
- **SDK**: `sdk.production.logTime(batchId, operationId, body)`
- **Permission**: `production:update`
- **Body Schema**:
  - `timeLogId`: `string | null` *(optional; pass to stop/update an existing open timer)*
  - `staffId`: `string | null` *(optional; defaults to `op.assignedStaffId`)*
  - `logType`: `"SETUP" | "RUN" | "REWORK"` *(optional, default `"RUN"`)*
  - `startedAt`: ISO datetime `| null` *(optional, defaults to `now`)*
  - `endedAt`: ISO datetime `| null` *(optional; omit with no `durationMinutes` to start a live open timer)*
  - `durationMinutes`: `integer` *(optional, `0..100000`)*
  - `notes`: `string | null` *(optional, max 500)*
- **Response**: `{ timeLog, costing }` (updates `actualSetupMinutes`/`actualRunMinutes` on operation and recalculates batch costing).

#### 36. Complete Operation
- **Endpoint**: `POST /api/v1/production/batches/:batchId/operations/:operationId/complete`
- **SDK**: `sdk.production.completeOperation(batchId, operationId, body)`
- **Permission**: `production:update` | **Device Check**: Branch-locked (`403` on branch mismatch)
- **Body Schema**:
  - `completedQty`: `integer` *(optional, `0..10000000`, defaults to `batch.plannedOutputQty`)*
  - `scrapQty`: `integer` *(optional, `0..10000000`, default `0`)*
  - `signOffNotes`: `string | null` *(optional, max 1000)*
  - `backflushMaterials`: `boolean` *(optional, default `true`)*
  - `includeExpired`: `boolean` *(optional)*
- **Response**: `{ operation, backflushedConsumptions, costing }`. Closes open timers, backflushes operation-bound `BACKFLUSH` materials, sets `QC_PENDING` (auto-creating `QC-OP-<seq>` if needed) or `COMPLETED` + advances next operation to `READY`, and signals Temporal `operationCompleted`.

---

### 6.7 Quality Control Checkpoints & Release Gate (3 Endpoints)

#### 37. Create QC Checkpoint
- **Endpoint**: `POST /api/v1/production/batches/:batchId/qc-checkpoints`
- **SDK**: `sdk.production.createQcCheckpoint(batchId, body)`
- **Permission**: `production:qc`
- **Body Schema**:
  - `productionOperationId`: `string | null` *(optional; binds checkpoint to an operation)*
  - `checkpointType`: `"IN_PROCESS" | "FINAL_RELEASE"` *(optional; defaults to `IN_PROCESS` if `productionOperationId` is set, else `FINAL_RELEASE`)*
  - `code`: `string` *(required, 1–64 chars, uppercased)*
  - `name`: `string` *(required, 1–200 chars)*
  - `checklistTemplate`: `Record<string, unknown>[] | Record<string, unknown> | null` *(optional)*
  - `notes`: `string | null` *(optional, max 1000)*
- **Behavior**: Creates checkpoint with status `PENDING` and flips batch `qcStatus` from `NOT_REQUIRED` to `PENDING`.

#### 38. Inspect QC Checkpoint
- **Endpoint**: `POST /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/inspect`
- **SDK**: `sdk.production.inspectQcCheckpoint(batchId, checkpointId, body)`
- **Permission**: `production:qc`
- **Body Schema**:
  - `status`: `"PASSED" | "FAILED" | "WAIVED"` *(required)*
  - `checklistResults`: `Record<string, unknown>[] | Record<string, unknown> | null` *(optional)*
  - `disposition`: `string | null` *(optional, max 64)*
  - `notes`: `string | null` *(optional, max 1000)*
- **Behavior**: Stamps `inspectorUserId` and `inspectedAt`. If linked to a `QC_PENDING` operation and all checkpoints on that operation are now `PASSED` or `WAIVED`, unlocks the operation (`COMPLETED`) and moves the next `PENDING` operation to `READY`.

#### 39. Final QC Batch Release / Quarantine / Scrap
- **Endpoint**: `POST /api/v1/production/batches/:batchId/qc-release`
- **SDK**: `sdk.production.qcReleaseBatch(batchId, body)`
- **Permission**: `production:qc`
- **Body Schema**:
  - `disposition`: `"RELEASE" | "QUARANTINE" | "SCRAP"` *(default `"RELEASE"`)*
  - `waivePendingCheckpoints`: `boolean` *(optional; required to release if any checkpoints remain `PENDING`)*
  - `notes`: `string | null` *(optional, max 1000)*
- **Precondition**: Batch must be `QC_HOLD` (or `COMPLETED` with `qcStatus === "PENDING"`).
- **Response**: `{ id, batchNumber, status, qcStatus, qcReleasedAt, qcReleasedByUserId, outputLot, qcCheckpoints, costing }`. On `RELEASE`, releases quarantined lot into `StockBalance`, reserves output to linked `OrderLine`, updates `Order`/`OrderFulfillment` to `READY`, and sends `PREORDER_READY` notification.

---

### 6.8 Costing, Variance, Close & Electronic Batch Record (4 Endpoints)

#### 40. Get Batch Costing & Variance Breakdown
- **Endpoint**: `GET /api/v1/production/batches/:batchId/costing`
- **SDK**: `sdk.production.getBatchCosting(batchId)`
- **Permission**: `production:read`
- **Response**: Recalculates and persists batch actuals & variance, returning:
```json
{
  "productionBatchId": "pb_123",
  "batchNumber": "PRD-M1A2-ABCD",
  "plannedOutputQty": 50,
  "actualOutputQty": 48,
  "scrapQty": 2,
  "standard": {
    "materialCostCents": 10000,
    "laborCostCents": 3000,
    "machineCostCents": 1500,
    "overheadCostCents": 750,
    "totalCostCents": 15250,
    "unitCostCents": 305
  },
  "actual": {
    "materialCostCents": 10400,
    "laborCostCents": 3200,
    "machineCostCents": 1600,
    "overheadCostCents": 800,
    "scrapCostCents": 640,
    "totalCostCents": 16000,
    "unitCostCents": 333
  },
  "variance": {
    "materialVarianceCents": 400,
    "materialPriceVarianceCents": 150,
    "materialUsageVarianceCents": 250,
    "laborVarianceCents": 200,
    "laborRateVarianceCents": 0,
    "laborEfficiencyVarianceCents": 200,
    "machineVarianceCents": 100,
    "overheadVarianceCents": 50,
    "scrapVarianceCents": 640,
    "totalVarianceCents": 750
  },
  "timeSummary": { "plannedMinutes": 120, "actualMinutes": 128 },
  "costEntries": []
}
```

#### 41. Add Manual Cost Entry
- **Endpoint**: `POST /api/v1/production/batches/:batchId/cost-entries`
- **SDK**: `sdk.production.addCostEntry(batchId, body)`
- **Permission**: `production:costing`
- **Body Schema**:
  - `category`: `"MATERIAL" | "LABOR" | "MACHINE" | "OVERHEAD" | "SCRAP" | "ADJUSTMENT"` *(required)*
  - `description`: `string` *(required, 1–500 chars)*
  - `quantity`: `number` *(optional, positive, max `10000000`, default `1`)*
  - `unitCostCents`: `integer` *(optional, `-100000000..100000000`, defaults to `totalCostCents`)*
  - `totalCostCents`: `integer` *(required, `-100000000..100000000`)*
- **Rules**: Rejected (`400`) if batch is `CLOSED` or `CANCELLED`.
- **Response**: `{ entry, costing }`.

#### 42. Close Production Batch (Financial Lock)
- **Endpoint**: `POST /api/v1/production/batches/:batchId/close`
- **SDK**: `sdk.production.closeBatch(batchId)`
- **Permission**: `production:costing`
- **Rules**: Only `COMPLETED` batches can be closed (`400` otherwise). Releases any lingering reservations, runs final costing recalculation, sets `status = "CLOSED"` and `closedAt`.
- **Response**: `{ id, batchNumber, status: "CLOSED", closedAt, costing }`.

#### 43. Get Electronic Batch Record (eBR)
- **Endpoint**: `GET /api/v1/production/batches/:batchId/batch-record`
- **SDK**: `sdk.production.getElectronicBatchRecord(batchId)`
- **Permission**: `production:read`
- **Response**: Consolidated compliance snapshot:
  - `recordGeneratedAt`: ISO timestamp
  - `batch`: timestamps, user IDs (`createdByUserId`, `releasedByUserId`, `qcReleasedByUserId`), quantities, output item & lot
  - `engineering`: `bom` (with lines) and `routing`
  - `hierarchy`: `parentBatch`, `childBatches`
  - `materialReservations[]`
  - `operations[]` (with staff, timers, checkpoints, files)
  - `timeLogs[]`
  - `consumedLots[]` (full backward genealogy to `StockLot -> GoodsReceiptLine -> GoodsReceipt -> PurchaseOrder` + attachments)
  - `qcCheckpoints[]` (with inspection results & attachments)
  - `batchAttachments[]`
  - `costing` (full standard vs actual & variance report)

---

### 6.9 Document Attachments & Proof Files (9 Endpoints)

Batches, Operations, and QC Checkpoints each expose `GET`, `POST`, and `DELETE` attachment routes powered by `AttachmentsService`.

Every `POST .../files` endpoint accepts **either**:
1. **`multipart/form-data`** (direct upload): `file` binary field + optional `documentType` string + optional `caption` string.
2. **`application/json`** (link an already-uploaded `StoredObject` from `/api/v1/storage/presign`):
   ```json
   {
     "storedObjectId": "obj_01xyz",
     "documentType": "QC_PHOTO",
     "caption": "Final finish inspection"
   }
   ```
   Valid `documentType` enum values (`default: "OTHER"`): `PACKING_SLIP`, `BILL_OF_LADING`, `COA`, `QC_PHOTO`, `INSPECTION_REPORT`, `SUPPLIER_INVOICE`, `SAFETY_DATA_SHEET`, `POD_PHOTO`, `POD_SIGNATURE`, `SHIPPING_LABEL`, `WAYBILL`, `OTHER`.

| # | Target | Method & Path | `@scace/sdk` Method | Permission | Response / Notes |
| --- | --- | --- | --- | --- | --- |
| 44 | Batch | `GET /api/v1/production/batches/:batchId/files` | `sdk.production.listBatchFiles(batchId)` | `production:read` | `{ organizationId, productionBatchId, batchNumber, items }` |
| 45 | Batch | `POST /api/v1/production/batches/:batchId/files` | `sdk.production.addBatchFile(batchId, body)` | `production:update` | Returns `DocumentAttachment` with `storedObject` summary (`sizeBytes` serialized as `number`) |
| 46 | Batch | `DELETE /api/v1/production/batches/:batchId/files/:attachmentId` | `sdk.production.removeBatchFile(batchId, attachmentId)` | `production:update` | Unlinks attachment (`{ deleted: true, id }`) |
| 47 | Operation | `GET /api/v1/production/batches/:batchId/operations/:operationId/files` | `sdk.production.listOperationFiles(batchId, operationId)` | `production:read` | `{ organizationId, productionBatchId, productionOperationId, items }` |
| 48 | Operation | `POST /api/v1/production/batches/:batchId/operations/:operationId/files` | `sdk.production.addOperationFile(batchId, operationId, body)` | `production:update` | Links or uploads file (`StorageEntityType.PRODUCTION_OPERATION`) |
| 49 | Operation | `DELETE /api/v1/production/batches/:batchId/operations/:operationId/files/:attachmentId` | `sdk.production.removeOperationFile(batchId, operationId, attachmentId)` | `production:update` | `{ deleted: true, id }` |
| 50 | QC Checkpoint | `GET /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files` | `sdk.production.listQcCheckpointFiles(batchId, checkpointId)` | `production:read` | `{ organizationId, productionBatchId, productionQcCheckpointId, items }` |
| 51 | QC Checkpoint | `POST /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files` | `sdk.production.addQcCheckpointFile(batchId, checkpointId, body)` | `production:qc` | Links or uploads file (`StorageEntityType.PRODUCTION_QC_CHECKPOINT`) |
| 52 | QC Checkpoint | `DELETE /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/files/:attachmentId` | `sdk.production.removeQcCheckpointFile(batchId, checkpointId, attachmentId)` | `production:qc` | `{ deleted: true, id }` |

---

## 7. Companion Cross-Module Endpoints

To build a complete Production App, integrate these adjacent routes:

| Domain | Endpoint / SDK Method | Purpose |
| --- | --- | --- |
| **Production Costing Report** | `GET /api/v1/reports/production-costing` (`sdk.reports.getProductionCostingReport`) | Organization-wide costing summary & export (`report:read`, `report:export`). |
| **Catalog Items & Packs** | `GET /api/v1/items` (`sdk.items.listItems`), `GET /api/v1/pricing/items/:itemId/options` (`sdk.pricing.getItemPricingOptions`) | Look up finished goods, raw materials, shelf life, and `ItemPack` `unitsPerPack` conversions. |
| **Locations & Inventory** | `GET /api/v1/locations`, `GET /api/v1/inventory/balances`, `GET /api/v1/inventory/lots`, `GET /api/v1/inventory/lots/:lotId/traceability` | Browse branches, stock availability, and forward lot usage into production batches. |
| **Presigned File Storage** | `POST /api/v1/storage/presign`, `POST /api/v1/storage/:objectId/complete`, `GET /api/v1/storage/:objectId/download` | Upload large eBR manuals, CAD drawings, or QC photos before linking `storedObjectId`. |
| **Shop-Floor Work Queue** | `GET /api/v1/work-items/my-queue` (`sdk.workItems.getMyWorkQueue`), `POST /api/v1/work-items/:id/timer/start` | Operator personal queue populated when `scheduleBatch({ createWorkItems: true })` runs. |
| **Make-to-Order (MTO)** | `POST /api/v1/order-planning/availability`, `POST /api/v1/order-planning/orders`, `GET /api/v1/order-planning/workload` | Spawns customer-order-linked `ProductionBatch` jobs and balances operator shift load. |
| **Devices & Check-In** | `POST /api/v1/devices/initialize`, `POST /api/v1/devices/check-in`, `POST /api/v1/devices/check-out` | Provision branch-locked production kiosks and switch active operators on shift handoff. |

---

## 8. Building a Production App: Screen Blueprint & UX Patterns

### 8.1 Recommended End-to-End Flow

1. **Bootstrap Session & Permissions**:
   - Call `sdk.organizations.getPermissions()` on workspace load; hide `Release`, `Schedule`, `QC Inspect/Release`, `Costing`, and `Cancel` buttons for `member`/`viewer` roles so users only see actions they can execute.
   - If running as a Kiosk (`scace_dev_*`), intercept `403` with `code === "DEVICE_CHECKIN_REQUIRED"` globally to show a PIN/badge check-in modal, and display `device.location.name` clearly in the header.
2. **Engineering Setup (`/engineering`)**:
   - Create `WorkCenter` records per physical machine/bench with accurate `dailyCapacityMinutes` and labor/machine/overhead rates.
   - Author `BillOfMaterial` recipes (`MANUAL` for weighed/lot-scanned ingredients, `BACKFLUSH` for packaging/fasteners/consumables) and use `explodeBomPost` as a live cost & shortfall simulator.
   - Author `Routing` workflows (`setupMinutes`, `runMinutesPerUnit`, `requiresQcGate`, `qcChecklistTemplate`) and activate defaults.
3. **Batch Creation & Material Readiness (`/batches/new` & `/batches/:id`)**:
   - Use `createBatch({ useDefaultEngineering: true, autoCreateSubAssemblyBatches: true })`.
   - Call `releaseBatch(batchId, { strictReserve: true, autoSchedule: true })`. Handle `400` insufficient-stock messages by offering either a `PurchaseOrder` shortcut or a supervisor retry with `strictReserve: false`.
4. **Shop-Floor Execution (`/kiosk` or `/work-centers/:id/queue`)**:
   - Poll `getWorkCenterDispatchQueue` and `getScheduleOverview` every **15–30 seconds** (pause when `document.hidden`).
   - Inside an active operation:
     - `startOperation` -> `logTime({ logType: "RUN" })` (start open timer, store returned `timeLog.id` in UI state)
     - For each `MANUAL` reservation row: `suggestLotsForBatch` (renders `FEFO` expiry badges) -> operator scans/confirms lot -> `consumeMaterials`
     - Attach process evidence via `addOperationFile` -> `completeOperation` (auto-stops open timer & backflushes operation materials)
   - After all operations complete (or immediately for single-step batches), run `completeBatch({ actualOutputQty, scrapQty, backflushRemaining: true })`.
5. **QA Station (`/qc-hold`)**:
   - List `listBatches({ status: "QC_HOLD" })`.
   - Render `qcCheckpoints` checklist templates alongside `documentAttachments` and any linked `orderLines[].customizationSpecs`.
   - Call `inspectQcCheckpoint` -> upload inspection photos (`addQcCheckpointFile`) -> call `qcReleaseBatch({ disposition: "RELEASE" })`.
6. **Costing & Compliance Archive (`/batches/:id/ebr`)**:
   - Review `getBatchCosting` variance breakdown, post any late adjustments (`addCostEntry`), lock the batch (`closeBatch`), and render or export printable Electronic Batch Records from `getElectronicBatchRecord`.

### 8.2 Error & Concurrency Handling

Use `@scace/sdk`'s `sdk.safe(...)` wrapper on all mutations:
- **`400 Bad Request`**: Render field-level Zod issues (`error.issues`) or domain validation messages (e.g., expired lot, active BOM edit blocked, unconsumed batch cancel guard).
- **`402 Payment Required`** (`SUBSCRIPTION_LOCKED`): Show billing renewal banner linking to `/api/v1/billing/subscription`.
- **`403 Forbidden`**:
  - `DEVICE_CHECKIN_REQUIRED` -> open Operator Check-In overlay.
  - `FEATURE_NOT_IN_PLAN` -> prompt upgrade for `"production"`.
  - Branch mismatch -> inform operator the batch belongs to a different facility.
- **`409 Conflict`**: Concurrent state transition (`startBatch`, `completeBatch`, `cancelBatch`) or concurrent lot depletion (`consumeMaterials`). Auto-refetch `getBatch` / `suggestLotsForBatch` and ask the operator to confirm the refreshed state.
