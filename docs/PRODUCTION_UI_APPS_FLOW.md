# Production UI Applications Architecture & End-to-End Flow Guide

This guide documents every domain workflow, screen state, `@scace/sdk` integration pattern, state machine, concurrency rule, and permission boundary required to build the production frontend applications on top of `@scace/api` and `@scace/sdk`.

---

## 1. UI Application Topology

The backend is designed around strict separation between **organization ERP workspaces**, **branch-locked shop-floor/POS terminals**, **field courier apps**, and **customer self-service portals**. Build or compose your frontend suite around these focused application surfaces:

| App Surface | Primary Personas | Auth Mechanism | Key SDK Namespaces |
| --- | --- | --- | --- |
| **Auth Portal** (`apps/auth`) | Staff, Admins, OAuth/MCP Users | Better Auth session + Organization switcher + PKCE consent | `sdk.auth`, `sdk.organizations` |
| **ERP Operations & Order Planning Console** | Merchandisers, Sales Ops, Plant Managers | Better Auth cookie/bearer + `X-Organization-Id` | `sdk.orderPlanning`, `sdk.orders`, `sdk.pricing`, `sdk.items`, `sdk.variants`, `sdk.customers`, `sdk.engineering` |
| **Workforce Shift & Load Management Board** | Floor Supervisors, HR/Schedulers, Staff | Better Auth + `X-Organization-Id` | `sdk.workShifts`, `sdk.timeOff`, `sdk.holidays`, `sdk.workItems`, `sdk.orderPlanning`, `sdk.staff`, `sdk.performance` |
| **Production Floor & QC Kiosk** | Machine Operators, Crafters, QA Inspectors | Device Credential (`scace_dev_*`) + Staff Check-In (`X-Device-Checkin-Token`) or Better Auth | `sdk.devices`, `sdk.production`, `sdk.workItems`, `sdk.engineering`, `sdk.inventory`, `sdk.expiry` |
| **POS & Branch Preorder Counter** | Cashiers, Store Associates | Device Credential + Staff Check-In (`X-Device-Checkin-Token`) | `sdk.devices`, `sdk.orderPlanning`, `sdk.orders`, `sdk.fulfillments`, `sdk.mpesa`, `sdk.payments` |
| **Fulfillment & Courier Delivery App** | Dispatchers, Drivers, Pickers | Better Auth or Device Credential + Check-In | `sdk.fulfillments`, `sdk.deliveryRuns`, `sdk.deliveryFleet`, `sdk.deliveryCarriers`, `sdk.staffJobs`, `sdk.tracking` |
| **Customer Storefront & Self-Service Portal** | B2B Buyers & Retail End-Customers | Customer Auth JWT + Refresh (`HttpOnly` cookie / token) | `sdk.customerAuth`, `sdk.customerPortal`, `sdk.tracking` |

---

## 2. Authentication, Client Setup & Error Handling (`@scace/sdk`)

All web and mobile UI apps should communicate through `@scace/sdk` (`createScaceClient`). Never construct raw `fetch` headers manually across components.

### 2.1 SDK Client Initialization Per App Type

#### A. ERP Operations, Workforce & Admin Apps (Better Auth User Session)

```ts
import { createScaceClient, isScaceApiError } from "@scace/sdk";

export const erpSdk = createScaceClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL,
  credentials: "include", // sends Better Auth session cookie automatically
});

// After org selection or workspace switch:
erpSdk.setOrganizationId(activeOrgId);
```

- Redirect unauthenticated users (`401`) or users without an active organization (`No active organization selected`) to `apps/auth` (`/sign-in` or `/workspaces`).
- On workspace load, fetch effective RBAC permissions once and cache per org:
  ```ts
  const { permissions, role } = await erpSdk.organizations.getPermissions();
  ```
  Gate action buttons cleanly (e.g., hide capacity-policy editing unless `fulfillment.includes("configure")`; hide supervisor capacity overrides unless `order.includes("confirm")` or role is `owner`/`admin`/`manager`). The backend enforces every permission server-side via `@RequiredOrgPermissions(...)`.

#### B. Branch-Locked POS, Production Floor & QC Kiosks (`scace_dev_*` + Staff PIN Check-In)

1. Provision the device once in ERP Admin (`POST /api/v1/devices` + `POST /api/v1/devices/:deviceId/setup-token`).
2. Initialize the terminal using the one-time setup token (`POST /api/v1/devices/initialize`):
   ```ts
   const init = await kioskSdk.devices.initialize({ setupToken });
   // Persist init.deviceCredential (scace_dev_*) in secure local storage / OS keychain
   kioskSdk.setDeviceCredential(init.deviceCredential);
   kioskSdk.setOrganizationId(init.device.organizationId);
   ```
