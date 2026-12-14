import { describe, expect, it } from 'vitest';
import { SEED_WORKSPACE_STATE } from '@/data/seed';
import {
  calculateItemMarginPct,
  calculateOrderTotals,
  calculateValuationSummary,
  filterErpTasks,
  formatShiftWindowLabel,
  getItemStock,
  getStockHealth,
  groupShiftCoverageByHour,
  parseShiftTimes,
  resolveTaskDateSpan,
} from '@/lib/erp-logic';
import { workspaceReducer } from '@/lib/store';
import { resolveTheme } from '@/lib/theme';

describe('Scace theme resolution', () => {
  it('follows system preference when configured to system', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('respects explicit Linear dark and Scace light overrides', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });
});

describe('Scace ERP domain calculations', () => {
  it('computes item stock across all branches and single branch', () => {
    const merino = SEED_WORKSPACE_STATE.items[0];
    expect(getItemStock(merino, 'BR-EWR-01')).toBe(340);
    expect(getItemStock(merino, 'ALL')).toBe(764);
  });

  it('evaluates stock health thresholds accurately', () => {
    expect(getStockHealth(0, 20)).toBe('Out of Stock');
    expect(getStockHealth(15, 20)).toBe('Low Stock');
    expect(getStockHealth(45, 20)).toBe('In Stock');
    expect(getStockHealth(0, 0, true)).toBe('In Stock');
  });

  it('computes order totals and gross margin percentage', () => {
    expect(calculateItemMarginPct(58, 145)).toBe(60);
    const totals = calculateOrderTotals(
      [{ itemId: 'ITM-4082', sku: 'MER-CRW-BLK', name: 'Crewneck', quantity: 2, unitPrice: 100 }],
      25,
      0.08,
    );
    expect(totals).toEqual({ subtotal: 200, tax: 16, total: 241 });
  });

  it('calculates branch valuation summary and filters tasks cleanly', () => {
    const summary = calculateValuationSummary(SEED_WORKSPACE_STATE, 'ALL');
    expect(summary.totalCostValue).toBeGreaterThan(0);
    expect(summary.branchBreakdown).toHaveLength(SEED_WORKSPACE_STATE.branches.length);

    const overdue = filterErpTasks(SEED_WORKSPACE_STATE.tasks, {
      branchId: 'ALL',
      status: 'Overdue',
    });
    expect(overdue.length).toBeGreaterThan(0);
    expect(overdue.every((t) => t.status === 'Overdue')).toBe(true);
  });

  it('parses standard, custom, and overnight shift windows and computes hourly headcount', () => {
    expect(formatShiftWindowLabel('Peak Dock', '07:30', '16:00')).toBe('Peak Dock (07:30–16:00)');

    const morning = parseShiftTimes('Morning (06:00–14:00)');
    expect(morning).toMatchObject({
      startTime: '06:00',
      endTime: '14:00',
      durationHours: 8,
      isOvernight: false,
    });

    const night = parseShiftTimes('Night (22:00–06:00)');
    expect(night).toMatchObject({
      startTime: '22:00',
      endTime: '06:00',
      durationHours: 8,
      isOvernight: true,
    });

    const custom = parseShiftTimes('Custom Prep', '09:30', '15:00');
    expect(custom.durationHours).toBe(5.5);

    const coverage = groupShiftCoverageByHour([
      {
        id: 'SHF-A',
        staffId: 'STF-001',
        branchId: 'BR-EWR-01',
        dayOfWeek: 'Mon',
        shiftWindow: 'Morning (06:00–14:00)',
        zone: 'Zone A1',
        status: 'Confirmed',
      },
      {
        id: 'SHF-B',
        staffId: 'STF-002',
        branchId: 'BR-EWR-01',
        dayOfWeek: 'Mon',
        shiftWindow: 'Night (22:00–06:00)',
        zone: 'Zone B1',
        status: 'Confirmed',
      },
      {
        id: 'SHF-C',
        staffId: 'STF-003',
        branchId: 'BR-EWR-01',
        dayOfWeek: 'Mon',
        shiftWindow: 'Morning (06:00–14:00)',
        zone: 'Zone C1',
        status: 'Leave',
      },
    ]);
    expect(coverage[6]).toBe(1);
    expect(coverage[13]).toBe(1);
    expect(coverage[23]).toBe(1);
    expect(coverage[3]).toBe(1);
    expect(coverage[15]).toBe(0);
  });

  it('resolves task start/end date spans with fallback and clamping', () => {
    const explicit = resolveTaskDateSpan({
      ...SEED_WORKSPACE_STATE.tasks[0],
      startDate: '2026-12-10',
      dueDate: '2026-12-15',
    });
    expect(explicit).toEqual({ startIso: '2026-12-10', endIso: '2026-12-15' });

    const inverted = resolveTaskDateSpan({
      ...SEED_WORKSPACE_STATE.tasks[0],
      startDate: '2026-12-19',
      dueDate: '2026-12-15',
    });
    expect(inverted).toEqual({ startIso: '2026-12-15', endIso: '2026-12-15' });

    const derived = resolveTaskDateSpan({
      ...SEED_WORKSPACE_STATE.tasks[0],
      startDate: undefined,
      dueDate: '2026-12-15',
    });
    expect(derived).toEqual({ startIso: '2026-12-13', endIso: '2026-12-15' });
  });
});

describe('Scace workspace reducer mutations', () => {
  it('adjusts branch inventory and writes an audit entry', () => {
    const next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'ADJUST_STOCK',
      itemId: 'ITM-4082',
      branchId: 'BR-EWR-01',
      delta: -40,
      reason: 'Damaged cartons',
    });
    expect(next.items[0].stockByBranch['BR-EWR-01']).toBe(300);
    expect(next.auditLog[0].action).toBe('ADJUST_STOCK');
  });

  it('updates origin and destination stock across transfer dispatch and completion', () => {
    const draft = SEED_WORKSPACE_STATE.transfers.find((t) => t.id === 'TRF-2047');
    expect(draft?.status).toBe('Draft');

    const inTransit = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'ADVANCE_TRANSFER',
      transferId: 'TRF-2047',
      nextStatus: 'In Transit',
    });
    const bootAfterDispatch = inTransit.items.find((i) => i.id === 'ITM-4152');
    expect(bootAfterDispatch?.stockByBranch['BR-CHI-02']).toBe(40);

    const completed = workspaceReducer(inTransit, {
      type: 'ADVANCE_TRANSFER',
      transferId: 'TRF-2047',
      nextStatus: 'Completed',
    });
    const bootAfterReceive = completed.items.find((i) => i.id === 'ITM-4152');
    expect(bootAfterReceive?.stockByBranch['BR-DEN-07']).toBe(42);
  });

  it('receives purchase order quantities directly into branch stock', () => {
    const next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'RECEIVE_PO',
      poId: 'PO-8841',
      quantities: { 'ITM-4082': 180, 'ITM-4095': 60 },
    });
    const po = next.purchaseOrders.find((p) => p.id === 'PO-8841');
    expect(po?.status).toBe('Received');
    const merino = next.items.find((i) => i.id === 'ITM-4082');
    expect(merino?.stockByBranch['BR-EWR-01']).toBe(520);
  });

  it('recomputes task progress when toggling subtasks', () => {
    const next = workspaceReducer(SEED_WORKSPACE_STATE, {
      type: 'TOGGLE_SUBTASK',
      taskId: 'TSK-301',
      subtaskId: 'SUB-2',
    });
    const task = next.tasks.find((t) => t.id === 'TSK-301');
    expect(task?.progress).toBe(67);
  });
});
