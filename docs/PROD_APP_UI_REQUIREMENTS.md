# `prod` App — UI Requirements & API Integration Specification

This document is the single source of truth for designing and building the brand-new standalone **`prod`** application on top of `@scace/api` and `@scace/sdk`.

It covers every required screen, navigation workspace, role/permission gate, state machine, concurrency rule, exact REST endpoint binding, and all 14 durable Temporal workflow automations—verified against the live API implementation.

---

## 1. Product Scope & App Identity

**`prod`** is the dedicated **production, order-planning, shop-floor execution, quality assurance, fulfillment readiness, and workflow automation** application. It is separate from:
- `apps/app` (general ERP administration, finance, procurement, catalog)
- `apps/pos` (retail point-of-sale counter)
- `apps/auth` (identity, SSO, OAuth consent, organization switching)
- `apps/android` (mobile companion)

### Primary Personas
| Persona | Typical Mode | Core Responsibilities |
| --- | --- | --- |
| **Plant / Operations Manager** | Desktop Web (Better Auth session) | Command center, order planning, capacity policies, batch scheduling, workflow customization, approvals, costing & closeout |
| **Production Engineer** | Desktop Web (Better Auth session) | Work centers, multi-level BOMs, routings, workflow profiles, variant/template engineering |
| **Floor Supervisor / Scheduler** | Desktop / Tablet Web (Better Auth session) | Dispatch queue, shift load balancing, operator assignment, restock resolution, SLA escalations |
| **Machine Operator / Craftsperson** | Branch-Locked Kiosk (`scace_dev_*` + PIN check-in) | My work queue, start/pause/complete operations, timers, FEFO lot consumption, build proof uploads |
| **QA Inspector** | Desktop / Tablet / Kiosk | QC checkpoints, numeric/pass-fail/sign-off inspections, quarantine review, `RELEASE` / `SCRAP` / `QUARANTINE` disposition |
| **Fulfillment / Pickup Coordinator** | Desktop / Counter Tablet | Ready queue, deposit/balance collection, pickup handoff verification, delivery dispatch |
| **Org Owner / Admin** | Desktop Web (Better Auth session) | Device provisioning, workflow bundle provisioning, custom rule workflows, metrics & run logs |

---

## 2. Authentication, Client Setup & Global Error Handling

All requests MUST go through `@scace/sdk` (`createScaceClient`). Never hand-roll raw `fetch` auth headers across components.

### 2.1 Mode A — Desktop / Manager Session (Better Auth)
- Initialize with `credentials: "include"` so Better Auth session cookies flow automatically, or attach a bearer token/PAT.
- Always scope requests with `X-Organization-Id` (`sdk.setOrganizationId(activeOrgId)`).
- Tenant subdomain hosting (`[org-slug].app.scace.io`) also sets host-based slug resolution; `UnifiedAuthGuard` rejects mismatched `X-Organization-Id` and `X-Organization-Slug` headers with `403 Forbidden`.
- On workspace entry, call `GET /api/v1/organizations/permissions` (`sdk.organizations.getPermissions()`) to cache effective role & permissions for gating UI controls (all enforcement remains server-side).
- Redirect `401 Unauthorized` or missing active organization (`No active organization selected`) to the Auth Portal sign-in / workspace selector.

### 2.2 Mode B — Branch-Locked Shop-Floor / QC Kiosk
1. Admin creates device (`POST /api/v1/devices`) and issues setup token (`POST /api/v1/devices/:deviceId/setup-token`).
2. Kiosk initializes once (`POST /api/v1/devices/initialize`) -> receives `scace_dev_*` credential (store securely).
3. `OrganizationGuard` enforces `DEVICE_CHECKIN_REQUIRED` (`403`) on protected routes until an operator checks in (`POST /api/v1/devices/check-in` with `staffId` + PIN/badge) -> attach `X-Device-Checkin-Token`.
4. Always render a persistent header indicator showing **Device Name**, **Locked Branch Location**, and **Active Operator / Switch Operator (`POST /api/v1/devices/check-out`)**.
5. Cross-branch headers (`X-Location-Id` / `X-Branch-Id` differing from device location) fail closed with `403 Forbidden`.
6. When `403` with `code: "DEVICE_CHECKIN_REQUIRED"` occurs anywhere, pop the PIN Check-In overlay without wiping the operator's screen state.

### 2.3 Billing Entitlement Headers & Lockouts
Every org-scoped response may include:
- `X-Scace-Billing-Status` (`TRIAL`, `ACTIVE`, `PAST_DUE`, `LOCKED`, etc.)
- `X-Scace-Plan-Code`
- `X-Scace-Grace-Ends-At` (display a dismissible grace-period banner when present)
- If an API call returns a billing lockout error (`402` / `403` billing-locked), render a clean read-only lockout screen linking to billing resolution.