3. Before an operator can start batches, consume inventory, release QC, or ring up orders (`DEVICE_CHECKIN_REQUIRED`), show a **Staff Check-In Lock Screen**:
   ```ts
   const checkIn = await kioskSdk.devices.checkIn({
     staffId,
     pin: enteredPin, // or badgeToken
   });
   kioskSdk.setDeviceCheckInToken(checkIn.checkInToken);
   ```
4. Every request now automatically attributes `actorStaffId` / `deviceId` / `locationId` to the active operator and rejects cross-branch actions. Call `kioskSdk.devices.checkOut()` when switching shifts.

#### C. Customer Storefront & Self-Service Portal (`customerAuth` + `customerPortal`)

```ts
export const portalSdk = createScaceClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL,
  credentials: "include", // carries the HttpOnly scace_customer_refresh cookie
});

// Sign in via email/phone + password OR OTP:
const login = await portalSdk.customerAuth.loginWithPassword({
  organizationId: STORE_ORG_ID,
  identifier: emailOrPhone,
  password,
});

// Configure SDK for automatic 401 token refresh:
portalSdk.setCustomerToken(login.accessToken, {
  refreshToken: login.refreshToken,
  useCookieRefresh: true,
  onTokenRefreshed: (tokens) => {
    sessionStorage.setItem("customer_access_token", tokens.accessToken);
  },
});
```

> **Security Rule**: Customer Portal tokens (`customerAccountId`, `customerId`, `organizationId`) are isolated by `CustomerAuthGuard` and `CustomerContextInterceptor`. Never pass ERP staff endpoints or internal staff metrics to customer UI routes.

### 2.2 Standardized Error Handling & Concurrency UI

Use `sdk.safe(...)` or `isScaceApiError(err)` across every form and mutation:

```ts
const res = await erpSdk.safe(erpSdk.orderPlanning.createPlannedOrder(payload));
if (!res.ok) {
  if (res.error.isConflict()) {
    // 409 CONFLICT: Slot capacity filled concurrently, worker exceeded max utilization,
    // or batch state changed. Refresh slots/workload and show resolution UI.
  }
  if (res.error.isValidationError()) {
    // Render field-level Zod issues from res.error.issues
  }
  showToast({
    title: res.error.message,
    referenceId: res.error.requestId ?? res.error.sentryEventId,
  });
}
```

---

## 3. Unified State Machines & Lifecycle Architecture

### 3.1 Custom Order / Preorder Closed Loop

```
[Availability & Quote Check]
  |-- stock covers qty? -----------------> READY_FROM_STOCK (Immediate reserve -> Fulfillment READY)
  |-- needs MTO & BOM materials ok? -----> MAKE_TO_ORDER_READY
  |-- missing BOM materials? ------------> MATERIAL_CONSTRAINED (Show shortfalls / block auto-plan or require PO)
  |-- slot full / cutoff / staff load? --> CAPACITY_CONSTRAINED (409 unless authorized Supervisor Override)
        |
        v (Order Confirmed + Active Slot Reservation Created)
  [OrderPlanningStatus]
     UNPLANNED -> SCHEDULED -> IN_PRODUCTION (Linked ProductionBatch + Operations + WorkItems)
                                   |
        +--------------------------+--------------------------+
        | (QC Gate = true)                                    | (QC Gate = false)
        v                                                     v
  Batch: QC_HOLD (output in StockLot.quarantinedQty)     Batch: COMPLETED
        |                                                     |
        +-- qcReleaseBatch(RELEASE) --------------------------+
        |       -> Releases quarantine to StockBalance        |
        |       -> Allocates & reserves stock to OrderLine    |
        |       -> Consumes OrderCapacityReservation          |
        |       -> Marks OrderPlanningStatus = READY          |
        |       -> Marks OrderFulfillment = READY             |
        |       -> Auto-dispatches PREORDER_READY SMS/Email   |
        |                                                     |
        +-- qcReleaseBatch(SCRAP) / cancelBatch -------------> OrderPlanningStatus = PENDING_REVIEW
                                                              (Alert on Operations Dashboard)
```

### 3.2 Core Enum Reference for UI Badges & Transitions

