# Pre-Order Production, Restock Gate & Shift Scheduling

> Orchestrate custom and pre-order fulfillment end to end: verify finished goods and BOM raw materials, pause and notify managers when restock is needed, auto-create production tasks and balanced staff shifts once stocked, and transition completed builds to READY.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/preorder-production
- Markdown URL: https://docs.scace.io/docs/preorder-production.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Placement, Stock Check & Restock Pause

When a PREORDER or CUSTOM order is placed or confirmed, Scace launches the PREORDER_PRODUCTION workflow, evaluates finished stock and BOM raw-material availability at the target location, and alerts managers (owner, admin, manager). Orders missing raw materials automatically enter OrderPlanningStatus.AWAITING_RESTOCK with detailed shortfall SKUs until stock is replenished.

**TYPESCRIPT SDK**

```typescript
// Inspect real-time workflow stage, shortfalls, tasks, and shift allocations
const workflow = await sdk.orderPlanning.getPreorderWorkflowStatus(order.id);

if (workflow.planningStatus === "AWAITING_RESTOCK") {
  console.log("Paused shortfalls:", workflow.shortfalls);
}
```

## 2. Restock & Resume with Balanced Staff Shifts

Restocking raw materials via inventory adjustments, stock transfers, or accepted procurement deliveries automatically re-evaluates and resumes waiting pre-orders. Managers can also restock inline and resume via POST /api/v1/order-planning/orders/:orderId/restock-resume, which creates production batches, PRODUCTION_OPERATION WorkItems, and balanced StaffShift assignments.

**TYPESCRIPT SDK**

```typescript
// Restock short materials inline and resume into balanced shift scheduling
const resumed = await sdk.orderPlanning.restockAndResumePreorder(order.id, {
  adjustments: [
    { itemId: "item_raw_brass", quantityDelta: 12, reason: "Restocked from supplier" },
  ],
  autoAssignOperators: true,
  autoCreateShifts: true,
  maxUtilizationPct: 85,
});

// Or re-run task & shift load balancing independently
await sdk.orderPlanning.schedulePreorderProduction(order.id, {
  autoAssignOperators: true,
  autoCreateShifts: true,
  notes: "Prioritize morning shift",
});
```

## 3. Production Completion & Order Ready Notification

Once production and QC complete, either releasing the linked MTO batch or calling POST /api/v1/order-planning/orders/:orderId/complete-production closes remaining WorkItems as DONE, consumes capacity reservations, updates order and fulfillment status to READY, and dispatches PREORDER_READY alerts to internal teams and customers.

**TYPESCRIPT SDK**

```typescript
const ready = await sdk.orderPlanning.completePreorderProduction(order.id, {
  waivePendingQcCheckpoints: true,
  notes: "QC passed; staged at pickup counter",
});

console.log(ready.planningStatus, ready.stage); // "READY", "READY"
```