### 2.4 Standardized Error Handling Matrix
| Status | Meaning in `prod` | Required UI Behavior |
| --- | --- | --- |
| `400` | Validation / illegal state transition (e.g., template item selected, missing skill, batch has consumptions) | Render inline Zod field issues or actionable toast; do not silently reset form |
| `401` | Expired/invalid session, PAT, or device check-in | Redirect to auth or trigger kiosk PIN lock screen |
| `403` | Insufficient RBAC permission, cross-branch lock, slug/org mismatch, or `DEVICE_CHECKIN_REQUIRED` | Show permission explanation or PIN lock modal; never expose override buttons user cannot use |
| `404` | Missing resource OR cross-organization access denial | Show standard "Record not found in active workspace" empty state |
| `409` | Concurrency conflict (slot full, capacity ceiling exceeded, batch/PO state changed concurrently) | Refresh live data and open resolution modal (pick next slot, refresh batch, or authorized Supervisor Override) |
| `5xx` | Unexpected server fault | Show error toast with `requestId` / support reference ID and retry button |

---

## 3. RBAC Permission Matrix

UI controls should gate visibility/interactivity using these exact `erpStatements` resources and actions:

| Resource | Actions | Used By Screens |
| --- | --- | --- |
| `production` | `read`, `create`, `update`, `release`, `schedule`, `consume`, `qc`, `costing`, `complete`, `cancel` | Command Center, Engineering, Dispatch, Operator Station, QC Station, Batch Records |
| `workflow` | `read`, `trigger`, `manage`, `schedule` | Workflows Console (Catalog, Bundles, Policies, Custom Rules, Run Monitor) |
| `order` | `read`, `create`, `update`, `confirm`, `fulfill`, `posCheckout`, `cancel` | Order Planning, Preorders, Capacity Overrides |
| `fulfillment` | `read`, `create`, `update`, `confirm`, `dispatch`, `recordAttempt`, `recordPod`, `complete`, `cancel`, `configure` | Capacity Policies (`configure`), Ready Queue, Pickup & Delivery |
| `workItem` | `read`, `create`, `assign`, `update`, `logTime`, `submitReview`, `approve`, `complete`, `cancel` | Operator My Queue, Load Board, Task Dependencies |
| `workShift` | `read`, `create`, `update`, `publish`, `approveSwap`, `approveAttendance`, `managePolicy`, `lockTimesheet`, `acknowledgeHandover`, `clockIn`, `cancel` | Shift Load Board, Clock-In Gate, Approvals |
| `inventory` | `read`, `adjust`, `transfer`, `approveTransfer`, `manageExpiry`, `writeOff` | Lot Picker, Material Shortfalls, Expiry & Quarantine |
| `purchaseOrder` | `read`, `create`, `update`, `submit`, `receive`, `qc`, `accept`, `cancel` | Restock & Shortfall Tracking Links |
| `device` | `read`, `create`, `approve`, `update`, `revoke`, `checkIn`, `manageCheckIns` | Kiosk Setup, Operator Check-In/Out, Terminal Settings |
| `storage` | `read`, `upload`, `delete`, `manage` | Artwork Proofs, Batch Files, Operation & QC Photos |
| `auditLog` | `read` | Capacity Override History, Batch Record Audit Trail |

---

## 4. Information Architecture & Navigation Map

```
prod App Shell
├── Global Top Bar: Org Badge | Branch Filter | Device/Operator Status | Alerts | Quick Search
├── Left Sidebar (role-aware; collapsed/kiosk mode hides admin groups)
│   ├── /                        Command Center & Alerts
│   ├── /orders                  Order Planning & Preorders
│   │   ├── /orders/new          Custom Order / Preorder Configurator & Slot Picker
│   │   ├── /orders/:orderId     Order Detail, Preorder Workflow & Live Tracking
│   │   └── /orders/policies     Time-Slot Capacity Policies
│   ├── /dispatch                Production Dispatch & Schedule Overview
│   │   ├── /dispatch/work-centers/:workCenterId  Work Center Queue
│   │   └── /dispatch/load-board Workforce Shift & Load Balancing Board
│   ├── /station                 Shop-Floor Operator Station (Kiosk-Friendly)
│   │   ├── /station/my-queue    My Work Items & Active Timers
│   │   └── /station/batches/:batchId  Batch Execution, Lots, Ops & Proofs
│   ├── /qc                      QA Inspection & Release Queue
│   │   └── /qc/batches/:batchId Inspection Checkpoints & Final Disposition
│   ├── /batches                 Production Batches Archive, Costing & Traceability
│   │   └── /batches/:batchId    Full Electronic Batch Record (EBR)
│   ├── /engineering             Engineering Studio
│   │   ├── /engineering/work-centers
│   │   ├── /engineering/boms
│   │   ├── /engineering/routings
│   │   └── /engineering/workflow-profiles
│   ├── /inventory               Inventory Lots, Shortfalls & Expiry
│   ├── /fulfillment             Ready Queue, Pickup Handoff & Delivery Dispatch
│   ├── /approvals               Unified Manager Approvals Inbox
│   ├── /workflows               Organization Workflows & Temporal Automation
│   │   ├── /workflows?tab=overview    Health, Bundles & Metrics
│   │   ├── /workflows?tab=policies    13 Built-In Policies & Schedules
│   │   ├── /workflows?tab=custom      Custom Rule Workflow Builder
│   │   └── /workflows?tab=runs        Execution Run Logs, Signals & Cancel
│   └── /settings/devices        Kiosk Devices & Staff Check-In Credentials
```

---

## 5. Screen-by-Screen Specifications