| Domain | Enum | States | UI Display & Trigger Notes |
| --- | --- | --- | --- |
| Order Type | `OrderType` | `STANDARD`, `CUSTOM`, `PREORDER` | Determines whether custom specs (`isCustom`), slot reservation, and MTO batches apply. |
| Order Status | `OrderStatus` | `DRAFT`, `CONFIRMED`, `FULFILLED`, `CANCELLED` | `DRAFT` orders can be planned later via `planExistingOrder`. Canceling releases stock + slot reservations. |
| Order Planning | `OrderPlanningStatus` | `UNPLANNED`, `PENDING_REVIEW`, `SCHEDULED`, `IN_PRODUCTION`, `READY`, `COMPLETED`, `CANCELLED` | `READY` unlocks pickup handoff or courier dispatch; `PENDING_REVIEW` flags scrapped/cancelled linked batches. |
| Slot Reservation | `CapacityReservationStatus` | `ACTIVE`, `CONSUMED`, `RELEASED` | `ACTIVE` counts against slot ceilings; `CONSUMED` once fulfillment reaches `READY`; `RELEASED` on reschedule/cancel. |
| Batch Status | `ProductionBatchStatus` | `PLANNED`, `RELEASED`, `IN_PROGRESS`, `QC_HOLD`, `COMPLETED`, `CANCELLED` | `QC_HOLD` blocks finished inventory reservation to the customer order until QC passes. |
| QC Status | `ProductionQcStatus` | `NOT_REQUIRED`, `PENDING`, `PASSED`, `FAILED` | Drives badge on Production & Order Tracking screens. |
| Fulfillment | `FulfillmentStatus` | `PENDING`, `IN_PROGRESS`, `READY`, `OUT_FOR_DELIVERY`, `COMPLETED`, `CANCELLED` | Transitions automatically to `READY` when stock is reserved or final linked batch clears QC. |
| Delivery Stage | `DeliveryStage` | `NONE`, `PENDING_DISPATCH`, `ASSIGNED_TO_RUN`, `OUT_FOR_DELIVERY`, `DELIVERED`, `FAILED_ATTEMPT`, `RETURNED` | Drives courier & customer live tracking milestones. |
| Deposit Status | `PreorderDepositStatus` | `NOT_REQUIRED`, `UNPAID`, `PARTIAL`, `PAID` | Enforces confirmation hold when `requireDepositBeforeConfirm` is enabled on preorder checkout. |

---

## 4. Detailed UI Application Flows

### Flow 1 — Engineering, Workforce & Capacity Policy Setup (Admin Console)

**Target Users**: Organization Owner, Admin, Operations Manager  
**Goal**: Configure BOMs, Routings, Work Centers, Staff Skills/Shifts, and Time-Slot Capacity Policies before opening preorders or custom builds.

#### Step-by-Step Screen Flow
1. **Work Centers & Stations (`/admin/production/work-centers`)**:
   - Create and activate work centers (`sdk.engineering.createWorkCenter`) with `dailyCapacityMinutes`, `hourlyLaborRateCents`, `hourlyOverheadRateCents`, and `locationId`.
2. **Bills of Materials & Routings (`/admin/engineering/items/:itemId`)**:
   - Create BOM (`sdk.engineering.createBom`) with component items, `baseQuantity`, `scrapBps`, and `issueMethod` (`BACKFLUSH` or `MANUAL`), then `sdk.engineering.activateBom`.
   - Create Routing (`sdk.engineering.createRouting`) with ordered operations (`workCenterId`, `setupMinutes`, `runMinutesPerUnit`, `requiresQcGate`), then `sdk.engineering.activateRouting`.
   - If an item is customizable, enable `requiresQcGate: true` on finishing/engraving operations so finished lots stop in `QC_HOLD` prior to customer notification.
3. **Staff Skills & Shift Roster (`/admin/workforce/shifts`)**:
   - Ensure active staff profiles (`sdk.staff.listStaff`) have `skills` tags matching routing/custom requirements (e.g., `["ENGRAVING", "ASSEMBLY"]`).
   - Generate or publish weekly shifts (`sdk.workShifts.generateRoster`, `sdk.workShifts.publishShifts`). Approved `sdk.timeOff` leaves automatically deduct from net shift capacity.
4. **Capacity Policy Configuration (`/admin/order-planning/policies`)**:
   - Call `sdk.orderPlanning.listCapacityPolicies({ locationId })`.
   - Upsert policy via `sdk.orderPlanning.upsertCapacityPolicy`:
     - **Precedence**: Policies resolve from most-specific to least-specific (`location + workCenter + orderType` -> `location + orderType` -> `location + default` -> organization default -> system defaults).
     - **Fields**: `code`, `name`, `locationId`, `workCenterId`, `orderType`, `slotIntervalMinutes` (min 15), `maxOrdersPerSlot`, `maxUnitsPerSlot`, `maxProductionMinutesPerSlot`, `dailyProductionCapMinutes`, `minLeadTimeMinutes`, `cutoffLeadMinutes`, `maxStaffUtilizationPct` (10–200), and `operatingHours` JSON keyed by UTC weekday `"0"`–`"6"` or `"ALL"` (`{ enabled, startHour, endHour }`).

