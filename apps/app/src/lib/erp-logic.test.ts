import { describe, expect, it } from 'vitest';
import {
  calculateItemMarginPct,
  calculateOrderTotals,
  filterErpTasks,
  formatShiftWindowLabel,
  getItemStock,
  getStockHealth,
  groupShiftCoverageByHour,
  parseShiftTimes,
  resolveTaskDateSpan,
} from '@/lib/erp-logic';
import { resolveTheme } from '@/lib/theme';
import { computeValuationForBranch } from '@/lib/workspace-api';
import type { Branch, CatalogItem, ErpTask } from '@/types/erp';

const sampleBranches: Branch[] = [
  {
    id: 'loc_1',
    code: 'EWR-01',
    name: 'Newark Hub',
    type: 'Hub',
    city: 'Newark',
    state: 'NJ',
    address: '10 Port Rd',
    managerId: 'stf_1',
    capacityUsed: 300,
    capacityTotal: 1000,
    status: 'Operational',
    zones: [],
  },
  {
    id: 'loc_2',
    code: 'CHI-02',
    name: 'Chicago Hub',
    type: 'Hub',
    city: 'Chicago',
    state: 'IL',
    address: '200 West Loop',
    managerId: 'stf_2',
    capacityUsed: 200,
    capacityTotal: 800,
    status: 'Operational',
    zones: [],
  },
];

const sampleItems: CatalogItem[] = [
  {
    id: 'itm_1',
    sku: 'MER-CRW-BLK',
    name: 'Merino Crewneck',
    type: 'physical',
    category: 'Apparel',
    unit: 'unit',
    costBasis: 58,
    unitPrice: 145,
    reorderPoint: 50,
    leadTimeDays: 7,
    supplierId: 'sup_1',
    status: 'Active',
    description: 'Fine merino knit',
    stockByBranch: { loc_1: 340, loc_2: 424 },
    variants: [],
    pricingTiers: [],
  },
  {
    id: 'itm_2',
    sku: 'SRV-CUSTOM',
    name: 'Tailoring Service',
    type: 'service',
    category: 'Services',
    unit: 'service',
    costBasis: 10,
    unitPrice: 50,
    reorderPoint: 0,
    leadTimeDays: 1,
    supplierId: '',
    status: 'Active',
    description: 'Hemming service',
    stockByBranch: {},
    variants: [],
    pricingTiers: [],
  },
];

const sampleTasks: ErpTask[] = [
  {
    id: 'TSK-301',
    title: 'Inspect Inbound Merino Lot',
    description: 'Verify seal and dye lot consistency.',
    project: 'Q4 Logistics',
    sectionLabel: 'AUDIT',
    priority: 'High',
    status: 'Overdue',
    startDate: '2026-12-10',
    dueDate: '2026-12-15',
    createdAt: '2026-12-09',
    progress: 33,
    assigneeIds: ['stf_1'],
    branchId: 'loc_1',
    attachments: [],
    subtasks: [],
    comments: [],
  },
  {
    id: 'TSK-302',
    title: 'Cycle Count Chicago Rack B',
    description: 'Confirm pallet counts.',
    project: 'Warehouse Ops',
    sectionLabel: 'AUDIT',
    priority: 'Low',
    status: 'To Do',
    dueDate: '2026-12-18',
    createdAt: '2026-12-10',
    progress: 0,
    assigneeIds: ['stf_2'],
    branchId: 'loc_2',
    attachments: [],
    subtasks: [],
    comments: [],
  },
];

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
    expect(getItemStock(sampleItems[0], 'loc_1')).toBe(340);
    expect(getItemStock(sampleItems[0], 'ALL')).toBe(764);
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
      [{ itemId: 'itm_1', sku: 'MER-CRW-BLK', name: 'Crewneck', quantity: 2, unitPrice: 100 }],
      25,
      0.08,
    );
    expect(totals).toEqual({ subtotal: 200, tax: 16, total: 241 });
  });

  it('calculates branch valuation summary and filters tasks cleanly', () => {
    const summary = computeValuationForBranch(sampleItems, sampleBranches, 'ALL');
    expect(summary.totalUnits).toBe(764);
    expect(summary.totalCostValue).toBe(764 * 58);
    expect(summary.totalRetailValue).toBe(764 * 145);
    expect(summary.branchBreakdown).toHaveLength(2);

    const overdue = filterErpTasks(sampleTasks, {
      branchId: 'ALL',
      status: 'Overdue',
    });
    expect(overdue).toHaveLength(1);
    expect(overdue[0].id).toBe('TSK-301');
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
        staffId: 'stf_1',
        branchId: 'loc_1',
        dayOfWeek: 'Mon',
        shiftWindow: 'Morning (06:00–14:00)',
        zone: 'Zone A1',
        status: 'Confirmed',
      },
      {
        id: 'SHF-B',
        staffId: 'stf_2',
        branchId: 'loc_1',
        dayOfWeek: 'Mon',
        shiftWindow: 'Night (22:00–06:00)',
        zone: 'Zone B1',
        status: 'Confirmed',
      },
      {
        id: 'SHF-C',
        staffId: 'stf_3',
        branchId: 'loc_1',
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
      ...sampleTasks[0],
      startDate: '2026-12-10',
      dueDate: '2026-12-15',
    });
    expect(explicit).toEqual({ startIso: '2026-12-10', endIso: '2026-12-15' });

    const inverted = resolveTaskDateSpan({
      ...sampleTasks[0],
      startDate: '2026-12-19',
      dueDate: '2026-12-15',
    });
    expect(inverted).toEqual({ startIso: '2026-12-15', endIso: '2026-12-15' });

    const derived = resolveTaskDateSpan({
      ...sampleTasks[0],
      startDate: undefined,
      dueDate: '2026-12-15',
    });
    expect(derived).toEqual({ startIso: '2026-12-13', endIso: '2026-12-15' });
  });
});