### 5.1 Auth Gate & Branch Kiosk Lock Screen (`/sign-in`, `/kiosk/setup`, overlay)
- **Personas**: All users; shop-floor operators on kiosks
- **Auth**: Public / Device credential setup
- **Components**:
  - Standard web: Redirect/link to `apps/auth` + org switcher.
  - Kiosk setup: Single-field **Setup Token** form -> `POST /api/v1/devices/initialize`.
  - Operator lock overlay: Staff selector + PIN/badge keypad -> `POST /api/v1/devices/check-in`. Displays bound device name & branch.
  - Header action: `Switch Operator / Check Out` -> `POST /api/v1/devices/check-out`.
- **Edge States**: Invalid/expired setup token (`401`/`400`), revoked device (`401`), wrong branch warning (`403`).

### 5.2 Command Center & Operations Alerts (`/`)
- **Personas**: Plant Manager, Supervisor, Admin
- **Permissions**: `production:read` (widgets progressively shown by `order:read`, `workflow:read`, `inventory:read`)
- **API Bindings**:
  - `GET /api/v1/production/schedule?locationId&from&to`
  - `GET /api/v1/production/batches?status=QC_HOLD`
  - `GET /api/v1/order-planning/workload?locationId&from&to`
  - `GET /api/v1/staff/manager-approvals/summary` (`GET /api/v1/manager-approvals/summary`)
  - `GET /api/v1/inventory/expiry/summary`
  - `GET /api/v1/workflows/overview`
- **KPI Cards & Action Panels**:
  - Active Batches (`PLANNED` / `RELEASED` / `IN_PROGRESS`)
  - Batches Awaiting QC Release (`QC_HOLD`) -> click jumps to `/qc`
  - Orders `PENDING_REVIEW` (scrapped/cancelled linked batches) or `AWAITING_RESTOCK`
  - Overloaded Operators (`utilizationPct >= maxStaffUtilizationPct`) -> click jumps to `/dispatch/load-board`
  - Pending Manager Approvals count -> click jumps to `/approvals`
  - Critical / Expiring Lots count -> click jumps to `/inventory`
  - Workflow Automation Health (Temporal connection mode: `SELF_HOSTED` / `TEMPORAL_CLOUD` / `DISABLED`, success rate, failed runs)
- **Polling**: Refresh every 30s when tab is visible.

### 5.3 Order Planning, Preorder Configurator & Capacity Policies (`/orders*`)
- **Personas**: Merchandisers, Sales Ops, Plant Manager
- **Permissions**: `order:read`, `order:create`, `order:confirm`, `order:cancel`, `fulfillment:configure` (policies)
- **Key Sub-Screens**:
  1. **Custom Order / Preorder Configurator (`/orders/new`)**
     - Search concrete SKUs (`GET /api/v1/items`). **Critical rule**: Never submit a `TEMPLATE` item directly; resolve via `GET /api/v1/variants/...` attribute selector first.
     - Addon groups selector showing `minSelections`, `maxSelections`, `isMultiSelect`, and `freeAllowance` badges.
     - Per-line custom specs JSON (`customizationSpecs`), `customNotes`, optional `customBomId`, `customRoutingId`, `requiredSkills`, `isCustom`.
     - **Debounced (300ms) live availability & quote check**: `POST /api/v1/order-planning/availability`.
       - Displays `summary.overallStatus` banner: `READY_FROM_STOCK`, `MAKE_TO_ORDER_READY`, `MATERIAL_CONSTRAINED` (lists shortfalls `sku`, `requiredQty`, `availableQty`, `shortfallQty`), `CAPACITY_CONSTRAINED`.
       - Displays server-computed quote subtotal/discounts/total.
     - **Time-Slot Picker**: `GET /api/v1/order-planning/slots?locationId&orderType&from&to&requiredUnits&requiredProductionMinutes&requiredSkills`.
       - Color-coded cards: `OPEN`, `LIMITED`, `FULL`, `CAPACITY_CONSTRAINED`, `CUTOFF_PASSED`.
     - **Submit**: `POST /api/v1/order-planning/orders` (`autoPlanProduction`, `autoAssignOperators`, optional deposit fields).
     - **409 Conflict Resolution Modal**: Re-fetch slots/availability. Offer "Pick Next Open Slot" OR (only for `owner`/`admin`/`manager` with `order:confirm`) "Supervisor Override" requiring `overrideReason` (min 3 chars) -> resubmits with `overrideCapacity: true`.
  2. **Order Detail & Preorder Workflow Panel (`/orders/:orderId`)**
     - `GET /api/v1/order-planning/orders/:orderId/tracking` — 5-stage progress timeline (Confirmed -> Materials & Scheduling -> In Production % -> QC -> Ready/Fulfilled).
     - `GET /api/v1/order-planning/orders/:orderId/preorder-workflow` — Shows durable workflow stage (`AWAITING_RESTOCK`, `SCHEDULED`, `IN_PRODUCTION`, `READY`, `CANCELLED`), shortfalls, linked `batchIds`, `workItemIds`, `assignedShiftIds`, `assignedStaffIds`.
     - Actions:
       - **Plan Draft Order**: `POST /api/v1/order-planning/orders/:orderId/plan`
       - **Restock & Resume** (when paused in `AWAITING_RESTOCK`): `POST /api/v1/order-planning/orders/:orderId/restock-resume`
       - **Schedule Production**: `POST /api/v1/order-planning/orders/:orderId/schedule-production`
       - **Complete Production**: `POST /api/v1/order-planning/orders/:orderId/complete-production`
       - **Reschedule Slot**: `POST /api/v1/order-planning/orders/:orderId/reschedule` (atomically releases previous reservation)
       - **Cancel Order Planning**: `POST /api/v1/order-planning/orders/:orderId/cancel` (requires reason; cancels reservations, open batches/work items, and signals both `PREORDER_PRODUCTION` and `ORDER_FULFILLMENT` workflows)
     - Polling: every 10–15s while `IN_PRODUCTION` or `OUT_FOR_DELIVERY`; pause when tab hidden or terminal.
  3. **Capacity Policies (`/orders/policies`)**
     - `GET /api/v1/order-planning/capacity-policies?locationId`
     - `POST /api/v1/order-planning/capacity-policies` (gated by `fulfillment:configure`)
     - Document precedence clearly: `location + workCenter + orderType` -> `location + orderType` -> `location + default` -> `org default` -> system default.
     - Fields: `code`, `name`, `locationId`, `workCenterId`, `orderType`, `slotIntervalMinutes` (min 15), `maxOrdersPerSlot`, `maxUnitsPerSlot`, `maxProductionMinutesPerSlot`, `dailyProductionCapMinutes`, `minLeadTimeMinutes`, `cutoffLeadMinutes`, `maxStaffUtilizationPct` (10–200), `operatingHours` (UTC weekday `"0"`–`"6"` or `"ALL"`).