---

### Flow 2 — ERP / POS Custom Order & Preorder Configurator

**Target Users**: Sales Reps, POS Cashiers, Merchandisers  
**Goal**: Configure custom specs or preorders, preview real-time price + stock/BOM readiness + slot availability, and submit the order with optional supervisor capacity override.

#### Step-by-Step Screen Flow
1. **Catalog & Variant Selection**:
   - Search items via `sdk.items.listItems`.
   - If `item.variantKind === "TEMPLATE"`, fetch attributes via `sdk.variants.getTemplate(itemId)` and resolve a concrete SKU via `sdk.variants.resolveByAttributes(templateId, { attributes })`. Never send a `TEMPLATE` itemId to availability or order creation.
2. **Customization & Quantity Configuration**:
   - Per cart line, capture `isCustom` (`true` forces Make-to-Order even if stock exists), `customizationSpecs` (structured JSON like `{ engravingText, finishColor, sizeNotes }`), `customNotes`, optional `customBomId` / `customRoutingId` / `requiredSkills`, `requestedDueAt`, `packId`, and optional `overrideUnitPriceCents` (ERP staff only).
3. **Live Availability & Price Quote Preview** *(debounced ~300ms on cart/slot change)*:
   - Call `sdk.orderPlanning.evaluateAvailability({ locationId, customerId, orderType, promoCodes, targetSlotStart, lines })`.
   - Render:
     - **Server Quote**: `quote.totalCents`, `quote.subtotalCents`, `quote.totalDiscountCents`, per-line `finalLineTotalCents`.
     - **Overall Readiness Banner (`summary.overallStatus`)**:
       - `READY_FROM_STOCK`: Green badge ("In Stock — Ready Immediately").
       - `MAKE_TO_ORDER_READY`: Blue badge ("Materials Ready — Estimated Xm Production").
       - `MATERIAL_CONSTRAINED`: Amber/Red warning listing `line.materialShortfalls[]` (`sku`, `requiredQty`, `availableQty`, `shortfallQty`) so staff can adjust qty, choose another branch, or inform the customer.
       - `CAPACITY_CONSTRAINED`: Red warning on selected slot (`targetSlot`).
4. **Interactive Time-Slot Picker**:
   - Fetch slots for a date range (`from`, `to`) passing the computed cart load:
     ```ts
     const slotRes = await erpSdk.orderPlanning.getAvailableSlots({
       locationId,
       orderType,
       from: dayStartIso,
       to: dayEndIso,
       requiredUnits: availability.summary.totalRequestedBaseUnits,
       requiredProductionMinutes: availability.summary.totalEstimatedProductionMinutes,
       requiredSkills,
     });
     ```
   - Render slot cards color-coded by `slot.state`:
     - `OPEN` (Green — shows `remainingOrders` & `remainingUnits`),
     - `LIMITED` (Amber — >75% projected load or low remaining capacity),
     - `FULL` (Gray/Red — disables standard selection),
     - `CAPACITY_CONSTRAINED` (Orange — staff utilization exceeds `maxStaffUtilizationPct`),
     - `CUTOFF_PASSED` (Disabled — past booking cutoff).
5. **Checkout, Deposit & Submission**:
   - Choose `fulfillmentType` (`PREORDER`, `PICKUP`, or `DELIVERY`) and delivery address/instructions if `DELIVERY`.
   - For preorders requiring a deposit, set `depositRequiredCents`, `requireDepositBeforeConfirm: true`, and either `cashPaymentCents` or collect M-Pesa STK Push after creation (`sdk.fulfillments.initiateFulfillmentMpesaStkPush`).
   - Submit via `sdk.orderPlanning.createPlannedOrder(...)` with `autoPlanProduction: true` and `autoAssignOperators: true`.
6. **Concurrency Conflict & Supervisor Override Modal**:
   - If submission returns **`409 Conflict`** (e.g., another cashier took the last slot or a component stock balance changed during checkout):
     - Re-fetch `getAvailableSlots` and `evaluateAvailability`.
     - Offer two actions: **"Pick Next Open Slot"** OR (if the signed-in user has `owner`/`admin`/`manager` role) **"Supervisor Override"**:
       - Prompt for `overrideReason` (min 3 chars).
       - Re-submit `createPlannedOrder` with `overrideCapacity: true` and `overrideReason`.
       - The backend records an immutable `AuditLog` (`order_planning.capacity_override`) and tags `OrderCapacityReservation.overridden = true`.
       - Non-privileged roles (`viewer`, `member`) receive `403 Forbidden` if they attempt `overrideCapacity: true`.

---

