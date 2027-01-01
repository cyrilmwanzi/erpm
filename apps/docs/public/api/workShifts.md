# Work Shifts & Attendance API Reference

> Scace REST API namespace `sdk.workShifts` (Workforce & Operations) — 36 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.workShifts`
- HTML URL: https://docs.scace.io/api/workShifts
- Markdown URL: https://docs.scace.io/api/workShifts.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/work-shifts/templates` | `sdk.workShifts.createTemplate` | organization |
| GET | `/api/v1/work-shifts/templates` | `sdk.workShifts.listTemplates` | organization |
| PATCH | `/api/v1/work-shifts/templates/:templateId` | `sdk.workShifts.updateTemplate` | organization |
| POST | `/api/v1/work-shifts` | `sdk.workShifts.createShift` | organization |
| POST | `/api/v1/work-shifts/generate-roster` | `sdk.workShifts.generateRoster` | organization |
| POST | `/api/v1/work-shifts/publish` | `sdk.workShifts.publishShifts` | organization |
| POST | `/api/v1/work-shifts/check-conflicts` | `sdk.workShifts.checkShiftConflicts` | organization |
| GET | `/api/v1/work-shifts/swaps` | `sdk.workShifts.listSwapRequests` | organization |
| POST | `/api/v1/work-shifts/swaps/:swapId/respond` | `sdk.workShifts.respondToSwapRequest` | organization |
| POST | `/api/v1/work-shifts/swaps/:swapId/review` | `sdk.workShifts.reviewSwapRequest` | organization |
| POST | `/api/v1/work-shifts/attendance/clock-in` | `sdk.workShifts.clockIn` | organization |
| POST | `/api/v1/work-shifts/attendance/:attendanceId/break` | `sdk.workShifts.toggleBreak` | organization |
| POST | `/api/v1/work-shifts/attendance/:attendanceId/clock-out` | `sdk.workShifts.clockOut` | organization |
| PATCH | `/api/v1/work-shifts/attendance/:attendanceId/adjust` | `sdk.workShifts.adjustAttendance` | organization |
| GET | `/api/v1/work-shifts/attendance` | `sdk.workShifts.listAttendanceLogs` | organization |
| GET | `/api/v1/work-shifts/attendance/exceptions` | `sdk.workShifts.getAttendanceExceptions` | organization |
| GET | `/api/v1/work-shifts/policy` | `sdk.workShifts.getShiftAttendancePolicy` | organization |
| PUT | `/api/v1/work-shifts/policy` | `sdk.workShifts.upsertShiftAttendancePolicy` | organization |
| GET | `/api/v1/work-shifts/my-workspace` | `sdk.workShifts.getMyShiftWorkspace` | organization |
| POST | `/api/v1/work-shifts/attendance/:attendanceId/review` | `sdk.workShifts.reviewAttendanceLog` | organization |
| GET | `/api/v1/work-shifts/handovers` | `sdk.workShifts.listShiftHandovers` | organization |
| POST | `/api/v1/work-shifts/handovers/:handoverId/acknowledge` | `sdk.workShifts.acknowledgeShiftHandover` | organization |
| POST | `/api/v1/work-shifts/timesheet-periods` | `sdk.workShifts.createTimesheetPeriod` | organization |
| GET | `/api/v1/work-shifts/timesheet-periods` | `sdk.workShifts.listTimesheetPeriods` | organization |
| GET | `/api/v1/work-shifts/timesheet-periods/:periodId` | `sdk.workShifts.getTimesheetPeriod` | organization |
| POST | `/api/v1/work-shifts/timesheet-periods/:periodId/submit` | `sdk.workShifts.submitTimesheetPeriod` | organization |
| POST | `/api/v1/work-shifts/timesheet-periods/:periodId/approve` | `sdk.workShifts.approveTimesheetPeriod` | organization |
| POST | `/api/v1/work-shifts/timesheet-periods/:periodId/lock` | `sdk.workShifts.lockTimesheetPeriod` | organization |
| POST | `/api/v1/work-shifts/timesheet-periods/:periodId/unlock` | `sdk.workShifts.unlockTimesheetPeriod` | organization |
| GET | `/api/v1/work-shifts` | `sdk.workShifts.listShifts` | organization |
| GET | `/api/v1/work-shifts/:shiftId` | `sdk.workShifts.getShift` | organization |
| PATCH | `/api/v1/work-shifts/:shiftId` | `sdk.workShifts.updateShift` | organization |
| POST | `/api/v1/work-shifts/:shiftId/claim` | `sdk.workShifts.claimOpenShift` | organization |
| POST | `/api/v1/work-shifts/:shiftId/reassign` | `sdk.workShifts.reassignShift` | organization |
| POST | `/api/v1/work-shifts/:shiftId/cancel` | `sdk.workShifts.cancelShift` | organization |
| POST | `/api/v1/work-shifts/:shiftId/swap-requests` | `sdk.workShifts.createSwapRequest` | organization |

## POST /api/v1/work-shifts/templates

### Create Template

- SDK Method: `sdk.workShifts.createTemplate`
- Auth Mode: `organization`
- Required Permissions: `workShift:[create]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | yes | - |
| `description` | `string` | no | nullable |
| `startTime` | `string` | yes | - |
| `endTime` | `string` | yes | - |
| `breakMinutes` | `number` | no | - |
| `crossesMidnight` | `boolean` | no | - |
| `colorHex` | `string` | no | nullable |
| `locationId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `teamId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `requiredSkills` | `string[]` | no | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `startTime` | `string` | yes | - |
| `endTime` | `string` | yes | - |
| `breakMinutes` | `number` | yes | - |
| `crossesMidnight` | `boolean` | yes | - |
| `colorHex` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `teamId` | `string` | yes | nullable |
| `workCenterId` | `string` | yes | nullable |
| `requiredSkills` | `string[]` | yes | - |
| `isActive` | `boolean` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.createTemplate({
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "startTime": "string",
  "endTime": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "startTime": "string",
  "endTime": "string"
}'
```

## GET /api/v1/work-shifts/templates

### List Templates

- SDK Method: `sdk.workShifts.listTemplates`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `includeInactive` | `"false" \| "true"` | no | enum: false, true |
| `locationId` | `string` | no | - |
| `departmentId` | `string` | no | - |
| `workCenterId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ department: null \| { code: string; id: string; name: string; }; location: null \| { code: string; id: string; name: string; }; team: n...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.listTemplates({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/templates" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/work-shifts/templates/:templateId

### Update Template

- SDK Method: `sdk.workShifts.updateTemplate`
- Auth Mode: `organization`
- Required Permissions: `workShift:[update]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `templateId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | no | - |
| `description` | `string` | no | nullable |
| `startTime` | `string` | no | - |
| `endTime` | `string` | no | - |
| `breakMinutes` | `number` | no | - |
| `crossesMidnight` | `boolean` | no | - |
| `colorHex` | `string` | no | nullable |
| `locationId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `teamId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `requiredSkills` | `string[]` | no | - |
| `isActive` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `description` | `string` | yes | nullable |
| `startTime` | `string` | yes | - |
| `endTime` | `string` | yes | - |
| `breakMinutes` | `number` | yes | - |
| `crossesMidnight` | `boolean` | yes | - |
| `colorHex` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `teamId` | `string` | yes | nullable |
| `workCenterId` | `string` | yes | nullable |
| `requiredSkills` | `string[]` | yes | - |
| `isActive` | `boolean` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.updateTemplate("templateId", {
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "startTime": "string",
  "endTime": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/work-shifts/templates/{templateId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "description": "string",
  "startTime": "string",
  "endTime": "string"
}'
```

## POST /api/v1/work-shifts

### Create Shift

- SDK Method: `sdk.workShifts.createShift`
- Auth Mode: `organization`
- Required Permissions: `workShift:[create]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `shiftNumber` | `string` | no | - |
| `shiftTemplateId` | `string` | no | nullable |
| `staffId` | `string` | no | nullable |
| `locationId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `teamId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `title` | `string` | no | nullable |
| `shiftDate` | `string` | no | - |
| `startAt` | `string` | yes | - |
| `endAt` | `string` | yes | - |
| `plannedBreakMinutes` | `number` | no | - |
| `timezone` | `string` | no | - |
| `requiredSkills` | `string[]` | no | - |
| `notes` | `string` | no | nullable |
| `publish` | `boolean` | no | - |
| `allowTimeOffOverride` | `boolean` | no | - |
| `allowHolidayOverride` | `boolean` | no | - |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; location: null | { code: string; id: string; name: string; }; shiftTemplate: null | { code: string; colorHex: null | string; id: string; name: string; }; staff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; workEmail: string; }; team: null | { id: string; name: string; slug: string; }; workCenter: null | { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; shiftNumber: string; shiftTemplateId: null | string; staffId: null ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.createShift({
  "shiftNumber": "string",
  "shiftTemplateId": "shifttemplate_01J9XYZ",
  "staffId": "staff_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "departmentId": "department_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "shiftNumber": "string",
  "shiftTemplateId": "shifttemplate_01J9XYZ",
  "staffId": "staff_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "departmentId": "department_01J9XYZ"
}'
```

## POST /api/v1/work-shifts/generate-roster

### Generate Roster