### 5.4 Production Dispatch Queue & Workforce Load Board (`/dispatch*`)
- **Personas**: Floor Supervisor, Plant Manager
- **Permissions**: `production:read`, `production:schedule`, `workItem:assign`, `workShift:read`
- **Dispatch Queue (`/dispatch`, `/dispatch/work-centers/:workCenterId`)**:
  - `GET /api/v1/production/schedule?locationId&from&to`
  - `GET /api/v1/production/work-centers/:workCenterId/dispatch-queue`
  - Card badges: batch number, item/variant SKU, linked `orderNumber`, `slotWindow`, `priority`, `status`, QC gate flag, custom specs summary.
  - Action: **Schedule / Rebalance Batch** -> `POST /api/v1/production/batches/:batchId/schedule` (`plannedStartAt`, `plannedEndAt`, `autoAssignOperators`, `syncWorkItems`).
  - Action: **Customize Workflow Preview & Apply** -> `GET /api/v1/production/batches/:batchId/workflow-preview`, `POST /api/v1/production/batches/:batchId/customize-workflow`.
- **Workforce Shift & Load Balancing Board (`/dispatch/load-board`)**:
  - Filters: `locationId`, `workCenterId`, `requiredSkills` multi-select, `from`, `to`.
  - `GET /api/v1/order-planning/workload` — displays operators pre-sorted by skill match, overload state, utilization %, remaining minutes.
  - Shows shift breakdown: `grossShiftMinutes`, `timeOffMinutes`, `netShiftMinutes`, `assignedWorkItemMinutes`, `assignedOperationMinutes`, `assignedJobCount`, `utilizationPct`.
  - Unassigned queue: `GET /api/v1/work-items?status=TODO`.
  - **1-Click Auto-Balance**: `POST /api/v1/order-planning/workload/assign` (without `preferredStaffId`).
  - **Manual Assign / Drag-and-Drop**: `POST /api/v1/order-planning/workload/assign` with `preferredStaffId`.
    - `400` if operator lacks required skill.
    - `409` if utilization exceeds `maxUtilizationPct` -> show supervisor override modal (`overrideCapacity: true` + `overrideReason`).
- **Polling**: every 15–30s; invalidate immediately after scheduling/assignment mutations.

### 5.5 Shop-Floor Operator Station (`/station*`)
- **Personas**: Machine Operator, Craftsperson (works seamlessly on touch tablets & kiosks)
- **Permissions**: `production:read`, `production:release`, `production:consume`, `production:complete`, `workItem:read`, `workItem:logTime`, `storage:upload`
- **My Queue (`/station/my-queue`)**:
  - `GET /api/v1/work-items/my-queue`
  - Show `FINISH_TO_START` dependency lock badges ("Waiting on predecessor").
  - Live timer controls: `POST /api/v1/work-items/:id/time-entries/start`, `stop`, manual `POST /api/v1/work-items/:id/time-entries`, status updates `PATCH /api/v1/work-items/:id/status`, review submission `POST /api/v1/work-items/:id/submit-review`.