### Flow 3 — Planning Draft Orders, Rescheduling Slots & Cancellations (ERP Order Desk)

**Target Users**: Sales Coordinators, Order Managers  
**Goal**: Convert existing `DRAFT` / `UNPLANNED` B2B orders into scheduled production plans, move slot windows without orphaned reservations, or cancel safely.

1. **Plan an Existing Draft Order (`/orders/:orderId`)**:
   - When `order.planningStatus === "UNPLANNED"` or `"PENDING_REVIEW"`, render a **"Schedule & Plan Production"** drawer.
   - Run `evaluateAvailability` + `getAvailableSlots` using the order's lines and `locationId`.
   - Call `sdk.orderPlanning.planExistingOrder(orderId, { slotWindowStart, slotWindowEnd, scheduledTargetAt, priority, autoAssignOperators: true, reserveAvailableStock: true })`.
   - Reserves on-hand finished goods immediately, creates `OrderCapacityReservation` + `OrderFulfillment`, and spawns linked `ProductionBatch` jobs for unreserved/custom lines.
2. **Reschedule Time Slot (`/orders/:orderId/reschedule`)**:
   - Select a new slot via `getAvailableSlots`.
   - Call `sdk.orderPlanning.rescheduleOrderSlot(orderId, { slotWindowStart, slotWindowEnd, overrideCapacity, overrideReason })`.
   - Backend atomically marks previous `ACTIVE` capacity reservations as `RELEASED`, verifies capacity on the new slot, creates a new `ACTIVE` reservation, and updates `Order.scheduledTargetAt`, `OrderFulfillment.scheduledFulfillmentAt`, and linked open `ProductionBatch.plannedEndAt`.
3. **Cancel Planned Order (`/orders/:orderId/cancel`)**:
   - Confirm modal with cancellation reason -> `sdk.orderPlanning.cancelOrderPlanning(orderId, { reason })`.
   - Atomically releases `OrderCapacityReservation` (`RELEASED`), returns reserved finished stock to `StockBalance.reservedQty`, cancels open linked `ProductionBatch` / `WorkItem` / `OrderFulfillment` records, and logs an audit entry.
   - **Rule**: Dispatched/fulfilled orders (`FULFILLED`) cannot be cancelled through planning and must follow return/credit workflows.

---

### Flow 4 — Workforce Shift Roster & Load Balancing Board

**Target Users**: Floor Supervisors, Team Leads  
**Goal**: Monitor real-time operator capacity utilization and rebalance work across qualified staff without exceeding shift ceilings.

#### Screen Layout (`/workforce/load-board`)
- **Filters**: `locationId`, `workCenterId`, `requiredSkills` multi-select, date window (`from`, `to`).
- **KPI / Operator Cards**: Fetch from `sdk.orderPlanning.getWorkloadOverview({ locationId, workCenterId, from, to, requiredSkills })`.
  - Backend returns `staff[]` automatically sorted by `(matchesRequiredSkills DESC, overloaded ASC, utilizationPct ASC, remainingMinutes DESC)`:
    - `displayName`, `employeeCode`, `skills[]`, `matchesRequiredSkills`
    - `grossShiftMinutes`, `timeOffMinutes`, `netShiftMinutes`
    - Breakdown: `assignedWorkItemMinutes`, `assignedOperationMinutes`, `assignedJobCount` (`assignedJobEstimatedMinutes`), `totalAssignedMinutes`, `remainingMinutes`
    - `utilizationPct` progress bar (`<75%` Green, `75%–maxStaffUtilizationPct` Amber, `>=maxStaffUtilizationPct` Red + `"OVERLOADED"` badge)
- **Unassigned Queue**: Query unassigned `WorkItem` rows via `sdk.workItems.listWorkItems({ status: "TODO" })` or unscheduled `ProductionBatch` operations via `sdk.production.getScheduleOverview(...)`.

#### Load Assignment Actions
1. **Auto-Balance Selection (1-Click)**:
   - Select target `orderId`, `operationIds`, `staffJobIds`, or `workItemIds` and click **"Auto-Assign Balanced"** -> calls:
     ```ts
     await erpSdk.orderPlanning.assignBalancedLoad({
       locationId,
       workCenterId,
       orderId,
       operationIds,
       staffJobIds,
       workItemIds,
       requiredSkills,
       maxUtilizationPct: policyCeiling, // optional
     });
     ```
   - Backend simulates cumulative assignments against `netShiftMinutes` across candidates matching `requiredSkills`, picking the lowest-projected-utilization worker for each item in order.
