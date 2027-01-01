# Enterprise Shift Check-In, Work Items & Manager Approvals

> Configure organization-wide shift compliance policies, guide operators through shift-scoped work item queues and manager reviews, and manage exceptions from a unified approval inbox with Temporal escalation and payroll locking.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/enterprise-shift-workitems-approvals
- Markdown URL: https://docs.scace.io/docs/enterprise-shift-workitems-approvals.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Shift & Attendance Compliance Policy & Branch GPS

Administrators and branch managers configure branch GPS coordinates and allowed geofence radii via PATCH /api/v1/locations/:locationId. Organization admins set compliance gates via PUT /api/v1/work-shifts/policy, choosing OFF, WARN (flags out-of-geofence or missing-GPS check-ins as PENDING_APPROVAL for manager sign-off), or STRICT (blocks out-of-geofence clock-ins/outs with 403).

**TYPESCRIPT SDK**

```typescript
await sdk.locations.updateLocation("loc_1", {
  latitude: -1.286389,
  longitude: 36.817223,
  geofenceRadiusMeters: 200,
});

await sdk.workShifts.upsertShiftAttendancePolicy({
  earlyCheckInWindowMinutes: 30,
  lateCheckInCutoffMinutes: 120,
  requireScheduledShiftForClockIn: true,
  geofenceEnforcementMode: "WARN",
  defaultGeofenceRadiusMeters: 150,
  requireRegisteredDeviceCheckIn: true,
  requireActiveClockInForWorkItems: true,
  requireChecklistCompletionForReview: true,
  requireManagerApprovalForWorkItems: true,
  unclosedTimerBehavior: "BLOCK",
  requireHandoverOnIncompleteShift: true,
  overtimeApprovalThresholdMinutes: 15,
  approvalEscalationMinutes: 180,
});
```

## 2. Shift Workspace, Geofenced Clock-In & Work Item Review

Operators inspect GET /api/v1/work-shifts/my-workspace to view check-in window readiness, target branch coordinates (checkInReadiness.targetLocation), effective geofence radius, device session status, and prioritized shift work items. Once clocked in, staff execute items, submit completed work for review via POST /api/v1/work-items/:id/submit-review, and capture structured handovers at clock-out.

**TYPESCRIPT SDK**

```typescript
const workspace = await sdk.workShifts.getMyShiftWorkspace();

const attendance = await sdk.workShifts.clockIn({
  shiftId: workspace.activeOrUpcomingShift?.id,
  locationId: workspace.checkInReadiness.targetLocation?.id,
  latitude: -1.2864,
  longitude: 36.8172,
  deviceCheckInSessionId: workspace.checkInReadiness.activeDeviceSession?.id,
});

await sdk.workItems.submitForReview("wi_123", {
  completionNotes: "Batch quality verified and sealed.",
});

await sdk.workShifts.clockOut(attendance.id, {
  latitude: -1.2864,
  longitude: 36.8172,
  handoverNotes: "2 packaging items carried over to evening shift.",
  targetNextShiftId: "shift_evening",
  reassignCarryOverToNextShift: true,
});
```

## 3. Unified Manager Verification Inbox & Timesheet Period Locks

Managers inspect flagged out-of-geofence/late check-ins, IN_REVIEW work items, shift swaps, and handovers with GPS distance evidence via GET /api/v1/work-shifts/attendance/exceptions or GET /api/v1/manager-approvals?entityType=ATTENDANCE_APPROVAL, and decide them via POST /api/v1/work-shifts/attendance/:id/review or POST /api/v1/manager-approvals/batch-decide. Overdue items automatically emit Temporal escalation notifications, and payroll admins lock TimesheetPeriod windows to freeze attendance adjustments.

**TYPESCRIPT SDK**

```typescript
const exceptions = await sdk.workShifts.listAttendanceExceptions();
const inbox = await sdk.managerApprovals.listApprovals({ overdueOnly: false });

await sdk.managerApprovals.batchDecide({
  decisions: [
    { entityType: "ATTENDANCE_APPROVAL", entityId: "att_1", decision: "APPROVE", note: "Field delivery confirmed" },
    { entityType: "WORK_ITEM_REVIEW", entityId: "wi_123", decision: "APPROVE" },
    { entityType: "SHIFT_HANDOVER", entityId: "hnd_1", decision: "APPROVE" },
  ],
});

const period = await sdk.workShifts.createTimesheetPeriod({
  name: "Payroll Week 49",
  fromDate: "2026-12-01",
  toDate: "2026-12-07",
});
await sdk.workShifts.submitTimesheetPeriod(period.id);
await sdk.workShifts.approveTimesheetPeriod(period.id, { note: "Verified" });
await sdk.workShifts.lockTimesheetPeriod(period.id);
```