- **Batch Execution View (`/station/batches/:batchId`)**:
  - `GET /api/v1/production/batches/:batchId`
  - Lifecycle controls:
    - Release: `POST /api/v1/production/batches/:batchId/release` (starts `PRODUCTION_BATCH` workflow)
    - Start: `POST /api/v1/production/batches/:batchId/start`
    - Cancel (only `PLANNED`/`RELEASED`/`IN_PROGRESS` with zero consumptions/time logs): `POST /api/v1/production/batches/:batchId/cancel` (cancels `PRODUCTION_BATCH` workflow)
  - Operations panel (`GET /api/v1/production/batches/:batchId/operations`):
    - Start (`POST .../operations/:opId/start`), Pause (`POST .../operations/:opId/pause`), Log Time (`POST .../operations/:opId/time-logs`), Complete (`POST .../operations/:opId/complete` — signals `operationCompleted`)
    - Attachments/Photos (`GET/POST/DELETE .../operations/:opId/files` via presigned storage upload)
  - Material Consumption panel:
    - Suggest FEFO/FIFO lots: `POST /api/v1/production/batches/:batchId/suggest-lots`
    - Consume lots: `POST /api/v1/production/batches/:batchId/consume`
  - Complete Batch modal:
    - `POST /api/v1/production/batches/:batchId/complete` (`actualOutputQty`, `scrapQty`, `backflushRemaining`).
    - Clearly explain result branch:
      - If QC gate disabled / no open checkpoints -> moves straight to `COMPLETED`, reserves stock to linked order, marks fulfillment `READY`, sends `PREORDER_READY` notification, signals `batchCompleted`.
      - If QC gate required or open checkpoints exist -> moves to **`QC_HOLD`** (output placed in `quarantinedQty`), routes to QA queue, keeps `PRODUCTION_BATCH` workflow open until QC release!

### 5.6 QA Inspection & Batch Release Station (`/qc*`)
- **Personas**: QA Inspector, Plant Manager
- **Permissions**: `production:read`, `production:qc`, `storage:upload`
- **Queue (`/qc`)**:
  - `GET /api/v1/production/batches?status=QC_HOLD`
  - Show linked order specs (`customizationSpecs`, `customNotes`), output lot quarantine qty, pending checkpoint count, age in queue.
- **Inspection Detail (`/qc/batches/:batchId`)**:
  - View batch + uploaded operator build proofs (`GET .../batches/:batchId/files`, `.../operations/:opId/files`).
  - Add ad-hoc checkpoint: `POST /api/v1/production/batches/:batchId/qc-checkpoints`.
  - Inspect checkpoint (`PASS_FAIL`, numeric tolerance, role-gated `SIGN_OFF`): `POST /api/v1/production/batches/:batchId/qc-checkpoints/:checkpointId/inspect`.
  - Upload QC evidence photos: `GET/POST/DELETE .../qc-checkpoints/:checkpointId/files`.
  - **Final Disposition Modal** (`POST /api/v1/production/batches/:batchId/qc-release`):
    - **`RELEASE`**: Clears quarantine -> `onHandQty`, allocates stock to linked order, marks order/fulfillment `READY`, consumes slot reservation, sends `PREORDER_READY`, and signals **`qcPassed` + `batchCompleted`** to `PRODUCTION_BATCH` + **`productionCompleted`** to `PREORDER_PRODUCTION`.
    - **`SCRAP`**: Scraps quarantined lot, marks order `PENDING_REVIEW`, and signals **`cancelProductionWorkflow`** if batch transitions to `CANCELLED`.
    - **`QUARANTINE`**: Keeps batch held in `QC_HOLD` / `FAILED` for rework or write-off.

### 5.7 Batches Archive, Costing & Electronic Batch Record (`/batches*`)
- **Personas**: Plant Manager, Finance/Costing, Compliance/Auditor
- **Permissions**: `production:read`, `production:costing`, `auditLog:read`
- **Archive (`/batches`)**: Filterable table (`status`, `qcStatus`, `locationId`, `itemId`, `orderId`, date range). Create manual stock batch (`POST /api/v1/production/batches`).
- **EBR Detail (`/batches/:batchId`)**:
  - Traceability: `GET /api/v1/production/batches/:batchId/traceability` (input raw lots -> consumed quantities -> output finished lot -> linked customer order)
  - Costing & Variance: `GET /api/v1/production/batches/:batchId/costing`, add manual cost entry `POST /api/v1/production/batches/:batchId/cost-entries`
  - Close Batch: `POST /api/v1/production/batches/:batchId/close`
  - Full Electronic Batch Record export view: `GET /api/v1/production/batches/:batchId/batch-record`
  - Attachments tab: `GET/POST/DELETE /api/v1/production/batches/:batchId/files`

### 5.8 Engineering Studio (`/engineering*`)
- **Personas**: Production Engineer, Admin
- **Permissions**: `production:read`, `production:create`, `production:update`
- **Tabs / Sub-Routes**:
  1. **Work Centers (`/engineering/work-centers`)**: CRUD (`GET/POST /api/v1/production/work-centers`, `GET/PATCH .../:id`). Captures `dailyCapacityMinutes`, `hourlyLaborRateCents`, `hourlyOverheadRateCents`, `locationId`.
  2. **Multi-Level BOMs (`/engineering/boms`)**: CRUD (`GET/POST/PATCH /api/v1/production/boms`), Activate (`POST .../:bomId/activate`), Clone Version (`POST .../:bomId/clone-version`), Multi-Level Explosion Calculator (`GET/POST .../:bomId/explode`, `POST .../items/:itemId/explode`), Effective Variant Engineering viewer (`GET .../items/:itemId/effective-engineering`).
  3. **Routings (`/engineering/routings`)**: CRUD (`GET/POST/PATCH /api/v1/production/routings`), Activate (`POST .../:routingId/activate`). Supports ordered operations, `workCenterId`, `setupMinutes`, `runMinutesPerUnit`, `requiresQcGate`, required skills.
  4. **Workflow Profiles (`/engineering/workflow-profiles`)**: CRUD (`GET/POST/PATCH/DELETE /api/v1/production/workflow-profiles`) + Match Tester (`POST .../workflow-profiles/match`). Allows custom QC checkpoints and operation rules by product/template/variant/category.