2. **Manual Drag/Drop to Specific Operator (`preferredStaffId`)**:
   - Pass `preferredStaffId` to `assignBalancedLoad`.
   - If the target worker would exceed `maxUtilizationPct` (or lacks required skills), the backend returns **`400` (missing skill)** or **`409 Conflict` (`Staff member "..." would reach X% utilization`)**.
   - On `409`, supervisors can confirm an override dialog requiring `overrideReason` (`overrideCapacity: true`) or drop onto a recommended green worker instead.

---

### Flow 5 — Production Execution, Work Items & QC Release Station

**Target Users**: Machine Operators, Workshop Craftspeople, QA Inspectors  
**Goal**: Execute make-to-order (MTO) batches linked to custom/preorders, track time & materials, complete QC checkpoints, and trigger automatic order readiness.

#### 5.1 Production Dispatch Queue (`/production/queue`)
- Call `sdk.production.getScheduleOverview({ locationId, from, to })` or `sdk.production.getWorkCenterDispatchQueue(workCenterId)`.
- Display linked order badges on each batch card (`batch.orderId`, `orderNumber`, `planningStatus`, `slotWindowStart..End`, `priority`).
- To manually schedule or rebalance a `PLANNED` batch onto published shifts:
  ```ts
  await kioskSdk.production.scheduleBatch(batchId, {
    plannedStartAt,
    plannedEndAt,
    autoAssignOperators: true,
    syncWorkItems: true,
  });
  ```
  - Backend prioritizes **published shift coverage (`staffShift`)** minus approved `timeOffRequest`, filters by `skills`, scores existing work-item load (`< 90%` preference), sets `ProductionOperation.assignedStaffId`, and generates linked `WorkItem` tasks automatically.

#### 5.2 Operator Task & Batch Execution (`/production/operator-station`)
1. Operator opens "My Queue" via `sdk.workItems.getMyWorkQueue()` alongside `sdk.production.getBatch(batchId)`.
2. Check dependency locks: if a `WorkItem` has `FINISH_TO_START` blockers, display "Waiting on predecessor" before allowing `IN_PROGRESS`.
3. Release & start batch (if still `PLANNED`): `sdk.production.releaseBatch(batchId)` -> `sdk.production.startBatch(batchId)`.
4. Per routing operation:
   - `sdk.production.startOperation(batchId, operationId)`
   - Start live timer on Work Item (`sdk.workItems.startTimer(workItemId)`) or log labor/machine time (`sdk.production.logTime(batchId, operationId, ...)`).
   - Consume materials using lot suggestions (`sdk.production.suggestLotsForBatch` + `sdk.production.consumeMaterials`), honoring FEFO/expiry rules.
   - Record operation completion (`sdk.production.completeOperation(batchId, operationId)`) and attach custom build photos/proofs (`sdk.production.addOperationFile`).
5. **Complete Production Batch**:
   - Call `sdk.production.completeBatch(batchId, { actualOutputQty, scrapQty, backflushRemaining: true })`.
   - **Branch A (`requiresFinalQcRelease === false` and no open QC checkpoints)**:
     - Batch moves directly to `COMPLETED`.
     - Finished output credits `StockBalance` & `StockLot`, reserves output directly to the linked `OrderLine`, marks `Order.planningStatus = READY` (when all linked batches finish), sets `OrderFulfillment.status = READY`, marks `OrderCapacityReservation` as `CONSUMED`, and **auto-dispatches `PREORDER_READY` notification** to the customer.
   - **Branch B (`requiresFinalQcRelease === true` or `PENDING`/`FAILED` checkpoints exist)**:
     - Batch moves to **`QC_HOLD`**, placing `actualOutputQty` into **`StockLot.quarantinedQty`** (unsellable).
     - UI routes this batch to the **QA Inspection Queue**.

#### 5.3 QA Inspection & Release Station (`/production/qc`)
1. Filter batches where `status === "QC_HOLD"` via `sdk.production.listBatches({ status: "QC_HOLD" })`.
2. QA Inspector opens `sdk.production.getBatch(batchId)` and views custom order specs (`orderLines[].customizationSpecs`, `customNotes`) alongside uploaded build photos.
3. Inspect checkpoints (`sdk.production.inspectQcCheckpoint(batchId, checkpointId, { status: "PASSED" | "FAILED", measurements, notes })`).
4. Trigger final disposition via `sdk.production.qcReleaseBatch(batchId, { disposition, waivePendingCheckpoints, notes })`:
   - **`RELEASE`**:
     - Moves `StockLot.quarantinedQty` -> `onHandQty` & credits `StockBalance`.
     - Automatically runs linked order synchronization (`allocateProducedStockToLinkedOrderInTx`): reserves finished stock onto `OrderLine`, transitions `Order.planningStatus -> READY` (if no remaining open batches), transitions `OrderFulfillment.status -> READY`, consumes slot reservation (`CONSUMED`), and sends `PREORDER_READY` customer alert!
   - **`SCRAP`**:
     - Scraps quarantined lot and flags linked `Order.planningStatus -> PENDING_REVIEW` so supervisors can remake or reschedule.
   - **`QUARANTINE`**:
     - Holds batch in `QC_HOLD` / `FAILED` pending rework or write-off.