- SDK Method: `sdk.workShifts.generateRoster`
- Auth Mode: `organization`
- Required Permissions: `workShift:[create]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | yes | - |
| `to` | `string` | yes | - |
| `shiftTemplateId` | `string` | no | nullable |
| `staffIds` | `string[]` | no | - |
| `departmentId` | `string` | no | - |
| `teamId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `weekdays` | `string[]` | no | - |
| `openSlotsPerDay` | `number` | no | - |
| `skipHolidays` | `boolean` | no | - |
| `skipApprovedTimeOff` | `boolean` | no | - |
| `publishImmediately` | `boolean` | no | - |
| `timezone` | `string` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `createdCount` | `number` | yes | - |
| `skippedCount` | `number` | yes | - |
| `shifts` | `unknown[]` | yes | - |
| `skipped` | `{ date: string; staffId?: string; reason: string; }[]` | yes | - |
| `skipped.date` | `string` | yes | - |
| `skipped.staffId` | `string` | no | - |
| `skipped.reason` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.generateRoster({
  "from": "string",
  "to": "string",
  "shiftTemplateId": "shifttemplate_01J9XYZ",
  "staffIds": [
    "string"
  ],
  "departmentId": "department_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/generate-roster" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "from": "string",
  "to": "string",
  "shiftTemplateId": "shifttemplate_01J9XYZ",
  "staffIds": [
    "string"
  ],
  "departmentId": "department_01J9XYZ"
}'
```

## POST /api/v1/work-shifts/publish

### Publish Shifts

- SDK Method: `sdk.workShifts.publishShifts`
- Auth Mode: `organization`
- Required Permissions: `workShift:[publish]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `shiftIds` | `string[]` | no | - |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |
| `departmentId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `publishedCount` | `number` | yes | - |
| `shifts` | `unknown[]` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.publishShifts({
  "shiftIds": [
    "string"
  ],
  "from": "string",
  "to": "string",
  "locationId": "location_01J9XYZ",
  "departmentId": "department_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/publish" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "shiftIds": [
    "string"
  ],
  "from": "string",
  "to": "string",
  "locationId": "location_01J9XYZ",
  "departmentId": "department_01J9XYZ"
}'
```

## POST /api/v1/work-shifts/check-conflicts

### Check Shift Conflicts

- SDK Method: `sdk.workShifts.checkShiftConflicts`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `startAt` | `string` | yes | - |
| `endAt` | `string` | yes | - |
| `staffId` | `string` | no | nullable |
| `staffIds` | `string[]` | no | - |
| `locationId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `requiredSkills` | `string[]` | no | - |
| `excludeShiftId` | `string` | no | - |
| `maxUtilizationPct` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `startAt` | `string` | yes | - |
| `endAt` | `string` | yes | - |
| `hasConflicts` | `boolean` | yes | - |
| `eligibleCount` | `number` | yes | - |
| `eligibleCandidates` | `({ staffId: string; employeeCode: null \| string; displayName: string; eligible: boolean; hasConflicts: boolean; overlappingShifts: ({ id:...` | yes | - |
| `eligibleCandidates.staffId` | `string` | yes | - |
| `eligibleCandidates.employeeCode` | `string` | yes | nullable |
| `eligibleCandidates.displayName` | `string` | yes | - |
| `eligibleCandidates.eligible` | `boolean` | yes | - |
| `eligibleCandidates.hasConflicts` | `boolean` | yes | - |
| `eligibleCandidates.overlappingShifts` | `({ id: string; shiftNumber: string; title: null \| string; startAt: string; endAt: string; status: "CANCELLED" \| "CLAIMED" \| "COMPLETED" \|...` | yes | - |
| `eligibleCandidates.overlappingShifts.id` | `string` | yes | - |
| `eligibleCandidates.overlappingShifts.shiftNumber` | `string` | yes | - |
| `eligibleCandidates.overlappingShifts.title` | `string` | yes | nullable |
| `eligibleCandidates.overlappingShifts.startAt` | `string` | yes | - |
| `eligibleCandidates.overlappingShifts.endAt` | `string` | yes | - |
| `eligibleCandidates.overlappingShifts.status` | `"CANCELLED" \| "CLAIMED" \| "COMPLETED" \| "DRAFT" \| "IN_PROGRESS" \| "NO_SHOW" \| "OPEN" \| "PUBLISHED"` | yes | enum: CANCELLED, CLAIMED, COMPLETED, DRAFT, IN_PROGRESS, NO_SHOW, OPEN, PUBLISHED |
| `eligibleCandidates.timeOffConflicts` | `({ id: string; leaveType: "OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"; startDate: string; endDate: string; totalMi...` | yes | - |
| `eligibleCandidates.timeOffConflicts.id` | `string` | yes | - |
| `eligibleCandidates.timeOffConflicts.leaveType` | `"OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"` | yes | enum: OTHER, PARENTAL, PERSONAL, SICK, UNPAID, VACATION |
| `eligibleCandidates.timeOffConflicts.startDate` | `string` | yes | - |
| `eligibleCandidates.timeOffConflicts.endDate` | `string` | yes | - |
| `eligibleCandidates.timeOffConflicts.totalMinutes` | `number` | yes | - |
| `eligibleCandidates.holidayConflicts` | `({ id: string; name: string; date: string; isHalfDay: boolean; locationId: null \| string; })[]` | yes | - |
| `eligibleCandidates.holidayConflicts.id` | `string` | yes | - |
| `eligibleCandidates.holidayConflicts.name` | `string` | yes | - |
| `eligibleCandidates.holidayConflicts.date` | `string` | yes | - |
| `eligibleCandidates.holidayConflicts.isHalfDay` | `boolean` | yes | - |
| `eligibleCandidates.holidayConflicts.locationId` | `string` | yes | nullable |
| `eligibleCandidates.missingSkills` | `string[]` | yes | - |
| `eligibleCandidates.capacityExceeded` | `boolean` | yes | - |
| `eligibleCandidates.projectedUtilizationPct` | `number` | no | - |
| `results` | `({ staffId: string; employeeCode: null \| string; displayName: string; eligible: boolean; hasConflicts: boolean; overlappingShifts: ({ id:...` | yes | - |
| `results.staffId` | `string` | yes | - |
| `results.employeeCode` | `string` | yes | nullable |
| `results.displayName` | `string` | yes | - |
| `results.eligible` | `boolean` | yes | - |
| `results.hasConflicts` | `boolean` | yes | - |
| `results.overlappingShifts` | `({ id: string; shiftNumber: string; title: null \| string; startAt: string; endAt: string; status: "CANCELLED" \| "CLAIMED" \| "COMPLETED" \|...` | yes | - |
| `results.overlappingShifts.id` | `string` | yes | - |
| `results.overlappingShifts.shiftNumber` | `string` | yes | - |
| `results.overlappingShifts.title` | `string` | yes | nullable |
| `results.overlappingShifts.startAt` | `string` | yes | - |
| `results.overlappingShifts.endAt` | `string` | yes | - |
| `results.overlappingShifts.status` | `"CANCELLED" \| "CLAIMED" \| "COMPLETED" \| "DRAFT" \| "IN_PROGRESS" \| "NO_SHOW" \| "OPEN" \| "PUBLISHED"` | yes | enum: CANCELLED, CLAIMED, COMPLETED, DRAFT, IN_PROGRESS, NO_SHOW, OPEN, PUBLISHED |
| `results.timeOffConflicts` | `({ id: string; leaveType: "OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"; startDate: string; endDate: string; totalMi...` | yes | - |
| `results.timeOffConflicts.id` | `string` | yes | - |
| `results.timeOffConflicts.leaveType` | `"OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"` | yes | enum: OTHER, PARENTAL, PERSONAL, SICK, UNPAID, VACATION |
| `results.timeOffConflicts.startDate` | `string` | yes | - |
| `results.timeOffConflicts.endDate` | `string` | yes | - |
| `results.timeOffConflicts.totalMinutes` | `number` | yes | - |
| `results.holidayConflicts` | `({ id: string; name: string; date: string; isHalfDay: boolean; locationId: null \| string; })[]` | yes | - |
| `results.holidayConflicts.id` | `string` | yes | - |
| `results.holidayConflicts.name` | `string` | yes | - |
| `results.holidayConflicts.date` | `string` | yes | - |
| `results.holidayConflicts.isHalfDay` | `boolean` | yes | - |
| `results.holidayConflicts.locationId` | `string` | yes | nullable |
| `results.missingSkills` | `string[]` | yes | - |
| `results.capacityExceeded` | `boolean` | yes | - |
| `results.projectedUtilizationPct` | `number` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.checkShiftConflicts({
  "startAt": "2026-12-31T00:00:00.000Z",
  "endAt": "2026-12-31T00:00:00.000Z",
  "staffId": "staff_01J9XYZ",
  "staffIds": [
    "string"
  ],
  "locationId": "location_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/check-conflicts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "startAt": "2026-12-31T00:00:00.000Z",
  "endAt": "2026-12-31T00:00:00.000Z",
  "staffId": "staff_01J9XYZ",
  "staffIds": [
    "string"
  ],
  "locationId": "location_01J9XYZ"
}'
```

## GET /api/v1/work-shifts/swaps

### List Swap Requests

- SDK Method: `sdk.workShifts.listSwapRequests`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"APPROVED" \| "CANCELLED" \| "PENDING_APPROVAL" \| "PENDING_PEER" \| "REJECTED"` | no | enum: APPROVED, CANCELLED, PENDING_APPROVAL, PENDING_PEER, REJECTED |
| `staffId` | `string` | no | - |
| `shiftId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ requesterStaff: { displayName: string; id: string; }; shift: { endAt: string; id: string; shiftNumber: string; startAt: string; }; ta...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.listSwapRequests({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/swaps" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/work-shifts/swaps/:swapId/respond

### Respond To Swap Request

- SDK Method: `sdk.workShifts.respondToSwapRequest`
- Auth Mode: `organization`
- Required Permissions: `workShift:[clockIn]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `swapId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `accept` | `boolean` | yes | - |
| `note` | `string` | no | nullable |

#### Response Type

```ts
({ requesterStaff: { displayName: string; id: string; }; shift: { id: string; organizationId: string; shiftNumber: string; shiftTemplateId: null | string; staffId: null | string; locationId: null | string; departmentId: null | string; teamId: null | string; workCenterId: null | string; title: null | string; shiftDate: string; startAt: string; endAt: string; plannedBreakMinutes: number; plannedWorkMinutes: number; timezone: string; status: "CANCELLED" | "CLAIMED" | "COMPLETED" | "DRAFT" | "IN_PROGRESS" | "NO_SHOW" | "OPEN" | "PUBLISHED"; requiredSkills: string[]; notes: null | string; publis...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.respondToSwapRequest("swapId", {
  "accept": true,
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/swaps/{swapId}/respond" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "accept": true,
  "note": "string"
}'
```

## POST /api/v1/work-shifts/swaps/:swapId/review

### Review Swap Request

- SDK Method: `sdk.workShifts.reviewSwapRequest`
- Auth Mode: `organization`
- Required Permissions: `workShift:[approveSwap]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `swapId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `approve` | `boolean` | yes | - |
| `note` | `string` | no | nullable |

#### Response Type

```ts
({ requesterStaff: { displayName: string; id: string; }; shift: { id: string; organizationId: string; shiftNumber: string; shiftTemplateId: null | string; staffId: null | string; locationId: null | string; departmentId: null | string; teamId: null | string; workCenterId: null | string; title: null | string; shiftDate: string; startAt: string; endAt: string; plannedBreakMinutes: number; plannedWorkMinutes: number; timezone: string; status: "CANCELLED" | "CLAIMED" | "COMPLETED" | "DRAFT" | "IN_PROGRESS" | "NO_SHOW" | "OPEN" | "PUBLISHED"; requiredSkills: string[]; notes: null | string; publis...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.reviewSwapRequest("swapId", {
  "approve": true,
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/swaps/{swapId}/review" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "approve": true,
  "note": "string"
}'
```

## POST /api/v1/work-shifts/attendance/clock-in

### Clock In

- SDK Method: `sdk.workShifts.clockIn`
- Auth Mode: `organization`
- Required Permissions: `workShift:[clockIn]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `shiftId` | `string` | no | nullable |
| `locationId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `clockInAt` | `string` | no | - |
| `latitude` | `number` | no | - |
| `longitude` | `number` | no | - |
| `deviceId` | `string` | no | - |
| `deviceCheckInSessionId` | `string` | no | - |
| `verificationMethod` | `"GEO" \| "KIOSK_BADGE" \| "KIOSK_PIN" \| "MANUAL" \| "MCP" \| "SELF"` | no | enum: GEO, KIOSK_BADGE, KIOSK_PIN, MANUAL, MCP, SELF |
| `allowUnscheduledOverride` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `shiftId` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `workCenterId` | `string` | yes | nullable |
| `status` | `"CLOCKED_IN" \| "CLOCKED_OUT" \| "MANUAL_ADJUSTMENT" \| "MISSED" \| "ON_BREAK"` | yes | enum: CLOCKED_IN, CLOCKED_OUT, MANUAL_ADJUSTMENT, MISSED, ON_BREAK |
| `verificationMethod` | `"GEO" \| "KIOSK_BADGE" \| "KIOSK_PIN" \| "MANUAL" \| "MCP" \| "SELF"` | yes | enum: GEO, KIOSK_BADGE, KIOSK_PIN, MANUAL, MCP, SELF |
| `registeredDeviceId` | `string` | yes | nullable |
| `deviceCheckInSessionId` | `string` | yes | nullable |
| `checkInLatitude` | `number` | yes | nullable |
| `checkInLongitude` | `number` | yes | nullable |
| `checkInDistanceMeters` | `number` | yes | nullable |
| `checkOutLatitude` | `number` | yes | nullable |
| `checkOutLongitude` | `number` | yes | nullable |
| `checkOutDistanceMeters` | `number` | yes | nullable |
| `geofenceStatus` | `string` | yes | nullable |
| `clockInAt` | `string` | yes | - |
| `clockOutAt` | `string` | yes | nullable |
| `breakStartedAt` | `string` | yes | nullable |
| `totalBreakMinutes` | `number` | yes | - |
| `workedMinutes` | `number` | yes | - |
| `lateMinutes` | `number` | yes | - |
| `earlyLeaveMinutes` | `number` | yes | - |
| `overtimeMinutes` | `number` | yes | - |
| `adherencePct` | `number` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `approvalStatus` | `"APPROVED" \| "AUTO_APPROVED" \| "PENDING_APPROVAL" \| "REJECTED"` | yes | enum: APPROVED, AUTO_APPROVED, PENDING_APPROVAL, REJECTED |
| `approvedOvertimeMinutes` | `number` | yes | nullable |
| `reviewedByUserId` | `string` | yes | nullable |
| `reviewedAt` | `string` | yes | nullable |
| `reviewNote` | `string` | yes | nullable |
| `timesheetPeriodId` | `string` | yes | nullable |
| `adjustedByUserId` | `string` | yes | nullable |
| `adjustmentReason` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `exceptionReasons` | `string[]` | yes | - |
| `effectiveGeofenceRadiusMeters` | `unknown` | yes | - |
| `location` | `{ code: string; geofenceRadiusMeters: null \| number; id: string; latitude: null \| number; longitude: null \| number; name: string; }` | yes | nullable |
| `location.code` | `string` | yes | - |
| `location.geofenceRadiusMeters` | `number` | yes | nullable |
| `location.id` | `string` | yes | - |
| `location.latitude` | `number` | yes | nullable |
| `location.longitude` | `number` | yes | nullable |
| `location.name` | `string` | yes | - |
| `shift` | `{ endAt: string; id: string; plannedWorkMinutes: number; shiftNumber: string; startAt: string; }` | yes | nullable |
| `shift.endAt` | `string` | yes | - |
| `shift.id` | `string` | yes | - |
| `shift.plannedWorkMinutes` | `number` | yes | - |
| `shift.shiftNumber` | `string` | yes | - |
| `shift.startAt` | `string` | yes | - |
| `staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | - |
| `staff.displayName` | `string` | yes | - |
| `staff.employeeCode` | `string` | yes | nullable |
| `staff.id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.clockIn({
  "staffId": "staff_01J9XYZ",
  "shiftId": "shift_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ",
  "clockInAt": "2026-12-31T00:00:00.000Z"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/attendance/clock-in" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "shiftId": "shift_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ",
  "clockInAt": "2026-12-31T00:00:00.000Z"
}'
```

## POST /api/v1/work-shifts/attendance/:attendanceId/break

### Toggle Break

- SDK Method: `sdk.workShifts.toggleBreak`
- Auth Mode: `organization`
- Required Permissions: `workShift:[clockIn]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `attendanceId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `action` | `"END" \| "START"` | yes | enum: END, START |
| `at` | `string` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `shiftId` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `workCenterId` | `string` | yes | nullable |
| `status` | `"CLOCKED_IN" \| "CLOCKED_OUT" \| "MANUAL_ADJUSTMENT" \| "MISSED" \| "ON_BREAK"` | yes | enum: CLOCKED_IN, CLOCKED_OUT, MANUAL_ADJUSTMENT, MISSED, ON_BREAK |
| `verificationMethod` | `"GEO" \| "KIOSK_BADGE" \| "KIOSK_PIN" \| "MANUAL" \| "MCP" \| "SELF"` | yes | enum: GEO, KIOSK_BADGE, KIOSK_PIN, MANUAL, MCP, SELF |
| `registeredDeviceId` | `string` | yes | nullable |
| `deviceCheckInSessionId` | `string` | yes | nullable |
| `checkInLatitude` | `number` | yes | nullable |
| `checkInLongitude` | `number` | yes | nullable |
| `checkInDistanceMeters` | `number` | yes | nullable |
| `checkOutLatitude` | `number` | yes | nullable |
| `checkOutLongitude` | `number` | yes | nullable |
| `checkOutDistanceMeters` | `number` | yes | nullable |
| `geofenceStatus` | `string` | yes | nullable |
| `clockInAt` | `string` | yes | - |
| `clockOutAt` | `string` | yes | nullable |
| `breakStartedAt` | `string` | yes | nullable |
| `totalBreakMinutes` | `number` | yes | - |
| `workedMinutes` | `number` | yes | - |
| `lateMinutes` | `number` | yes | - |
| `earlyLeaveMinutes` | `number` | yes | - |
| `overtimeMinutes` | `number` | yes | - |
| `adherencePct` | `number` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `approvalStatus` | `"APPROVED" \| "AUTO_APPROVED" \| "PENDING_APPROVAL" \| "REJECTED"` | yes | enum: APPROVED, AUTO_APPROVED, PENDING_APPROVAL, REJECTED |
| `approvedOvertimeMinutes` | `number` | yes | nullable |
| `reviewedByUserId` | `string` | yes | nullable |
| `reviewedAt` | `string` | yes | nullable |
| `reviewNote` | `string` | yes | nullable |
| `timesheetPeriodId` | `string` | yes | nullable |
| `adjustedByUserId` | `string` | yes | nullable |
| `adjustmentReason` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.toggleBreak("attendanceId", {
  "action": "END",
  "at": "2026-12-31T00:00:00.000Z",
  "notes": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/attendance/{attendanceId}/break" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "action": "END",
  "at": "2026-12-31T00:00:00.000Z",
  "notes": "string"
}'
```

## POST /api/v1/work-shifts/attendance/:attendanceId/clock-out

### Clock Out

- SDK Method: `sdk.workShifts.clockOut`
- Auth Mode: `organization`
- Required Permissions: `workShift:[clockIn]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `attendanceId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `clockOutAt` | `string` | no | - |
| `latitude` | `number` | no | - |
| `longitude` | `number` | no | - |
| `handoverNotes` | `string` | no | nullable |
| `handoverChecklist` | `{ id: string; label: string; done: boolean; }[]` | no | - |
| `handoverChecklist.id` | `string` | yes | - |
| `handoverChecklist.label` | `string` | yes | - |
| `handoverChecklist.done` | `boolean` | yes | - |
| `carryOverWorkItemIds` | `string[]` | no | - |
| `targetNextShiftId` | `string` | no | nullable |
| `reassignCarryOverToNextShift` | `boolean` | no | - |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `staffId` | `string` | yes | - |
| `shiftId` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `workCenterId` | `string` | yes | nullable |
| `status` | `"CLOCKED_IN" \| "CLOCKED_OUT" \| "MANUAL_ADJUSTMENT" \| "MISSED" \| "ON_BREAK"` | yes | enum: CLOCKED_IN, CLOCKED_OUT, MANUAL_ADJUSTMENT, MISSED, ON_BREAK |
| `verificationMethod` | `"GEO" \| "KIOSK_BADGE" \| "KIOSK_PIN" \| "MANUAL" \| "MCP" \| "SELF"` | yes | enum: GEO, KIOSK_BADGE, KIOSK_PIN, MANUAL, MCP, SELF |
| `registeredDeviceId` | `string` | yes | nullable |
| `deviceCheckInSessionId` | `string` | yes | nullable |
| `checkInLatitude` | `number` | yes | nullable |
| `checkInLongitude` | `number` | yes | nullable |
| `checkInDistanceMeters` | `number` | yes | nullable |
| `checkOutLatitude` | `number` | yes | nullable |
| `checkOutLongitude` | `number` | yes | nullable |
| `checkOutDistanceMeters` | `number` | yes | nullable |
| `geofenceStatus` | `string` | yes | nullable |
| `clockInAt` | `string` | yes | - |
| `clockOutAt` | `string` | yes | nullable |
| `breakStartedAt` | `string` | yes | nullable |
| `totalBreakMinutes` | `number` | yes | - |
| `workedMinutes` | `number` | yes | - |
| `lateMinutes` | `number` | yes | - |
| `earlyLeaveMinutes` | `number` | yes | - |
| `overtimeMinutes` | `number` | yes | - |
| `adherencePct` | `number` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `approvalStatus` | `"APPROVED" \| "AUTO_APPROVED" \| "PENDING_APPROVAL" \| "REJECTED"` | yes | enum: APPROVED, AUTO_APPROVED, PENDING_APPROVAL, REJECTED |
| `approvedOvertimeMinutes` | `number` | yes | nullable |
| `reviewedByUserId` | `string` | yes | nullable |
| `reviewedAt` | `string` | yes | nullable |
| `reviewNote` | `string` | yes | nullable |
| `timesheetPeriodId` | `string` | yes | nullable |
| `adjustedByUserId` | `string` | yes | nullable |
| `adjustmentReason` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `handover` | `unknown` | yes | - |
| `autoStoppedTimersCount` | `number` | yes | - |
| `clockOutDistanceMeters` | `number` | yes | nullable |
| `clockOutOutsideGeofence` | `boolean` | yes | - |
| `location` | `{ code: string; geofenceRadiusMeters: null \| number; id: string; latitude: null \| number; longitude: null \| number; name: string; }` | yes | nullable |
| `location.code` | `string` | yes | - |
| `location.geofenceRadiusMeters` | `number` | yes | nullable |
| `location.id` | `string` | yes | - |
| `location.latitude` | `number` | yes | nullable |
| `location.longitude` | `number` | yes | nullable |
| `location.name` | `string` | yes | - |
| `shift` | `{ id: string; plannedWorkMinutes: number; shiftNumber: string; status: "CANCELLED" \| "CLAIMED" \| "COMPLETED" \| "DRAFT" \| "IN_PROGRESS" \| ...` | yes | nullable |
| `shift.id` | `string` | yes | - |
| `shift.plannedWorkMinutes` | `number` | yes | - |
| `shift.shiftNumber` | `string` | yes | - |
| `shift.status` | `"CANCELLED" \| "CLAIMED" \| "COMPLETED" \| "DRAFT" \| "IN_PROGRESS" \| "NO_SHOW" \| "OPEN" \| "PUBLISHED"` | yes | enum: CANCELLED, CLAIMED, COMPLETED, DRAFT, IN_PROGRESS, NO_SHOW, OPEN, PUBLISHED |
| `staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | - |
| `staff.displayName` | `string` | yes | - |
| `staff.employeeCode` | `string` | yes | nullable |
| `staff.id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.clockOut("attendanceId", {
  "clockOutAt": "2026-12-31T00:00:00.000Z",
  "latitude": 1,
  "longitude": 1,
  "handoverNotes": "string",
  "handoverChecklist": [
    {
      "id": "rec_01J9XYZ",
      "label": "string",
      "done": true
    }
  ]
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/attendance/{attendanceId}/clock-out" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "clockOutAt": "2026-12-31T00:00:00.000Z",
  "latitude": 1,
  "longitude": 1,
  "handoverNotes": "string",
  "handoverChecklist": [
    {
      "id": "rec_01J9XYZ",
      "label": "string",
      "done": true
    }
  ]
}'
```

## PATCH /api/v1/work-shifts/attendance/:attendanceId/adjust

### Adjust Attendance

- SDK Method: `sdk.workShifts.adjustAttendance`
- Auth Mode: `organization`
- Required Permissions: `workShift:[update]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `attendanceId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `clockInAt` | `string` | no | - |
| `clockOutAt` | `string` | no | nullable |
| `totalBreakMinutes` | `number` | no | - |
| `status` | `"CLOCKED_IN" \| "CLOCKED_OUT" \| "MANUAL_ADJUSTMENT" \| "MISSED" \| "ON_BREAK"` | no | enum: CLOCKED_IN, CLOCKED_OUT, MANUAL_ADJUSTMENT, MISSED, ON_BREAK |
| `adjustmentReason` | `string` | yes | - |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ staff: { displayName: string; employeeCode: null | string; id: string; }; }) & ({ id: string; organizationId: string; staffId: string; shiftId: null | string; locationId: null | string; workCenterId: null | string; status: "CLOCKED_IN" | "CLOCKED_OUT" | "MANUAL_ADJUSTMENT" | "MISSED" | "ON_BREAK"; verificationMethod: "GEO" | "KIOSK_BADGE" | "KIOSK_PIN" | "MANUAL" | "MCP" | "SELF"; registeredDeviceId: null | string; deviceCheckInSessionId: null | string; checkInLatitude: null | number; checkInLongitude: null | number; checkInDistanceMeters: null | number; checkOutLatitude: null | number; ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.adjustAttendance("attendanceId", {
  "clockInAt": "2026-12-31T00:00:00.000Z",
  "clockOutAt": "2026-12-31T00:00:00.000Z",
  "totalBreakMinutes": 1,
  "status": "CLOCKED_IN",
  "adjustmentReason": "string"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/work-shifts/attendance/{attendanceId}/adjust" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "clockInAt": "2026-12-31T00:00:00.000Z",
  "clockOutAt": "2026-12-31T00:00:00.000Z",
  "totalBreakMinutes": 1,
  "status": "CLOCKED_IN",
  "adjustmentReason": "string"
}'
```

## GET /api/v1/work-shifts/attendance

### List Attendance Logs

- SDK Method: `sdk.workShifts.listAttendanceLogs`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `shiftId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `status` | `"CLOCKED_IN" \| "CLOCKED_OUT" \| "MANUAL_ADJUSTMENT" \| "MISSED" \| "ON_BREAK"` | no | enum: CLOCKED_IN, CLOCKED_OUT, MANUAL_ADJUSTMENT, MISSED, ON_BREAK |
| `approvalStatus` | `"APPROVED" \| "AUTO_APPROVED" \| "PENDING_APPROVAL" \| "REJECTED"` | no | enum: APPROVED, AUTO_APPROVED, PENDING_APPROVAL, REJECTED |
| `timesheetPeriodId` | `string` | no | - |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ location: null \| { code: string; id: string; name: string; }; shift: null \| { endAt: string; id: string; plannedWorkMinutes: number; ...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.listAttendanceLogs({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/attendance" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/work-shifts/attendance/exceptions

### Get Attendance Exceptions

- SDK Method: `sdk.workShifts.getAttendanceExceptions`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `locationId` | `string` | no | - |
| `departmentId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `staffId` | `string` | no | - |
| `lateThresholdMinutes` | `number` | no | - |
| `overtimeThresholdMinutes` | `number` | no | - |
| `unclosedGraceMinutes` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `summaryCounts` | `{ missedShifts: number; unclosedClockIns: number; lateArrivals: number; earlyDepartures: number; overtimeAnomalies: number; geofenceExcep...` | yes | - |
| `summaryCounts.missedShifts` | `number` | yes | - |
| `summaryCounts.unclosedClockIns` | `number` | yes | - |
| `summaryCounts.lateArrivals` | `number` | yes | - |
| `summaryCounts.earlyDepartures` | `number` | yes | - |
| `summaryCounts.overtimeAnomalies` | `number` | yes | - |
| `summaryCounts.geofenceExceptions` | `number` | yes | - |
| `summaryCounts.pendingApprovals` | `number` | yes | - |
| `missedShifts` | `({ shiftId: string; shiftNumber: string; staffId: null \| string; staff: null \| { displayName: string; employeeCode: null \| string; id: st...` | yes | - |
| `missedShifts.shiftId` | `string` | yes | - |
| `missedShifts.shiftNumber` | `string` | yes | - |
| `missedShifts.staffId` | `string` | yes | nullable |
| `missedShifts.staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | nullable |
| `missedShifts.staff.displayName` | `string` | yes | - |
| `missedShifts.staff.employeeCode` | `string` | yes | nullable |
| `missedShifts.staff.id` | `string` | yes | - |
| `missedShifts.locationId` | `string` | yes | nullable |
| `missedShifts.workCenterId` | `string` | yes | nullable |
| `missedShifts.startAt` | `string` | yes | - |
| `missedShifts.endAt` | `string` | yes | - |
| `missedShifts.status` | `"CANCELLED" \| "CLAIMED" \| "COMPLETED" \| "DRAFT" \| "IN_PROGRESS" \| "NO_SHOW" \| "OPEN" \| "PUBLISHED"` | yes | enum: CANCELLED, CLAIMED, COMPLETED, DRAFT, IN_PROGRESS, NO_SHOW, OPEN, PUBLISHED |
| `unclosedClockIns` | `({ attendanceId: string; staffId: string; staff: { displayName: string; employeeCode: null \| string; id: string; }; shiftId: null \| strin...` | yes | - |
| `unclosedClockIns.attendanceId` | `string` | yes | - |
| `unclosedClockIns.staffId` | `string` | yes | - |
| `unclosedClockIns.staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | - |
| `unclosedClockIns.staff.displayName` | `string` | yes | - |
| `unclosedClockIns.staff.employeeCode` | `string` | yes | nullable |
| `unclosedClockIns.staff.id` | `string` | yes | - |
| `unclosedClockIns.shiftId` | `string` | yes | nullable |
| `unclosedClockIns.status` | `"CLOCKED_IN" \| "CLOCKED_OUT" \| "MANUAL_ADJUSTMENT" \| "MISSED" \| "ON_BREAK"` | yes | enum: CLOCKED_IN, CLOCKED_OUT, MANUAL_ADJUSTMENT, MISSED, ON_BREAK |
| `unclosedClockIns.clockInAt` | `string` | yes | - |
| `unclosedClockIns.openMinutes` | `number` | yes | - |
| `lateArrivals` | `({ attendanceId: string; staffId: string; staff: { displayName: string; employeeCode: null \| string; id: string; }; shiftId: null \| strin...` | yes | - |
| `lateArrivals.attendanceId` | `string` | yes | - |
| `lateArrivals.staffId` | `string` | yes | - |
| `lateArrivals.staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | - |
| `lateArrivals.staff.displayName` | `string` | yes | - |
| `lateArrivals.staff.employeeCode` | `string` | yes | nullable |
| `lateArrivals.staff.id` | `string` | yes | - |
| `lateArrivals.shiftId` | `string` | yes | nullable |
| `lateArrivals.clockInAt` | `string` | yes | - |
| `lateArrivals.lateMinutes` | `number` | yes | - |
| `earlyDepartures` | `({ attendanceId: string; staffId: string; staff: { displayName: string; employeeCode: null \| string; id: string; }; shiftId: null \| strin...` | yes | - |
| `earlyDepartures.attendanceId` | `string` | yes | - |
| `earlyDepartures.staffId` | `string` | yes | - |
| `earlyDepartures.staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | - |
| `earlyDepartures.staff.displayName` | `string` | yes | - |
| `earlyDepartures.staff.employeeCode` | `string` | yes | nullable |
| `earlyDepartures.staff.id` | `string` | yes | - |
| `earlyDepartures.shiftId` | `string` | yes | nullable |
| `earlyDepartures.clockOutAt` | `string` | yes | nullable |
| `earlyDepartures.earlyLeaveMinutes` | `number` | yes | - |
| `overtimeAnomalies` | `({ attendanceId: string; staffId: string; staff: { displayName: string; employeeCode: null \| string; id: string; }; shiftId: null \| strin...` | yes | - |
| `overtimeAnomalies.attendanceId` | `string` | yes | - |
| `overtimeAnomalies.staffId` | `string` | yes | - |
| `overtimeAnomalies.staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | - |
| `overtimeAnomalies.staff.displayName` | `string` | yes | - |
| `overtimeAnomalies.staff.employeeCode` | `string` | yes | nullable |
| `overtimeAnomalies.staff.id` | `string` | yes | - |
| `overtimeAnomalies.shiftId` | `string` | yes | nullable |
| `overtimeAnomalies.clockInAt` | `string` | yes | - |
| `overtimeAnomalies.clockOutAt` | `string` | yes | nullable |
| `overtimeAnomalies.overtimeMinutes` | `number` | yes | - |
| `geofenceExceptions` | `({ attendanceId: string; staffId: string; staff: { displayName: string; employeeCode: null \| string; id: string; }; shiftId: null \| strin...` | yes | - |
| `geofenceExceptions.attendanceId` | `string` | yes | - |
| `geofenceExceptions.staffId` | `string` | yes | - |
| `geofenceExceptions.staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | - |
| `geofenceExceptions.staff.displayName` | `string` | yes | - |
| `geofenceExceptions.staff.employeeCode` | `string` | yes | nullable |
| `geofenceExceptions.staff.id` | `string` | yes | - |
| `geofenceExceptions.shiftId` | `string` | yes | nullable |
| `geofenceExceptions.locationId` | `string` | yes | nullable |
| `geofenceExceptions.location` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `geofenceExceptions.location.code` | `string` | yes | - |
| `geofenceExceptions.location.id` | `string` | yes | - |
| `geofenceExceptions.location.name` | `string` | yes | - |
| `geofenceExceptions.clockInAt` | `string` | yes | - |
| `geofenceExceptions.geofenceStatus` | `string` | yes | nullable |
| `geofenceExceptions.checkInDistanceMeters` | `number` | yes | nullable |
| `geofenceExceptions.approvalStatus` | `"APPROVED" \| "AUTO_APPROVED" \| "PENDING_APPROVAL" \| "REJECTED"` | yes | enum: APPROVED, AUTO_APPROVED, PENDING_APPROVAL, REJECTED |
| `pendingApprovals` | `({ attendanceId: string; staffId: string; staff: { displayName: string; employeeCode: null \| string; id: string; }; shiftId: null \| strin...` | yes | - |
| `pendingApprovals.attendanceId` | `string` | yes | - |
| `pendingApprovals.staffId` | `string` | yes | - |
| `pendingApprovals.staff` | `{ displayName: string; employeeCode: null \| string; id: string; }` | yes | - |
| `pendingApprovals.staff.displayName` | `string` | yes | - |
| `pendingApprovals.staff.employeeCode` | `string` | yes | nullable |
| `pendingApprovals.staff.id` | `string` | yes | - |
| `pendingApprovals.shiftId` | `string` | yes | nullable |
| `pendingApprovals.locationId` | `string` | yes | nullable |
| `pendingApprovals.location` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `pendingApprovals.location.code` | `string` | yes | - |
| `pendingApprovals.location.id` | `string` | yes | - |
| `pendingApprovals.location.name` | `string` | yes | - |
| `pendingApprovals.clockInAt` | `string` | yes | - |
| `pendingApprovals.clockOutAt` | `string` | yes | nullable |
| `pendingApprovals.lateMinutes` | `number` | yes | - |
| `pendingApprovals.overtimeMinutes` | `number` | yes | - |
| `pendingApprovals.geofenceStatus` | `string` | yes | nullable |
| `pendingApprovals.checkInDistanceMeters` | `number` | yes | nullable |
| `pendingApprovals.approvalStatus` | `"APPROVED" \| "AUTO_APPROVED" \| "PENDING_APPROVAL" \| "REJECTED"` | yes | enum: APPROVED, AUTO_APPROVED, PENDING_APPROVAL, REJECTED |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.getAttendanceExceptions({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/attendance/exceptions" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/work-shifts/policy

### Get Shift Attendance Policy

- SDK Method: `sdk.workShifts.getShiftAttendancePolicy`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Response Type

```ts
unknown
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.getShiftAttendancePolicy();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/policy" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/work-shifts/policy

### Upsert Shift Attendance Policy

- SDK Method: `sdk.workShifts.upsertShiftAttendancePolicy`
- Auth Mode: `organization`
- Required Permissions: `workShift:[managePolicy]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `earlyCheckInWindowMinutes` | `number` | no | - |
| `lateCheckInCutoffMinutes` | `number` | no | - |
| `requireScheduledShiftForClockIn` | `boolean` | no | - |
| `requireLocationMatch` | `boolean` | no | - |
| `geofenceEnforcementMode` | `"OFF" \| "STRICT" \| "WARN"` | no | enum: OFF, STRICT, WARN |
| `defaultGeofenceRadiusMeters` | `number` | no | - |
| `requireRegisteredDeviceCheckIn` | `boolean` | no | - |
| `requireActiveClockInForWorkItems` | `boolean` | no | - |
| `requireChecklistCompletionForReview` | `boolean` | no | - |
| `requireManagerApprovalForWorkItems` | `boolean` | no | - |
| `unclosedTimerBehavior` | `"AUTO_STOP_AND_LOG" \| "BLOCK"` | no | enum: AUTO_STOP_AND_LOG, BLOCK |
| `requireHandoverOnIncompleteShift` | `boolean` | no | - |
| `lateApprovalThresholdMinutes` | `number` | no | - |
| `overtimeApprovalThresholdMinutes` | `number` | no | - |
| `requireManagerApprovalForExceptions` | `boolean` | no | - |
| `approvalEscalationMinutes` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `earlyCheckInWindowMinutes` | `number` | yes | - |
| `lateCheckInCutoffMinutes` | `number` | yes | - |
| `requireScheduledShiftForClockIn` | `boolean` | yes | - |
| `requireLocationMatch` | `boolean` | yes | - |
| `geofenceEnforcementMode` | `"OFF" \| "STRICT" \| "WARN"` | yes | enum: OFF, STRICT, WARN |
| `defaultGeofenceRadiusMeters` | `number` | yes | - |
| `requireRegisteredDeviceCheckIn` | `boolean` | yes | - |
| `requireActiveClockInForWorkItems` | `boolean` | yes | - |
| `requireChecklistCompletionForReview` | `boolean` | yes | - |
| `requireManagerApprovalForWorkItems` | `boolean` | yes | - |
| `unclosedTimerBehavior` | `"AUTO_STOP_AND_LOG" \| "BLOCK"` | yes | enum: AUTO_STOP_AND_LOG, BLOCK |
| `requireHandoverOnIncompleteShift` | `boolean` | yes | - |
| `lateApprovalThresholdMinutes` | `number` | yes | - |
| `overtimeApprovalThresholdMinutes` | `number` | yes | - |
| `requireManagerApprovalForExceptions` | `boolean` | yes | - |
| `approvalEscalationMinutes` | `number` | yes | - |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.upsertShiftAttendancePolicy({
  "earlyCheckInWindowMinutes": 1,
  "lateCheckInCutoffMinutes": 1,
  "requireScheduledShiftForClockIn": true,
  "requireLocationMatch": true,
  "geofenceEnforcementMode": "OFF"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/work-shifts/policy" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "earlyCheckInWindowMinutes": 1,
  "lateCheckInCutoffMinutes": 1,
  "requireScheduledShiftForClockIn": true,
  "requireLocationMatch": true,
  "geofenceEnforcementMode": "OFF"
}'
```

## GET /api/v1/work-shifts/my-workspace

### Get My Shift Workspace

- SDK Method: `sdk.workShifts.getMyShiftWorkspace`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |
| `shiftId` | `string` | no | - |
| `at` | `string` | no | - |
| `deviceId` | `string` | no | - |
| `locationId` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staff` | `null` | yes | nullable |
| `policy` | `unknown` | yes | - |
| `activeAttendance` | `null` | yes | nullable |
| `runningTimer` | `null` | yes | nullable |
| `activeOrUpcomingShift` | `null` | yes | nullable |
| `checkInReadiness` | `{ canClockIn: boolean; reasons: string[]; windowOpensAt: null; windowClosesAt: null; geofenceRequired: boolean; deviceCheckInRequired: un...` | yes | - |
| `checkInReadiness.canClockIn` | `boolean` | yes | - |
| `checkInReadiness.reasons` | `string[]` | yes | - |
| `checkInReadiness.windowOpensAt` | `null` | yes | nullable |
| `checkInReadiness.windowClosesAt` | `null` | yes | nullable |
| `checkInReadiness.geofenceRequired` | `boolean` | yes | - |
| `checkInReadiness.deviceCheckInRequired` | `unknown` | yes | - |
| `checkInReadiness.activeDeviceSession` | `null` | yes | nullable |
| `checkInReadiness.geofenceEnforcementMode` | `undefined` | no | - |
| `checkInReadiness.geofenceConfigured` | `undefined` | no | - |
| `checkInReadiness.effectiveGeofenceRadiusMeters` | `undefined` | no | - |
| `checkInReadiness.targetLocation` | `undefined` | no | - |
| `shiftWorkItems` | `never[]` | yes | - |
| `incomingHandovers` | `never[]` | yes | - |
| `} \| { staff` | `{ departmentId: null \| string; displayName: string; employeeCode: null \| string; id: string; locationId: null \| string; skills: string[]; }` | yes | - |
| `} \| { staff.departmentId` | `string` | yes | nullable |
| `} \| { staff.displayName` | `string` | yes | - |
| `} \| { staff.employeeCode` | `string` | yes | nullable |
| `} \| { staff.id` | `string` | yes | - |
| `} \| { staff.locationId` | `string` | yes | nullable |
| `} \| { staff.skills` | `string[]` | yes | - |
| `policy` | `unknown` | yes | - |
| `activeAttendance` | `({ location: null \| { code: JsonValue; geofenceRadiusMeters: JsonValue; id: JsonValue; latitude: JsonValue; longitude: JsonValue; name: J...` | yes | nullable |
| `runningTimer` | `{ workItem: { id: string; itemNumber: string; title: string; }; } & ({ id: string; organizationId: string; workItemId: string; staffId: s...` | yes | nullable |
| `activeOrUpcomingShift` | `({ location: null \| { code: JsonValue; geofenceRadiusMeters: JsonValue; id: JsonValue; latitude: JsonValue; longitude: JsonValue; name: J...` | yes | nullable |
| `checkInReadiness` | `{ canClockIn: boolean; reasons: string[]; windowOpensAt: null \| string; windowClosesAt: null \| string; geofenceRequired: boolean; geofenc...` | yes | - |
| `checkInReadiness.canClockIn` | `boolean` | yes | - |
| `checkInReadiness.reasons` | `string[]` | yes | - |
| `checkInReadiness.windowOpensAt` | `string` | yes | nullable |
| `checkInReadiness.windowClosesAt` | `string` | yes | nullable |
| `checkInReadiness.geofenceRequired` | `boolean` | yes | - |
| `checkInReadiness.geofenceEnforcementMode` | `unknown` | yes | - |
| `checkInReadiness.geofenceConfigured` | `boolean` | yes | - |
| `checkInReadiness.effectiveGeofenceRadiusMeters` | `unknown` | yes | - |
| `checkInReadiness.targetLocation` | `{ code: string; geofenceRadiusMeters: null \| number; id: string; latitude: null \| number; longitude: null \| number; name: string; }` | yes | nullable |
| `checkInReadiness.targetLocation.code` | `string` | yes | - |
| `checkInReadiness.targetLocation.geofenceRadiusMeters` | `number` | yes | nullable |
| `checkInReadiness.targetLocation.id` | `string` | yes | - |
| `checkInReadiness.targetLocation.latitude` | `number` | yes | nullable |
| `checkInReadiness.targetLocation.longitude` | `number` | yes | nullable |
| `checkInReadiness.targetLocation.name` | `string` | yes | - |
| `checkInReadiness.deviceCheckInRequired` | `unknown` | yes | - |
| `checkInReadiness.activeDeviceSession` | `{ device: { deviceCode: JsonValue; id: JsonValue; locationId: JsonValue; name: JsonValue; }; } & { id: string; organizationId: string; de...` | yes | nullable |
| `checkInReadiness.activeDeviceSession.device` | `{ deviceCode: JsonValue; id: JsonValue; locationId: JsonValue; name: JsonValue; }` | yes | - |
| `checkInReadiness.activeDeviceSession.device.deviceCode` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.device.id` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.device.locationId` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.device.name` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.} & { id` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.organizationId` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.deviceId` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.staffId` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.memberId` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.userId` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.locationId` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.checkInMethod` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.sessionTokenPrefix` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.sessionTokenHash` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.status` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.checkedInAt` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.lastActivityAt` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.expiresAt` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.checkedOutAt` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.checkedOutByUserId` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.checkOutReason` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.ipAddress` | `JsonValue` | yes | - |
| `checkInReadiness.activeDeviceSession.createdAt` | `string` | yes | - |
| `checkInReadiness.activeDeviceSession.updatedAt` | `string` | yes | - |
| `shiftWorkItems` | `(({ dependencies: JsonValue[]; workCenter: null \| { code: JsonValue; id: JsonValue; name: JsonValue; }; }) & ({ id: string; organizationI...` | yes | - |
| `incomingHandovers` | `({ submittedByStaff: { displayName: string; employeeCode: JsonValue; id: string; }; } & ({ id: string; organizationId: string; shiftId: s...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.getMyShiftWorkspace({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/my-workspace" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/work-shifts/attendance/:attendanceId/review

### Review Attendance Log

- SDK Method: `sdk.workShifts.reviewAttendanceLog`
- Auth Mode: `organization`
- Required Permissions: `workShift:[approveAttendance]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `attendanceId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `approve` | `boolean` | yes | - |
| `approvedOvertimeMinutes` | `number` | no | nullable |
| `note` | `string` | no | nullable |

#### Response Type

```ts
({ location: null | { code: string; geofenceRadiusMeters: null | number; id: string; latitude: null | number; longitude: null | number; name: string; }; shift: null | { endAt: string; id: string; plannedWorkMinutes: number; shiftNumber: string; startAt: string; }; staff: { displayName: string; employeeCode: null | string; id: string; }; }) & ({ id: string; organizationId: string; staffId: string; shiftId: null | string; locationId: null | string; workCenterId: null | string; status: "CLOCKED_IN" | "CLOCKED_OUT" | "MANUAL_ADJUSTMENT" | "MISSED" | "ON_BREAK"; verificationMethod: "GEO" | "KIOS...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.reviewAttendanceLog("attendanceId", {
  "approve": true,
  "approvedOvertimeMinutes": 1,
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/attendance/{attendanceId}/review" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "approve": true,
  "approvedOvertimeMinutes": 1,
  "note": "string"
}'
```

## GET /api/v1/work-shifts/handovers

### List Shift Handovers

- SDK Method: `sdk.workShifts.listShiftHandovers`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `shiftId` | `string` | no | - |
| `status` | `"ACKNOWLEDGED" \| "FLAGGED" \| "SUBMITTED"` | no | enum: ACKNOWLEDGED, FLAGGED, SUBMITTED |
| `locationId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ acknowledgedByStaff: null \| { displayName: string; employeeCode: JsonValue; id: string; }; shift: { endAt: string; id: string; locati...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.listShiftHandovers({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/handovers" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/work-shifts/handovers/:handoverId/acknowledge

### Acknowledge Shift Handover

- SDK Method: `sdk.workShifts.acknowledgeShiftHandover`
- Auth Mode: `organization`
- Required Permissions: `workShift:[acknowledgeHandover]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `handoverId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACKNOWLEDGED" \| "FLAGGED"` | no | enum: ACKNOWLEDGED, FLAGGED |
| `note` | `string` | no | nullable |

#### Response Type

```ts
{ shift: { id: string; shiftNumber: string; }; submittedByStaff: { displayName: string; id: string; }; } & ({ id: string; organizationId: string; shiftId: string; submittedByStaffId: string; targetNextShiftId: null | string; locationId: null | string; status: "ACKNOWLEDGED" | "FLAGGED" | "SUBMITTED"; handoverChecklist: JsonValue; carryOverWorkItemIds: string[]; incompleteWorkItemCount: number; notes: null | string; acknowledgedByUserId: null | string; acknowledgedByStaffId: null | string; acknowledgedAt: null | string; acknowledgmentNote: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.acknowledgeShiftHandover("handoverId", {
  "status": "ACKNOWLEDGED",
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/handovers/{handoverId}/acknowledge" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "status": "ACKNOWLEDGED",
  "note": "string"
}'
```

## POST /api/v1/work-shifts/timesheet-periods

### Create Timesheet Period

- SDK Method: `sdk.workShifts.createTimesheetPeriod`
- Auth Mode: `organization`
- Required Permissions: `workShift:[create]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | yes | - |
| `fromDate` | `string` | yes | - |
| `toDate` | `string` | yes | - |
| `locationId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `fromDate` | `string` | yes | - |
| `toDate` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `status` | `"APPROVED" \| "LOCKED" \| "OPEN" \| "SUBMITTED"` | yes | enum: APPROVED, LOCKED, OPEN, SUBMITTED |
| `totalLogsCount` | `number` | yes | - |
| `totalWorkedMinutes` | `number` | yes | - |
| `totalOvertimeMinutes` | `number` | yes | - |
| `submittedByUserId` | `string` | yes | nullable |
| `submittedAt` | `string` | yes | nullable |
| `approvedByUserId` | `string` | yes | nullable |
| `approvedAt` | `string` | yes | nullable |
| `approvalNote` | `string` | yes | nullable |
| `lockedByUserId` | `string` | yes | nullable |
| `lockedAt` | `string` | yes | nullable |
| `unlockedByUserId` | `string` | yes | nullable |
| `unlockedAt` | `string` | yes | nullable |
| `unlockReason` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.createTimesheetPeriod({
  "code": "string",
  "name": "Acme Operations",
  "fromDate": "2026-12-31T00:00:00.000Z",
  "toDate": "2026-12-31T00:00:00.000Z",
  "locationId": "location_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/timesheet-periods" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "fromDate": "2026-12-31T00:00:00.000Z",
  "toDate": "2026-12-31T00:00:00.000Z",
  "locationId": "location_01J9XYZ"
}'
```

## GET /api/v1/work-shifts/timesheet-periods

### List Timesheet Periods

- SDK Method: `sdk.workShifts.listTimesheetPeriods`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"APPROVED" \| "LOCKED" \| "OPEN" \| "SUBMITTED"` | no | enum: APPROVED, LOCKED, OPEN, SUBMITTED |
| `locationId` | `string` | no | - |
| `departmentId` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ department: null \| { code: string; id: string; name: string; }; location: null \| { code: string; id: string; name: string; }; }) & ({...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.listTimesheetPeriods({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/timesheet-periods" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/work-shifts/timesheet-periods/:periodId

### Get Timesheet Period

- SDK Method: `sdk.workShifts.getTimesheetPeriod`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `periodId` | `string` |

#### Response Type

```ts
({ attendanceLogs: ({ staff: { displayName: string; employeeCode: JsonValue; id: string; }; } & ({ id: string; organizationId: string; staffId: string; shiftId: null | string; locationId: null | string; workCenterId: null | string; status: "CLOCKED_IN" | "CLOCKED_OUT" | "MANUAL_ADJUSTMENT" | "MISSED" | "ON_BREAK"; verificationMethod: "GEO" | "KIOSK_BADGE" | "KIOSK_PIN" | "MANUAL" | "MCP" | "SELF"; registeredDeviceId: null | string; deviceCheckInSessionId: null | string; checkInLatitude: null | number; checkInLongitude: null | number; checkInDistanceMeters: null | number; checkOutLatitude: n...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.getTimesheetPeriod("periodId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/timesheet-periods/{periodId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/work-shifts/timesheet-periods/:periodId/submit

### Submit Timesheet Period

- SDK Method: `sdk.workShifts.submitTimesheetPeriod`
- Auth Mode: `organization`
- Required Permissions: `workShift:[update]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `periodId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `fromDate` | `string` | yes | - |
| `toDate` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `status` | `"APPROVED" \| "LOCKED" \| "OPEN" \| "SUBMITTED"` | yes | enum: APPROVED, LOCKED, OPEN, SUBMITTED |
| `totalLogsCount` | `number` | yes | - |
| `totalWorkedMinutes` | `number` | yes | - |
| `totalOvertimeMinutes` | `number` | yes | - |
| `submittedByUserId` | `string` | yes | nullable |
| `submittedAt` | `string` | yes | nullable |
| `approvedByUserId` | `string` | yes | nullable |
| `approvedAt` | `string` | yes | nullable |
| `approvalNote` | `string` | yes | nullable |
| `lockedByUserId` | `string` | yes | nullable |
| `lockedAt` | `string` | yes | nullable |
| `unlockedByUserId` | `string` | yes | nullable |
| `unlockedAt` | `string` | yes | nullable |
| `unlockReason` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.submitTimesheetPeriod("periodId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/timesheet-periods/{periodId}/submit" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/work-shifts/timesheet-periods/:periodId/approve

### Approve Timesheet Period

- SDK Method: `sdk.workShifts.approveTimesheetPeriod`
- Auth Mode: `organization`
- Required Permissions: `workShift:[approveAttendance]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `periodId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `note` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `fromDate` | `string` | yes | - |
| `toDate` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `status` | `"APPROVED" \| "LOCKED" \| "OPEN" \| "SUBMITTED"` | yes | enum: APPROVED, LOCKED, OPEN, SUBMITTED |
| `totalLogsCount` | `number` | yes | - |
| `totalWorkedMinutes` | `number` | yes | - |
| `totalOvertimeMinutes` | `number` | yes | - |
| `submittedByUserId` | `string` | yes | nullable |
| `submittedAt` | `string` | yes | nullable |
| `approvedByUserId` | `string` | yes | nullable |
| `approvedAt` | `string` | yes | nullable |
| `approvalNote` | `string` | yes | nullable |
| `lockedByUserId` | `string` | yes | nullable |
| `lockedAt` | `string` | yes | nullable |
| `unlockedByUserId` | `string` | yes | nullable |
| `unlockedAt` | `string` | yes | nullable |
| `unlockReason` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.approveTimesheetPeriod("periodId", {
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/timesheet-periods/{periodId}/approve" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "note": "string"
}'
```

## POST /api/v1/work-shifts/timesheet-periods/:periodId/lock

### Lock Timesheet Period

- SDK Method: `sdk.workShifts.lockTimesheetPeriod`
- Auth Mode: `organization`
- Required Permissions: `workShift:[lockTimesheet]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `periodId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `fromDate` | `string` | yes | - |
| `toDate` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `status` | `"APPROVED" \| "LOCKED" \| "OPEN" \| "SUBMITTED"` | yes | enum: APPROVED, LOCKED, OPEN, SUBMITTED |
| `totalLogsCount` | `number` | yes | - |
| `totalWorkedMinutes` | `number` | yes | - |
| `totalOvertimeMinutes` | `number` | yes | - |
| `submittedByUserId` | `string` | yes | nullable |
| `submittedAt` | `string` | yes | nullable |
| `approvedByUserId` | `string` | yes | nullable |
| `approvedAt` | `string` | yes | nullable |
| `approvalNote` | `string` | yes | nullable |
| `lockedByUserId` | `string` | yes | nullable |
| `lockedAt` | `string` | yes | nullable |
| `unlockedByUserId` | `string` | yes | nullable |
| `unlockedAt` | `string` | yes | nullable |
| `unlockReason` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.lockTimesheetPeriod("periodId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/timesheet-periods/{periodId}/lock" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/work-shifts/timesheet-periods/:periodId/unlock

### Unlock Timesheet Period

- SDK Method: `sdk.workShifts.unlockTimesheetPeriod`
- Auth Mode: `organization`
- Required Permissions: `workShift:[lockTimesheet]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `periodId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | yes | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `fromDate` | `string` | yes | - |
| `toDate` | `string` | yes | - |
| `locationId` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `status` | `"APPROVED" \| "LOCKED" \| "OPEN" \| "SUBMITTED"` | yes | enum: APPROVED, LOCKED, OPEN, SUBMITTED |
| `totalLogsCount` | `number` | yes | - |
| `totalWorkedMinutes` | `number` | yes | - |
| `totalOvertimeMinutes` | `number` | yes | - |
| `submittedByUserId` | `string` | yes | nullable |
| `submittedAt` | `string` | yes | nullable |
| `approvedByUserId` | `string` | yes | nullable |
| `approvedAt` | `string` | yes | nullable |
| `approvalNote` | `string` | yes | nullable |
| `lockedByUserId` | `string` | yes | nullable |
| `lockedAt` | `string` | yes | nullable |
| `unlockedByUserId` | `string` | yes | nullable |
| `unlockedAt` | `string` | yes | nullable |
| `unlockReason` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.unlockTimesheetPeriod("periodId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/timesheet-periods/{periodId}/unlock" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## GET /api/v1/work-shifts

### List Shifts

- SDK Method: `sdk.workShifts.listShifts`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `from` | `string` | no | - |
| `to` | `string` | no | - |
| `staffId` | `string` | no | - |
| `locationId` | `string` | no | - |
| `departmentId` | `string` | no | - |
| `teamId` | `string` | no | - |
| `workCenterId` | `string` | no | - |
| `status` | `"CANCELLED" \| "CLAIMED" \| "COMPLETED" \| "DRAFT" \| "IN_PROGRESS" \| "NO_SHOW" \| "OPEN" \| "PUBLISHED"` | no | enum: CANCELLED, CLAIMED, COMPLETED, DRAFT, IN_PROGRESS, NO_SHOW, OPEN, PUBLISHED |
| `openOnly` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ department: null \| { code: string; id: string; name: string; }; location: null \| { code: string; id: string; name: string; }; shiftTe...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.listShifts({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/work-shifts/:shiftId

### Get Shift

- SDK Method: `sdk.workShifts.getShift`
- Auth Mode: `organization`
- Required Permissions: `workShift:[read]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shiftId` | `string` |

#### Response Type

```ts
({ attendanceLogs: ({ id: string; organizationId: string; staffId: string; shiftId: null | string; locationId: null | string; workCenterId: null | string; status: "CLOCKED_IN" | "CLOCKED_OUT" | "MANUAL_ADJUSTMENT" | "MISSED" | "ON_BREAK"; verificationMethod: "GEO" | "KIOSK_BADGE" | "KIOSK_PIN" | "MANUAL" | "MCP" | "SELF"; registeredDeviceId: null | string; deviceCheckInSessionId: null | string; checkInLatitude: null | number; checkInLongitude: null | number; checkInDistanceMeters: null | number; checkOutLatitude: null | number; checkOutLongitude: null | number; checkOutDistanceMeters: null ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.getShift("shiftId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/work-shifts/{shiftId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/work-shifts/:shiftId

### Update Shift

- SDK Method: `sdk.workShifts.updateShift`
- Auth Mode: `organization`
- Required Permissions: `workShift:[update]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shiftId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | nullable |
| `locationId` | `string` | no | nullable |
| `departmentId` | `string` | no | nullable |
| `teamId` | `string` | no | nullable |
| `workCenterId` | `string` | no | nullable |
| `title` | `string` | no | nullable |
| `startAt` | `string` | no | - |
| `endAt` | `string` | no | - |
| `plannedBreakMinutes` | `number` | no | - |
| `timezone` | `string` | no | - |
| `requiredSkills` | `string[]` | no | - |
| `notes` | `string` | no | nullable |
| `allowTimeOffOverride` | `boolean` | no | - |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; location: null | { code: string; id: string; name: string; }; shiftTemplate: null | { code: string; colorHex: null | string; id: string; name: string; }; staff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; workEmail: string; }; team: null | { id: string; name: string; slug: string; }; workCenter: null | { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; shiftNumber: string; shiftTemplateId: null | string; staffId: null ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.updateShift("shiftId", {
  "staffId": "staff_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "departmentId": "department_01J9XYZ",
  "teamId": "team_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/work-shifts/{shiftId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "departmentId": "department_01J9XYZ",
  "teamId": "team_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ"
}'
```

## POST /api/v1/work-shifts/:shiftId/claim

### Claim Open Shift

- SDK Method: `sdk.workShifts.claimOpenShift`
- Auth Mode: `organization`
- Required Permissions: `workShift:[clockIn]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shiftId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `staffId` | `string` | no | - |

#### Response Type

```ts
({ department: null | { code: string; id: string; name: string; }; location: null | { code: string; id: string; name: string; }; shiftTemplate: null | { code: string; colorHex: null | string; id: string; name: string; }; staff: null | { displayName: string; employeeCode: null | string; id: string; jobTitle: null | string; skills: string[]; workEmail: string; }; team: null | { id: string; name: string; slug: string; }; workCenter: null | { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; shiftNumber: string; shiftTemplateId: null | string; staffId: null ...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.claimOpenShift("shiftId", {
  "staffId": "staff_01J9XYZ"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/{shiftId}/claim" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "staffId": "staff_01J9XYZ"
}'
```

## POST /api/v1/work-shifts/:shiftId/reassign

### Reassign Shift

- SDK Method: `sdk.workShifts.reassignShift`
- Auth Mode: `organization`
- Required Permissions: `workShift:[update]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shiftId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `targetStaffId` | `string` | yes | nullable |
| `workCenterId` | `string` | no | nullable |
| `locationId` | `string` | no | nullable |
| `reason` | `string` | no | nullable |
| `allowTimeOffOverride` | `boolean` | no | - |
| `allowHolidayOverride` | `boolean` | no | - |
| `allowSkillOverride` | `boolean` | no | - |
| `allowCapacityOverride` | `boolean` | no | - |
| `maxUtilizationPct` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `shift` | `({ department: null \| { code: string; id: string; name: string; }; location: null \| { code: string; id: string; name: string; }; shiftTem...` | yes | - |
| `previousStaffId` | `string` | yes | nullable |
| `targetStaffId` | `string` | yes | nullable |
| `conflictSummary` | `{ staffId: string; employeeCode: null \| string; displayName: string; eligible: boolean; hasConflicts: boolean; overlappingShifts: ({ id: ...` | yes | nullable |
| `conflictSummary.staffId` | `string` | yes | - |
| `conflictSummary.employeeCode` | `string` | yes | nullable |
| `conflictSummary.displayName` | `string` | yes | - |
| `conflictSummary.eligible` | `boolean` | yes | - |
| `conflictSummary.hasConflicts` | `boolean` | yes | - |
| `conflictSummary.overlappingShifts` | `({ id: string; shiftNumber: string; title: null \| string; startAt: string; endAt: string; status: "CANCELLED" \| "CLAIMED" \| "COMPLETED" \|...` | yes | - |
| `conflictSummary.overlappingShifts.id` | `string` | yes | - |
| `conflictSummary.overlappingShifts.shiftNumber` | `string` | yes | - |
| `conflictSummary.overlappingShifts.title` | `string` | yes | nullable |
| `conflictSummary.overlappingShifts.startAt` | `string` | yes | - |
| `conflictSummary.overlappingShifts.endAt` | `string` | yes | - |
| `conflictSummary.overlappingShifts.status` | `"CANCELLED" \| "CLAIMED" \| "COMPLETED" \| "DRAFT" \| "IN_PROGRESS" \| "NO_SHOW" \| "OPEN" \| "PUBLISHED"` | yes | enum: CANCELLED, CLAIMED, COMPLETED, DRAFT, IN_PROGRESS, NO_SHOW, OPEN, PUBLISHED |
| `conflictSummary.timeOffConflicts` | `({ id: string; leaveType: "OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"; startDate: string; endDate: string; totalMi...` | yes | - |
| `conflictSummary.timeOffConflicts.id` | `string` | yes | - |
| `conflictSummary.timeOffConflicts.leaveType` | `"OTHER" \| "PARENTAL" \| "PERSONAL" \| "SICK" \| "UNPAID" \| "VACATION"` | yes | enum: OTHER, PARENTAL, PERSONAL, SICK, UNPAID, VACATION |
| `conflictSummary.timeOffConflicts.startDate` | `string` | yes | - |
| `conflictSummary.timeOffConflicts.endDate` | `string` | yes | - |
| `conflictSummary.timeOffConflicts.totalMinutes` | `number` | yes | - |
| `conflictSummary.holidayConflicts` | `({ id: string; name: string; date: string; isHalfDay: boolean; locationId: null \| string; })[]` | yes | - |
| `conflictSummary.holidayConflicts.id` | `string` | yes | - |
| `conflictSummary.holidayConflicts.name` | `string` | yes | - |
| `conflictSummary.holidayConflicts.date` | `string` | yes | - |
| `conflictSummary.holidayConflicts.isHalfDay` | `boolean` | yes | - |
| `conflictSummary.holidayConflicts.locationId` | `string` | yes | nullable |
| `conflictSummary.missingSkills` | `string[]` | yes | - |
| `conflictSummary.capacityExceeded` | `boolean` | yes | - |
| `conflictSummary.projectedUtilizationPct` | `number` | no | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.reassignShift("shiftId", {
  "targetStaffId": "targetstaff_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "reason": "string",
  "allowTimeOffOverride": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/{shiftId}/reassign" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "targetStaffId": "targetstaff_01J9XYZ",
  "workCenterId": "workcenter_01J9XYZ",
  "locationId": "location_01J9XYZ",
  "reason": "string",
  "allowTimeOffOverride": true
}'
```

## POST /api/v1/work-shifts/:shiftId/cancel

### Cancel Shift

- SDK Method: `sdk.workShifts.cancelShift`
- Auth Mode: `organization`
- Required Permissions: `workShift:[cancel]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shiftId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `shiftNumber` | `string` | yes | - |
| `shiftTemplateId` | `string` | yes | nullable |
| `staffId` | `string` | yes | nullable |
| `locationId` | `string` | yes | nullable |
| `departmentId` | `string` | yes | nullable |
| `teamId` | `string` | yes | nullable |
| `workCenterId` | `string` | yes | nullable |
| `title` | `string` | yes | nullable |
| `shiftDate` | `string` | yes | - |
| `startAt` | `string` | yes | - |
| `endAt` | `string` | yes | - |
| `plannedBreakMinutes` | `number` | yes | - |
| `plannedWorkMinutes` | `number` | yes | - |
| `timezone` | `string` | yes | - |
| `status` | `"CANCELLED" \| "CLAIMED" \| "COMPLETED" \| "DRAFT" \| "IN_PROGRESS" \| "NO_SHOW" \| "OPEN" \| "PUBLISHED"` | yes | enum: CANCELLED, CLAIMED, COMPLETED, DRAFT, IN_PROGRESS, NO_SHOW, OPEN, PUBLISHED |
| `requiredSkills` | `string[]` | yes | - |
| `notes` | `string` | yes | nullable |
| `publishedAt` | `string` | yes | nullable |
| `publishedByUserId` | `string` | yes | nullable |
| `claimedAt` | `string` | yes | nullable |
| `claimedByStaffId` | `string` | yes | nullable |
| `cancelledAt` | `string` | yes | nullable |
| `cancelReason` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.cancelShift("shiftId", {
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/{shiftId}/cancel" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string"
}'
```

## POST /api/v1/work-shifts/:shiftId/swap-requests

### Create Swap Request

- SDK Method: `sdk.workShifts.createSwapRequest`
- Auth Mode: `organization`
- Required Permissions: `workShift:[clockIn]`
- Controller: `WorkShiftsController` (`apps/api/src/staff/work-shifts.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `shiftId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `requestType` | `"DIRECT_SWAP" \| "OPEN_OFFER"` | no | enum: DIRECT_SWAP, OPEN_OFFER |
| `targetStaffId` | `string` | no | nullable |
| `targetShiftId` | `string` | no | nullable |
| `reason` | `string` | no | nullable |

#### Response Type

```ts
({ requesterStaff: { displayName: string; id: string; }; shift: { id: string; organizationId: string; shiftNumber: string; shiftTemplateId: null | string; staffId: null | string; locationId: null | string; departmentId: null | string; teamId: null | string; workCenterId: null | string; title: null | string; shiftDate: string; startAt: string; endAt: string; plannedBreakMinutes: number; plannedWorkMinutes: number; timezone: string; status: "CANCELLED" | "CLAIMED" | "COMPLETED" | "DRAFT" | "IN_PROGRESS" | "NO_SHOW" | "OPEN" | "PUBLISHED"; requiredSkills: string[]; notes: null | string; publis...
```

#### TypeScript SDK Example

```ts
const result = await sdk.workShifts.createSwapRequest("shiftId", {
  "requestType": "DIRECT_SWAP",
  "targetStaffId": "targetstaff_01J9XYZ",
  "targetShiftId": "targetshift_01J9XYZ",
  "reason": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/work-shifts/{shiftId}/swap-requests" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "requestType": "DIRECT_SWAP",
  "targetStaffId": "targetstaff_01J9XYZ",
  "targetShiftId": "targetshift_01J9XYZ",
  "reason": "string"
}'
```