### 5.9 Inventory Lots, Material Shortfalls & Expiry (`/inventory`)
- **Personas**: Storekeeper, Plant Manager, QA
- **Permissions**: `inventory:read`, `inventory:adjust`, `inventory:transfer`, `inventory:manageExpiry`, `inventory:writeOff`
- **Features**:
  - Stock balances & movements (`GET /api/v1/inventory/balances`, `/movements`)
  - Lot browser & traceability (`GET /api/v1/inventory/lots`, `/lots/:lotId/traceability`, files)
  - Quick restock adjustment (`POST /api/v1/inventory/adjustments`) — automatically fires `notifyInventoryRestocked` to resume paused `PREORDER_PRODUCTION` workflows!
  - Transfer requests & shipments (`GET/POST /api/v1/inventory/transfer-requests`, `/transfers` — receive also triggers restock bridge)
  - Expiry dashboard & alerts (`GET /api/v1/inventory/expiry/policy`, `PUT .../policy`, `GET .../summary`, `GET .../lots`, `POST .../scan`, acknowledge/resolve/dismiss alerts, quarantine/write-off/extend expiry)

### 5.10 Fulfillment Ready Queue, Pickup & Delivery (`/fulfillment`)
- **Personas**: Counter Staff, Dispatcher, Courier Coordinator
- **Permissions**: `fulfillment:read`, `fulfillment:confirm`, `fulfillment:dispatch`, `fulfillment:recordPod`, `payment:record`
- **Features**:
  - Ready queue (`GET /api/v1/fulfillments?status=READY`)
  - Collect deposit/balance (cash or M-Pesa STK Push)
  - Confirm pickup handoff with verification code
  - Create/dispatch delivery runs or 3rd-party carrier shipments; OTP/POD capture; live delivery timeline

### 5.11 Unified Manager Approvals Inbox (`/approvals`)
- **Personas**: Manager, Admin, Owner
- **Permissions**: `workShift:approveSwap`, `workShift:approveAttendance`, `workItem:approve`
- **API Bindings**: `GET /api/v1/manager-approvals`, `GET /api/v1/manager-approvals/summary`, `POST /api/v1/manager-approvals/batch-decide`.
- Supports approving/rejecting shift swaps, geofence clock-in warnings, attendance logs, handover carryovers, and work-item review submissions in bulk with evidence preview.

### 5.12 Organization Workflows & Temporal Automation Console (`/workflows`)
- **Personas**: Org Owner, Admin, Ops Manager
- **Permissions**: `workflow:read`, `workflow:schedule`, `workflow:trigger`, `workflow:manage`
- **Tabs**:
  1. **Overview & Bundles (`?tab=overview`)**:
     - `GET /api/v1/workflows/status` — global Temporal health (`SELF_HOSTED`, `TEMPORAL_CLOUD`, or `DISABLED`)
     - `GET /api/v1/workflows/overview` & `GET /api/v1/workflows/metrics` — totals, completion/failure/fallback/deduplicated rates, active schedules
     - `GET /api/v1/workflows/bundles` — 4 provisioning cards (`STARTER`, `COMMERCE`, `WORKFORCE`, `FULL_ENTERPRISE`)
     - **1-Click Provision**: `POST /api/v1/workflows/provision` (`bundle`, `workflowTypes`, `enableSchedules`, `resetExisting`, `timezone`)
  2. **Built-In Workflow Policies (`?tab=policies`)**:
     - `GET /api/v1/workflows/catalog` + `GET /api/v1/workflows/policies`
     - Displays all **13 built-in policy-configurable workflow types** (plus `CUSTOM_RULE` catalog definition) with stages, signals, queries, and schema-driven config fields (`configFields[]`).
     - Edit form (`PUT /api/v1/workflows/policies/:workflowType`): `isEnabled`, `scheduleEnabled`, `cronExpression` / `intervalMinutes`, `timezone`, and typed `config` fields (SLA hours, dedupe cooldown seconds, target roles, thresholds).
     - Row actions: `Pause` (`POST .../pause`), `Resume` (`POST .../resume`), `Trigger Now` (`POST .../trigger`), `Reset to Catalog Defaults` (`POST .../reset`).
  3. **Custom Rule Workflows (`?tab=custom`)**:
     - `GET /api/v1/workflows/custom`
     - Builder modal (`POST /api/v1/workflows/custom`, `PUT /api/v1/workflows/custom/:id`, `DELETE .../custom/:id`, `POST .../custom/:id/trigger`):
       - Trigger types: `MANUAL`, `SCHEDULE`, `LOW_STOCK_THRESHOLD`, `EXPIRY_THRESHOLD`, `OVERDUE_APPROVALS`, `ORDER_SLA_BREACH`
       - Conditions: `locationId`, `minThresholdCount`, `onlyWhenConditionMatches`
       - Ordered steps (1–20): `NOTIFY_ROLES`, `CREATE_WORK_ITEM`, `TRIGGER_WORKFLOW`, `DISPATCH_WEBHOOK`, `AUDIT_CHECKPOINT`
       - Dedupe window (`0–86400s`) and optional cron/interval schedule
  4. **Execution Run Logs (`?tab=runs`)**:
     - `GET /api/v1/workflows/runs` (cursor pagination, filters: `workflowType`, `status`, `entityType`, `entityId`)
     - Manual start modal: `POST /api/v1/workflows/runs` (`workflowType`, `entityType`, `entityId`, `allowDuplicate`, `forceRun`, `input`)
     - Run detail drawer: `GET /api/v1/workflows/runs/:workflowId` (shows DB record + live Temporal execution state)
     - Actions: **Send Signal** (`POST .../runs/:workflowId/signal` with `signalName` + JSON payload, pre-populated from catalog signals) and **Cancel** (`POST .../runs/:workflowId/cancel`).