---

### Flow 6 — Order Readiness, Pickup Handoff, Delivery Dispatch & POD

**Target Users**: Store Counter Staff, Dispatchers, Couriers  
**Goal**: Collect remaining deposit/balance, hand off pickups, or dispatch delivery runs with Proof of Delivery (POD).

1. **Order Ready Queue (`/fulfillment/ready`)**:
   - Filter orders where `planningStatus === "READY"` or fulfillments where `status === "READY"` (`sdk.fulfillments.listFulfillments({ status: "READY" })`).
   - Collect balance or deposit via `sdk.fulfillments.recordCashPayment` or `sdk.fulfillments.initiateFulfillmentMpesaStkPush` (when M-Pesa settles via webhook, `depositStatus` updates to `PAID`).
2. **Pickup Flow**:
   - Customer arrives -> verify order/tracking code -> `sdk.fulfillments.confirmPickupHandoff(fulfillmentId, { verificationCode })`.
   - Deducts reserved stock (`stockDeducted: true`), marks fulfillment `COMPLETED`.
3. **In-House or 3rd-Party Delivery Flow**:
   - Create/assign run (`sdk.deliveryRuns.createDeliveryRun`, `addStop`, `dispatchRun`), OR dispatch via carrier (`sdk.deliveryCarriers.createShipment`).
   - Driver marks stop arrival / OTP / POD (`sdk.fulfillments.issueDeliveryOtp`, `recordProofOfDelivery` with signature/photo/OTP, or `recordFailedAttempt` + `rescheduleDelivery`).
   - Full live timeline available internally via `sdk.orderPlanning.getOrderTrackingTimeline(orderId)` and `sdk.fulfillments.getDeliveryTimeline(fulfillmentId)`, and publicly by code via `sdk.tracking.getPublicTracking(trackingCode)`.

---

### Flow 7 — Customer Self-Service Storefront & Live Tracking Portal

**Target Users**: Signed-in Retail & B2B Portal Customers  
**Goal**: Let customers configure custom/preorder items, pick open workshop/delivery slots, submit orders securely (strictly server-priced), and track build progress in real time.

#### Screen Flow (`/portal/custom-order`, `/portal/orders/:orderId`)
1. **Customer Sign-In / Registration Gate**:
   - Password or Email/Phone OTP via `sdk.customerAuth.register` + `verifyRegistration`, `loginWithPassword`, or `requestOtp` + `verifyOtpSignIn`.
2. **Live Cart & Customization Check**:
   - Call `portalSdk.customerPortal.checkAvailability({ locationId, orderType, promoCodes, targetSlotStart, lines })`.
   - **Customer-Safe Sanitization**: Response returns server `quote`, line readiness (`READY_FROM_STOCK`, `MADE_TO_ORDER`, `MATERIAL_CONSTRAINED`, `NEEDS_REVIEW`), and `targetSlot.state` (`OPEN`, `LIMITED`, `FULL`, `CUTOFF_PASSED`), **never** exposing internal BOM recipes, cost prices, supplier details, or staff utilization metrics.
3. **Customer Slot Selector**:
   - Call `portalSdk.customerPortal.listAvailableSlots({ locationId, orderType, from, to, requiredUnits })`.
   - Render available dates/times cleanly (`OPEN` = Available, `LIMITED` = Few Slots Left, `FULL`/`CUTOFF_PASSED` = Unavailable). Never render capacity override controls in the customer portal.
4. **Order Submission**:
   - Call `portalSdk.customerPortal.submitCustomOrPreorder(...)`.
   - **Server Pricing & Guardrails**: Client cannot pass `overrideUnitPriceCents`, `overrideCapacity`, `customBomId`, or `estimatedMinutesOverride`. Orders are tagged `channel: PORTAL`, linked strictly to the authenticated `customerId`, and immediately kick off stock allocation + capacity reservation + MTO batch generation.
   - If a `409 Conflict` occurs (slot filled right before checkout), prompt the customer to pick another open slot from refreshed `listAvailableSlots`.
