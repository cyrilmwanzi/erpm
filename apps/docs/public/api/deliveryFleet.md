# Delivery Fleet & Riders API Reference

> Scace REST API namespace `sdk.deliveryFleet` (Delivery & Logistics) — 7 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.deliveryFleet`
- HTML URL: https://docs.scace.io/api/deliveryFleet
- Markdown URL: https://docs.scace.io/api/deliveryFleet.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/delivery-fleet/vehicles` | `sdk.deliveryFleet.createVehicle` | organization |
| GET | `/api/v1/delivery-fleet/vehicles` | `sdk.deliveryFleet.listVehicles` | organization |
| GET | `/api/v1/delivery-fleet/vehicles/:vehicleId` | `sdk.deliveryFleet.getVehicle` | organization |
| PATCH | `/api/v1/delivery-fleet/vehicles/:vehicleId` | `sdk.deliveryFleet.updateVehicle` | organization |
| POST | `/api/v1/delivery-fleet/vehicles/:vehicleId/archive` | `sdk.deliveryFleet.archiveVehicle` | organization |
| GET | `/api/v1/delivery-fleet/riders` | `sdk.deliveryFleet.listRiders` | organization |
| GET | `/api/v1/delivery-fleet/riders/:staffId` | `sdk.deliveryFleet.getRiderSummary` | organization |

## POST /api/v1/delivery-fleet/vehicles

### Create Vehicle