### 5.13 Devices & Staff Check-In Credentials (`/settings/devices`)
- **Personas**: Org Owner, Admin
- **Permissions**: `device:read`, `device:create`, `device:approve`, `device:update`, `device:revoke`, `device:manageCheckIns`
- **API Bindings**: `GET/POST /api/v1/devices`, `GET/PATCH/DELETE /api/v1/devices/:deviceId`, `POST .../:deviceId/setup-token`, `POST .../:deviceId/force-checkout`, `GET .../:deviceId/activity`, `POST .../:deviceId/revoke`, `PUT/DELETE /api/v1/devices/staff/:staffId/credential`.

---

## 6. Unified State Machines & Badge Semantics

| Domain | States | Suggested Badge Tone |
| --- | --- | --- |
| `OrderPlanningStatus` | `UNPLANNED` (neutral), `PENDING_REVIEW` (danger/amber), `SCHEDULED` (info), `IN_PRODUCTION` (blue), `READY` (success), `COMPLETED` (muted success), `CANCELLED` (muted) | Highlight `PENDING_REVIEW` in action queues |
| `SlotState` | `OPEN` (success), `LIMITED` (amber), `FULL` (danger), `CAPACITY_CONSTRAINED` (orange), `CUTOFF_PASSED` (disabled/gray) | Disable standard selection on `FULL`/`CUTOFF_PASSED` |
| `ProductionBatchStatus` | `PLANNED` (neutral), `RELEASED` (info), `IN_PROGRESS` (blue), `QC_HOLD` (amber), `COMPLETED` (success), `CANCELLED` (muted) | Route `QC_HOLD` strictly to QA Station |
| `ProductionQcStatus` | `NOT_REQUIRED` (muted), `PENDING` (amber), `PASSED` (success), `FAILED` (danger) | Blocks order reservation while `PENDING`/`FAILED` |
| `WorkflowExecutionStatus` | `RUNNING` (blue), `COMPLETED` (success), `FAILED` (danger), `CANCELLED` (muted), `FALLBACK_EXECUTED` (amber — Temporal offline) | Surface fallback badge clearly with explanation |
| `FulfillmentStatus` | `PENDING`, `IN_PROGRESS`, `READY` (success), `OUT_FOR_DELIVERY` (blue), `COMPLETED`, `CANCELLED` | `READY` enables pickup/dispatch |
| `PreorderDepositStatus` | `NOT_REQUIRED`, `UNPAID` (danger), `PARTIAL` (amber), `PAID` (success) | Block confirm when deposit required & unpaid |

---

## 7. Complete 14-Workflow Temporal Automation Reference

Every workflow ID is strictly tenant-scoped: `org:<organizationId>:<WORKFLOW_TYPE>:<entityRef>`.
Schedules are strictly tenant-scoped per organization.

| # | `workflowType` | Workflow Function | Bundle | Trigger / Start Source | Signals Handled |
| --- | --- | --- | --- | --- | --- |
| 1 | `EXPIRY_SCAN` | `expiryScanWorkflow` | STARTER | Schedule / Manual | — |
| 2 | `SCHEDULED_REPORTS` | `scheduledReportWorkflow` | STARTER | Schedule / Manual | — |
| 3 | `COMMUNICATION_OUTBOX` | `communicationOutboxWorkflow` | STARTER | Schedule / Manual | — |
| 4 | `BILLING_LIFECYCLE` | `billingLifecycleWorkflow` | STARTER | Schedule + `OrgBillingService.createCheckoutInvoice` | `paymentReceived` (now signals both `subscription.id` & `invoice.id` when distinct), `subscriptionActivated`, `cancelBillingWorkflow` |
| 5 | `ORDER_FULFILLMENT` | `orderFulfillmentWorkflow` | COMMERCE | `OrdersService.posCheckout` / `confirmB2bOrder` | `orderPaymentConfirmed`, `fulfillmentUpdated`, `deliveryCompleted`, `cancelOrderWorkflow` (now signaled by `cancelOrderPlanning`) |
| 6 | `PROCUREMENT_LIFECYCLE` | `procurementLifecycleWorkflow` | COMMERCE | `PurchaseOrdersService.submitPurchaseOrder` | `goodsReceived`, `qcCompleted`, `vendorBillPaid`, `cancelProcurementWorkflow` (now signaled by `cancelPurchaseOrder`) |
| 7 | `PRODUCTION_BATCH` | `productionBatchWorkflow` | COMMERCE | `ProductionService.releaseBatch` | `operationCompleted`, `qcPassed` (now signaled by `qcReleaseBatch(RELEASE)`), `batchCompleted` (now gated behind `COMPLETED` instead of firing on `QC_HOLD`), `cancelProductionWorkflow` (now signaled by `cancelBatch` & `qcReleaseBatch(SCRAP)`) |
| 8 | `PREORDER_PRODUCTION` | `preorderProductionWorkflow` | COMMERCE | `OrdersService.confirmB2bOrder` / `OrderPlanningService` | `materialsRestocked`, `scheduleUpdated`, `productionCompleted`, `cancelPreorderWorkflow` |
| 9 | `ORGANIZATION_ONBOARDING` | `organizationOnboardingWorkflow` | FULL_ENTERPRISE | Better Auth `afterCreateOrganization` | `onboardingCompleted`, `skipOnboardingReminders` |
| 10 | `STAFF_SHIFT_AUTOMATION` | `staffShiftAutomationWorkflow` | WORKFORCE | `ShiftSchedulingService.createShift` / `publishShifts` | `shiftClaimed`, `cancelShiftAutomation` |
| 11 | `WORK_ITEM_SLA` | `workItemSlaWorkflow` | WORKFORCE | `WorkItemsService.createWorkItem` (when `dueAt` set) | `workItemCompleted`, `workItemDueUpdated`, `cancelWorkItemSla` |
| 12 | `APPROVAL_ESCALATION` | `approvalEscalationWorkflow` | WORKFORCE | `ShiftSchedulingService` / `WorkItemsService` | `approvalResolved`, `cancelApprovalEscalation` |
| 13 | `CRM_SYNC` | `crmSyncWorkflow` | WORKFORCE | `CrmWebhookService.ingestWebhook` / Schedule | — |
| 14 | `CUSTOM_RULE` | `customRuleWorkflow` | Custom (per org) | Manual / Schedule / Rule Trigger | — |