5. **Live Production & Fulfillment Tracker (`/portal/orders/:orderId`)**:
   - Fetch unified tracking payload via `portalSdk.customerPortal.getOrderTracking(orderId)` (also reachable from `/portal/orders` list or `getOrder(orderId)`).
   - Render a clean 5-stage progress stepper:
     1. **Order Confirmed** (`order.createdAt`, `slotWindow.slotStart..slotEnd`, custom specs summary)
     2. **Materials & Scheduling** (`production.totalBatches`, scheduled start/end dates)
     3. **In Production** (`production.overallProgressPct` 0–100%, `completedOperations / totalOperations`, current active operation name — no internal staff wages/employee details)
     4. **Quality Check & Packaging** (`production.batches[].qcStatus` badge: Pending Inspection / Passed)
     5. **Ready for Pickup / Out for Delivery** (`fulfillment.status`, `deliveryStage`, `trackingCode`, `readyAt`, `completedAt`)
   - Cross-customer access attempts fail closed with `404 Not Found`.

---

## 5. Production UI Engineering Guardrails & UX Best Practices

1. **Always Treat Server Availability & Pricing as Source of Truth**:
   - Display real-time availability previews from `evaluateAvailability` / `checkAvailability`, but always handle `409 Conflict` gracefully during final submission (`POST /api/v1/order-planning/orders` or `POST /api/v1/customer-portal/orders`) since reservations use serializable/row-locked database checks under concurrent traffic.
2. **Real-Time Refresh Without Heavy WebSockets**:
   - Poll `getOrderTracking` / `getOrderTrackingTimeline` every **10–15s** while `order.planningStatus` is `IN_PRODUCTION` or `fulfillment.deliveryStage` is `OUT_FOR_DELIVERY`; pause polling when the browser tab is hidden (`visibilitychange`) or once terminal (`COMPLETED` / `CANCELLED`).
   - Poll `getWorkloadOverview` and `production.getScheduleOverview` every **15–30s** on supervisor wallboards, and immediately invalidate after any `assignBalancedLoad`, `scheduleBatch`, `completeBatch`, or `qcReleaseBatch` mutation.
3. **Device Branch Isolation UX**:
   - On kiosk terminals, display the initialized `device.name` and `location.name`, show a prominent **"Switch Operator / Check Out"** header widget (`checkOut`), and catch `DEVICE_CHECKIN_REQUIRED` (`403`) globally to pop the PIN Check-In overlay without losing the operator's screen state.
4. **Document & Proof Attachments**:
   - Use presigned uploads via `sdk.storage` followed by `sdk.production.addBatchFile`, `addOperationFile`, or `addQcCheckpointFile` so bespoke customer artwork, engraving proofs, and QC inspection photos remain attached to the electronic batch record.
5. **Zero Client-Side Secret or Price Trust**:
   - Store Better Auth / customer access tokens securely in memory or `sessionStorage`, rely on `HttpOnly` refresh cookies (`credentials: "include"`), and never send price overrides, override-capacity flags, or internal workflow IDs from unprivileged or portal UI bundles.

---

## 6. Product Variant & Addon Customization Flow (POS & Customer Pre-Orders)

### 6.1 Multi-Dimensional Variant Customizer Pattern

When building POS terminals, ordering kiosks, or ecommerce storefronts:
1. **Catalog Browsing**:
   - Fetch items via `sdk.customerPortal.getCatalog()` or `sdk.items.listItems({ isVariant: false })`.
   - Templates (`itemType === "TEMPLATE"`) display options (e.g. Size, Flavor, Material).
2. **Dynamic Attribute Resolution**:
   - As the customer or cashier chooses options (e.g. `Size: "8-inch"`, `Flavor: "Chocolate"`), call `sdk.variants.resolveVariant(templateItemId, { attributes })` to find the exact concrete variant ID.
   - Display the base variant price, SKU, and availability. Direct selection of `TEMPLATE` items is blocked by the API (`400 Bad Request`).
3. **Addon Group Selector & Free Allowance Calculation**:
   - Query available addon groups for the product via `sdk.customerPortal.getCatalogItem(itemId)` or `sdk.addons.listGroups()`.
   - Groups declare `minSelections`, `maxSelections`, and `isMultiSelect`.
   - Per-template bindings declare `freeAllowance` (e.g. 2 free toppings). UI renders badges showing which toppings are complimentary and which incur additional charges.
4. **Live Price Quotation**:
   - Debounce and invoke `sdk.pricing.getQuote({ items: [{ itemId, quantity, addonSelections }] })`.
   - Render server-computed unit price, free allowance breakdown, addon price deltas, and total.
5. **Checkout & Manufacturing Dispatch**:
   - Submit via `sdk.orders.posCheckout` or `sdk.orderPlanning.createOrder`.
   - The backend records addon selections, deducts linked raw material inventory upon fulfillment, and generates Make-to-Order production batches with parent BOM/routing fallback and shop-floor customization notes.

