import { describe, expect, it } from 'vitest';
import { SEED_WORKSPACE_STATE } from '@/data/seed';
import { calculateOrderTotals } from './erp-logic';
import { workspaceReducer } from './store';

describe('workspaceReducer detail and calendar actions', () => {
  it('updates staff profile, toggles suspension, and records security actions', () => {
    const target = SEED_WORKSPACE_STATE.staff[0];

    let next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'UPDATE_STAFF',
      staffId: target.id,
      patch: { phone: '+1 (973) 555-9999', role: 'Regional Director' },
    });
    expect(next.staff[0].phone).toBe('+1 (973) 555-9999');
    expect(next.staff[0].role).toBe('Regional Director');

    next = workspaceReducer(next, {
      type: 'TOGGLE_STAFF_STATUS',
      staffId: target.id,
      nextStatus: 'Suspended',
    });
    expect(next.staff[0].status).toBe('Suspended');

    next = workspaceReducer(next, {
      type: 'SECURITY_ACTION_STAFF',
      staffId: target.id,
      securityAction: 'RESET_2FA',
    });
    expect(next.staff[0].twoFactorEnabled).toBe(false);
    expect(next.staff[0].recentActivity[0].action).toContain('two-factor');
  });

  it('updates branch settings and upserts storage zones', () => {
    const branch = SEED_WORKSPACE_STATE.branches[0];

    let next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'UPDATE_BRANCH',
      branchId: branch.id,
      patch: { status: 'Maintenance', allowInterBranchTransfers: false },
    });
    expect(next.branches[0].status).toBe('Maintenance');
    expect(next.branches[0].allowInterBranchTransfers).toBe(false);

    const initialZones = next.branches[0].zones.length;
    next = workspaceReducer(next, {
      type: 'UPSERT_BRANCH_ZONE',
      branchId: branch.id,
      zone: {
        id: 'ZN-NEW',
        code: 'ZN-D01',
        name: 'Overflow Mezzanine',
        temperature: '20°C',
        racks: 20,
        utilizationPct: 50,
        status: 'Operational',
      },
    });
    expect(next.branches[0].zones.length).toBe(initialZones + 1);
    expect(next.branches[0].zones.at(-1)?.code).toBe('ZN-D01');
  });

  it('updates and deletes calendar events cleanly', () => {
    const evt = SEED_WORKSPACE_STATE.events[0];

    let next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'UPDATE_CALENDAR_EVENT',
      eventId: evt.id,
      patch: { date: '2026-12-24', category: 'audit' },
    });
    expect(next.events[0].date).toBe('2026-12-24');
    expect(next.events[0].category).toBe('audit');

    next = workspaceReducer(next, {
      type: 'DELETE_CALENDAR_EVENT',
      eventId: evt.id,
    });
    expect(next.events.some((e) => e.id === evt.id)).toBe(false);
  });

  it('handles unreserved draft order creation, UPDATE_ORDER mutations, and discounted totals', () => {
    const item = SEED_WORKSPACE_STATE.items[0];
    const branchId = 'BR-EWR-01';
    const initialStock = item.stockByBranch[branchId] ?? 0;

    let next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'CREATE_ORDER',
      order: {
        id: 'ORD-9999',
        customerName: 'Beacon Homewares',
        customerEmail: 'supply@beaconhomewares.com',
        channel: 'Wholesale B2B',
        branchId,
        status: 'Pending',
        createdAt: '2026-12-12 09:00',
        dueDate: '2026-12-16',
        carrier: 'FedEx Freight Priority',
        trackingCode: 'Pending Assignment',
        shippingFee: 185,
        taxRate: 0.08,
        discountAmount: 50,
        reserveInventory: false,
        items: [
          {
            itemId: item.id,
            sku: item.sku,
            name: item.name,
            quantity: 10,
            unitPrice: 100,
          },
        ],
        timeline: [],
      },
    });

    const afterDraft = next.items.find((i) => i.id === item.id)?.stockByBranch[branchId];
    expect(afterDraft).toBe(initialStock);

    next = workspaceReducer(next, {
      type: 'UPDATE_ORDER',
      orderId: 'ORD-9999',
      patch: {
        reserveInventory: true,
        trackingCode: 'FX-8849-9999-EWR',
        fulfillmentMethod: 'Express Air',
      },
      timelineNote: { label: 'Shipping labels generated', actor: 'Alex Morgan' },
    });

    const afterReserve = next.items.find((i) => i.id === item.id)?.stockByBranch[branchId];
    expect(afterReserve).toBe(initialStock - 10);
    const updatedOrder = next.orders.find((o) => o.id === 'ORD-9999');
    expect(updatedOrder?.trackingCode).toBe('FX-8849-9999-EWR');
    expect(updatedOrder?.fulfillmentMethod).toBe('Express Air');
    expect(updatedOrder?.timeline[0].label).toBe('Shipping labels generated');

    const totals = calculateOrderTotals(updatedOrder?.items ?? [], 185, 0.08, 50);
    expect(totals).toEqual({ subtotal: 1000, tax: 76, total: 1211 });
  });

  it('logs GRN receipts, flags QA Hold, fills shift gaps, captures valuation snapshot, and enforces stock freeze', () => {
    const po = SEED_WORKSPACE_STATE.purchaseOrders[0];
    const firstLine = po.items[0];
    const initialQty =
      SEED_WORKSPACE_STATE.items.find((i) => i.id === firstLine.itemId)?.stockByBranch[
        po.branchId
      ] ?? 0;

    let next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'RECEIVE_PO',
      poId: po.id,
      quantities: { [firstLine.itemId]: 20 },
      putawayZone: 'ZONE-A1 (Primary Racks)',
      discrepancyNotes: 'Verified lot seal',
    });

    const updatedPo = next.purchaseOrders.find((p) => p.id === po.id);
    expect(updatedPo?.status).toBe('Partial');
    expect(updatedPo?.linkedReceipts?.length).toBe(1);
    expect(updatedPo?.linkedReceipts?.[0].unitsAccepted).toBe(20);
    expect(next.items.find((i) => i.id === firstLine.itemId)?.stockByBranch[po.branchId]).toBe(
      initialQty + 20,
    );

    next = workspaceReducer(next, {
      type: 'FLAG_PO_DISCREPANCY',
      poId: po.id,
      reason: 'Water damage on carton 4',
    });
    expect(next.purchaseOrders.find((p) => p.id === po.id)?.status).toBe('QA Hold');

    next = workspaceReducer(next, { type: 'AUTO_FILL_SHIFT_GAPS', branchId: 'ALL' });
    expect(next.shifts.some((s) => s.status === 'Open')).toBe(false);

    next = workspaceReducer(next, { type: 'PUBLISH_ROSTER', branchId: 'ALL' });
    expect(next.shifts.some((s) => s.status === 'Pending')).toBe(false);

    next = workspaceReducer(next, {
      type: 'RUN_VALUATION_SNAPSHOT',
      timestamp: 'Dec 13, 2026 at 09:00:00',
    });
    expect(next.settings.lastValuationSnapshotAt).toBe('Dec 13, 2026 at 09:00:00');

    next = workspaceReducer(next, {
      type: 'UPDATE_SETTINGS',
      settings: { stockMovementsFrozen: true },
    });
    const stockBeforeFreeze =
      next.items.find((i) => i.id === firstLine.itemId)?.stockByBranch[po.branchId] ?? 0;
    next = workspaceReducer(next, {
      type: 'ADJUST_STOCK',
      itemId: firstLine.itemId,
      branchId: po.branchId,
      delta: 50,
      reason: 'Should be blocked',
    });
    expect(next.items.find((i) => i.id === firstLine.itemId)?.stockByBranch[po.branchId]).toBe(
      stockBeforeFreeze,
    );
    expect(next.auditLog[0].action).toBe('STOCK_FREEZE_BLOCK');
  });

  it('supports adding/deleting subtasks, deleting tasks, customizing shift windows, and deleting shifts', () => {
    const targetTask = SEED_WORKSPACE_STATE.tasks[0];
    const initialSubCount = targetTask.subtasks.length;

    let next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'ADD_SUBTASK',
      taskId: targetTask.id,
      subtask: {
        id: 'SUB-NEW',
        title: 'Verify barcode scanner battery',
        assigneeName: 'Alex Morgan',
        dueDate: 'Dec 15, 2026',
        completed: true,
      },
    });
    const updatedAfterAdd = next.tasks.find((t) => t.id === targetTask.id);
    expect(updatedAfterAdd?.subtasks).toHaveLength(initialSubCount + 1);

    next = workspaceReducer(next, {
      type: 'DELETE_SUBTASK',
      taskId: targetTask.id,
      subtaskId: 'SUB-NEW',
    });
    expect(next.tasks.find((t) => t.id === targetTask.id)?.subtasks).toHaveLength(initialSubCount);

    next = workspaceReducer(next, {
      type: 'DELETE_TASK',
      taskId: targetTask.id,
    });
    expect(next.tasks.some((t) => t.id === targetTask.id)).toBe(false);
    expect(next.auditLog[0].action).toBe('DELETE_TASK');

    next = workspaceReducer(next, {
      type: 'SET_SHIFT_WINDOWS',
      shiftWindows: [
        { id: 'WIN-EARLY', label: 'Early Prep', startTime: '05:00', endTime: '13:00' },
        { id: 'WIN-SPLIT', label: 'Peak Split', startTime: '11:00', endTime: '19:30' },
      ],
    });
    expect(next.shiftWindows).toHaveLength(2);
    expect(next.shiftWindows?.[0].label).toBe('Early Prep');

    const targetShift = next.shifts[0];
    next = workspaceReducer(next, {
      type: 'DELETE_SHIFT',
      shiftId: targetShift.id,
    });
    expect(next.shifts.some((s) => s.id === targetShift.id)).toBe(false);
    expect(next.auditLog[0].action).toBe('DELETE_SHIFT');
  });
});