### 4 Provisioning Bundles
- **`STARTER`**: `EXPIRY_SCAN`, `SCHEDULED_REPORTS`, `COMMUNICATION_OUTBOX`, `BILLING_LIFECYCLE`
- **`COMMERCE`**: `EXPIRY_SCAN`, `ORDER_FULFILLMENT`, `PROCUREMENT_LIFECYCLE`, `PRODUCTION_BATCH`, `PREORDER_PRODUCTION`
- **`WORKFORCE`**: `STAFF_SHIFT_AUTOMATION`, `WORK_ITEM_SLA`, `APPROVAL_ESCALATION`, `CRM_SYNC`
- **`FULL_ENTERPRISE`**: All 13 built-in workflow types (excludes `CUSTOM_RULE`, which is authored per organization)

---

## 8. Multi-Organization, Branch & Security Checklist for the UI Agent

- [ ] **Never cache records across org switches** — clear query caches, active selections, and draft forms when `activeOrganizationId` changes.
- [ ] **Never send raw `TEMPLATE` items** to availability checks, orders, or production batch creation.
- [ ] **Never trust client-computed prices or capacity** — always display server quote totals and handle `409 Conflict` gracefully.
- [ ] **Never expose `overrideCapacity` controls** to non-privileged roles (`viewer`, `member`) or customer portals.
- [ ] **Enforce branch lock UX on kiosks** — always show device name, branch location, and active operator; catch `DEVICE_CHECKIN_REQUIRED` globally.
- [ ] **Never store long-lived secrets in client bundles** — use Better Auth `HttpOnly` cookies (`credentials: "include"`), keep device credentials scoped to the terminal, and never render raw API keys after initial issuance.
- [ ] **Pause polling cleanly** — stop interval polling when `document.hidden === true` or once an order/batch/workflow reaches a terminal state.
- [ ] **Use presigned uploads** via `sdk.storage` before registering batch/operation/QC attachment records.

---

## 9. Verified API Fixes & Documentation Notes

During production readiness verification, the following real API & workflow lifecycle defects were found and fixed:
1. **`PRODUCTION_BATCH` workflow premature completion on `QC_HOLD`** — `completeBatch` now signals `batchCompleted` only when exiting directly to `COMPLETED`, keeping QC-held batches alive until QA disposition.
2. **`PRODUCTION_BATCH` QC release & scrap signals** — `qcReleaseBatch` now signals `qcPassed` + `batchCompleted` on `RELEASE` -> `COMPLETED`, and `cancelProductionWorkflow` on `SCRAP` -> `CANCELLED`.
3. **`PRODUCTION_BATCH` cancellation signal** — `cancelBatch` now signals `cancelProductionWorkflow`.
4. **`PROCUREMENT_LIFECYCLE` cancellation signal** — `cancelPurchaseOrder` now signals `cancelProcurementWorkflow`.
5. **`ORDER_FULFILLMENT` cancellation signal** — `cancelOrderPlanning` now cancels both `PREORDER_PRODUCTION` and `ORDER_FULFILLMENT`.
6. **`BILLING_LIFECYCLE` first-time subscription payment signal** — `queryMpesaPaymentStatus` and `simulateMpesaCallback` now signal both `subscription.id` and `invoice.id` when distinct so workflows started before a subscription row existed always receive `paymentReceived`.
7. **Note on `docs/temporal-workflows.md` drift** — the legacy doc lists only 12 workflows and omits `APPROVAL_ESCALATION`, `CUSTOM_RULE`, and the `/overview`, `/metrics`, `/bundles`, `/provision`, `/custom`, and `/policies/:type/reset` endpoints. Treat **Section 5.12** and **Section 7** of this document as authoritative for `prod`.