- SDK Method: `sdk.deliveryFleet.createVehicle`
- Auth Mode: `organization`
- Required Permissions: `deliveryFleet:[create]`
- Controller: `DeliveryFleetController` (`apps/api/src/fulfillments/delivery-fleet.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | no | - |
| `name` | `string` | yes | - |
| `vehicleType` | `"BICYCLE" \| "CAR" \| "MOTORCYCLE" \| "OTHER" \| "TRUCK" \| "VAN"` | no | enum: BICYCLE, CAR, MOTORCYCLE, OTHER, TRUCK, VAN |
| `plateNumber` | `string` | no | nullable |
| `maxWeightGrams` | `number` | no | nullable |
| `maxParcels` | `number` | no | nullable |
| `homeLocationId` | `string` | no | nullable |
| `status` | `"ACTIVE" \| "INACTIVE" \| "MAINTENANCE"` | no | enum: ACTIVE, INACTIVE, MAINTENANCE |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ homeLocation: null | { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; code: string; name: string; vehicleType: "BICYCLE" | "CAR" | "MOTORCYCLE" | "OTHER" | "TRUCK" | "VAN"; plateNumber: null | string; maxWeightGrams: null | number; maxParcels: null | number; homeLocationId: null | string; status: "ACTIVE" | "INACTIVE" | "MAINTENANCE"; notes: null | string; metadata: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; archivedAt: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryFleet.createVehicle({
  "code": "string",
  "name": "Acme Operations",
  "vehicleType": "BICYCLE",
  "plateNumber": "string",
  "maxWeightGrams": 1
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-fleet/vehicles" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "string",
  "name": "Acme Operations",
  "vehicleType": "BICYCLE",
  "plateNumber": "string",
  "maxWeightGrams": 1
}'
```

## GET /api/v1/delivery-fleet/vehicles

### List Vehicles

- SDK Method: `sdk.deliveryFleet.listVehicles`
- Auth Mode: `organization`
- Required Permissions: `deliveryFleet:[read]`
- Controller: `DeliveryFleetController` (`apps/api/src/fulfillments/delivery-fleet.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"ACTIVE" \| "INACTIVE" \| "MAINTENANCE"` | no | enum: ACTIVE, INACTIVE, MAINTENANCE |
| `vehicleType` | `"BICYCLE" \| "CAR" \| "MOTORCYCLE" \| "OTHER" \| "TRUCK" \| "VAN"` | no | enum: BICYCLE, CAR, MOTORCYCLE, OTHER, TRUCK, VAN |
| `homeLocationId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `(({ _count: { deliveryRuns: number; }; homeLocation: null \| { code: string; id: string; name: string; }; }) & ({ id: string; organization...` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryFleet.listVehicles({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-fleet/vehicles" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/delivery-fleet/vehicles/:vehicleId

### Get Vehicle

- SDK Method: `sdk.deliveryFleet.getVehicle`
- Auth Mode: `organization`
- Required Permissions: `deliveryFleet:[read]`
- Controller: `DeliveryFleetController` (`apps/api/src/fulfillments/delivery-fleet.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `vehicleId` | `string` |

#### Response Type

```ts
({ deliveryRuns: (({ _count: { stops: number; }; driverStaff: null | { displayName: JsonValue; id: JsonValue; phone: JsonValue; }; }) & ({ id: string; organizationId: string; runNumber: string; locationId: string; driverStaffId: null | string; driverName: null | string; driverPhone: null | string; vehicleId: null | string; status: "AWAITING_SETTLEMENT" | "CANCELLED" | "COMPLETED" | "DISPATCHED" | "IN_PROGRESS" | "LOADING" | "PLANNED"; plannedDepartureAt: null | string; dispatchedAt: null | string; dispatchedByUserId: null | string; completedAt: null | string; cancelledAt: null | string; can...
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryFleet.getVehicle("vehicleId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-fleet/vehicles/{vehicleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PATCH /api/v1/delivery-fleet/vehicles/:vehicleId

### Update Vehicle

- SDK Method: `sdk.deliveryFleet.updateVehicle`
- Auth Mode: `organization`
- Required Permissions: `deliveryFleet:[update]`
- Controller: `DeliveryFleetController` (`apps/api/src/fulfillments/delivery-fleet.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `vehicleId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | `string` | no | - |
| `vehicleType` | `"BICYCLE" \| "CAR" \| "MOTORCYCLE" \| "OTHER" \| "TRUCK" \| "VAN"` | no | enum: BICYCLE, CAR, MOTORCYCLE, OTHER, TRUCK, VAN |
| `plateNumber` | `string` | no | nullable |
| `maxWeightGrams` | `number` | no | nullable |
| `maxParcels` | `number` | no | nullable |
| `homeLocationId` | `string` | no | nullable |
| `status` | `"ACTIVE" \| "INACTIVE" \| "MAINTENANCE"` | no | enum: ACTIVE, INACTIVE, MAINTENANCE |
| `notes` | `string` | no | nullable |

#### Response Type

```ts
({ homeLocation: null | { code: string; id: string; name: string; }; }) & ({ id: string; organizationId: string; code: string; name: string; vehicleType: "BICYCLE" | "CAR" | "MOTORCYCLE" | "OTHER" | "TRUCK" | "VAN"; plateNumber: null | string; maxWeightGrams: null | number; maxParcels: null | number; homeLocationId: null | string; status: "ACTIVE" | "INACTIVE" | "MAINTENANCE"; notes: null | string; metadata: JsonValue; createdByUserId: null | string; updatedByUserId: null | string; archivedAt: null | string; createdAt: string; updatedAt: string; })
```

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryFleet.updateVehicle("vehicleId", {
  "name": "Acme Operations",
  "vehicleType": "BICYCLE",
  "plateNumber": "string",
  "maxWeightGrams": 1,
  "maxParcels": 1
});
```

#### cURL Example

```bash
curl -X PATCH "https://api.scace.io/api/v1/delivery-fleet/vehicles/{vehicleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "name": "Acme Operations",
  "vehicleType": "BICYCLE",
  "plateNumber": "string",
  "maxWeightGrams": 1,
  "maxParcels": 1
}'
```

## POST /api/v1/delivery-fleet/vehicles/:vehicleId/archive

### Archive Vehicle

- SDK Method: `sdk.deliveryFleet.archiveVehicle`
- Auth Mode: `organization`
- Required Permissions: `deliveryFleet:[archive]`
- Controller: `DeliveryFleetController` (`apps/api/src/fulfillments/delivery-fleet.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `vehicleId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `code` | `string` | yes | - |
| `name` | `string` | yes | - |
| `vehicleType` | `"BICYCLE" \| "CAR" \| "MOTORCYCLE" \| "OTHER" \| "TRUCK" \| "VAN"` | yes | enum: BICYCLE, CAR, MOTORCYCLE, OTHER, TRUCK, VAN |
| `plateNumber` | `string` | yes | nullable |
| `maxWeightGrams` | `number` | yes | nullable |
| `maxParcels` | `number` | yes | nullable |
| `homeLocationId` | `string` | yes | nullable |
| `status` | `"ACTIVE" \| "INACTIVE" \| "MAINTENANCE"` | yes | enum: ACTIVE, INACTIVE, MAINTENANCE |
| `notes` | `string` | yes | nullable |
| `metadata` | `JsonValue` | yes | - |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `archivedAt` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryFleet.archiveVehicle("vehicleId");
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/delivery-fleet/vehicles/{vehicleId}/archive" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/delivery-fleet/riders

### List Riders

- SDK Method: `sdk.deliveryFleet.listRiders`
- Auth Mode: `organization`
- Required Permissions: `deliveryFleet:[read]`
- Controller: `DeliveryFleetController` (`apps/api/src/fulfillments/delivery-fleet.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `locationId` | `string` | no | - |
| `search` | `string` | no | - |
| `limit` | `number` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `items` | `({ id: string; employeeCode: null \| string; displayName: string; workEmail: string; phone: null \| string; jobTitle: null \| string; status...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.employeeCode` | `string` | yes | nullable |
| `items.displayName` | `string` | yes | - |
| `items.workEmail` | `string` | yes | - |
| `items.phone` | `string` | yes | nullable |
| `items.jobTitle` | `string` | yes | nullable |
| `items.status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | yes | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `items.location` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `items.location.code` | `string` | yes | - |
| `items.location.id` | `string` | yes | - |
| `items.location.name` | `string` | yes | - |
| `items.activeRunCount` | `number` | yes | - |
| `items.activeDeliveryCount` | `number` | yes | - |
| `items.isAvailable` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryFleet.listRiders({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-fleet/riders" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/delivery-fleet/riders/:staffId

### Get Rider Summary

- SDK Method: `sdk.deliveryFleet.getRiderSummary`
- Auth Mode: `organization`
- Required Permissions: `deliveryFleet:[read]`
- Controller: `DeliveryFleetController` (`apps/api/src/fulfillments/delivery-fleet.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `staffId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `rider` | `{ id: string; employeeCode: null \| string; displayName: string; workEmail: string; phone: null \| string; jobTitle: null \| string; status:...` | yes | - |
| `rider.id` | `string` | yes | - |
| `rider.employeeCode` | `string` | yes | nullable |
| `rider.displayName` | `string` | yes | - |
| `rider.workEmail` | `string` | yes | - |
| `rider.phone` | `string` | yes | nullable |
| `rider.jobTitle` | `string` | yes | nullable |
| `rider.status` | `"ACTIVE" \| "OFFBOARDED" \| "ON_LEAVE" \| "PREBOARDING"` | yes | enum: ACTIVE, OFFBOARDED, ON_LEAVE, PREBOARDING |
| `rider.location` | `{ code: string; id: string; name: string; }` | yes | nullable |
| `rider.location.code` | `string` | yes | - |
| `rider.location.id` | `string` | yes | - |
| `rider.location.name` | `string` | yes | - |
| `recentRuns` | `(({ _count: { stops: number; }; vehicle: null \| { code: string; id: string; name: string; plateNumber: JsonValue; }; }) & ({ id: string; ...` | yes | - |
| `activeDeliveries` | `({ codCollectedCents: number; codExpectedCents: number; deliveryStage: "ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TR...` | yes | - |
| `activeDeliveries.codCollectedCents` | `number` | yes | - |
| `activeDeliveries.codExpectedCents` | `number` | yes | - |
| `activeDeliveries.deliveryStage` | `"ASSIGNED" \| "ATTEMPT_FAILED" \| "CANCELLED" \| "DELIVERED" \| "IN_TRANSIT" \| "NONE" \| "OUT_FOR_DELIVERY" \| "PENDING_DISPATCH" \| "PICKED_UP"...` | yes | enum: ASSIGNED, ATTEMPT_FAILED, CANCELLED, DELIVERED, IN_TRANSIT, NONE, OUT_FOR_DELIVERY, PENDING_DISPATCH, PICKED_UP, RESCHEDULED, RETURNED |
| `activeDeliveries.deliveryWindowEnd` | `string` | yes | nullable |
| `activeDeliveries.deliveryWindowStart` | `string` | yes | nullable |
| `activeDeliveries.fulfillmentNumber` | `string` | yes | - |
| `activeDeliveries.id` | `string` | yes | - |
| `activeDeliveries.order` | `{ id: string; orderNumber: string; }` | yes | - |
| `activeDeliveries.order.id` | `string` | yes | - |
| `activeDeliveries.order.orderNumber` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.deliveryFleet.getRiderSummary("staffId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/delivery-fleet/riders/{staffId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
