import { describe, expect, it } from 'vitest';
import type { Branch } from '@/types/erp';
import {
  calculateOrderTotals,
  formatCurrency,
  formatCurrencyCodeLabel,
  normalizeSupportedCurrency,
  SUPPORTED_CURRENCY_OPTIONS,
} from './erp-logic';
import { INITIAL_WORKSPACE_STATE, workspaceReducer } from './store';

const sampleBranch: Branch = {
  id: 'loc_1',
  code: 'NYC-01',
  name: 'Newark Flagship',
  type: 'Hub',
  city: 'Newark',
  state: 'NJ',
  address: '100 Harbor Blvd',
  managerId: 'stf_1',
  capacityUsed: 400,
  capacityTotal: 1000,
  status: 'Operational',
  zones: [],
};

describe('workspaceReducer session & UI state', () => {
  it('sets active branch, syncs branch list, and preserves branches across workspace reset', () => {
    let next = workspaceReducer(INITIAL_WORKSPACE_STATE, {
      type: 'SET_BRANCHES',
      branches: [sampleBranch],
    });
    expect(next.branches).toHaveLength(1);
    expect(next.branches[0].code).toBe('NYC-01');

    next = workspaceReducer(next, {
      type: 'SET_BRANCH',
      branchId: 'loc_1',
    });
    expect(next.activeBranchId).toBe('loc_1');

    next = workspaceReducer(next, {
      type: 'RESET_WORKSPACE',
    });
    expect(next.activeBranchId).toBe('ALL');
    expect(next.branches).toHaveLength(1);
  });

  it('updates organization settings, captures valuation snapshot, and hydrates partial state', () => {
    let next = workspaceReducer(INITIAL_WORKSPACE_STATE, {
      type: 'UPDATE_SETTINGS',
      settings: {
        currency: 'EUR',
        valuationMethod: 'Weighted Average',
        stockMovementsFrozen: true,
      },
    });
    expect(next.settings.currency).toBe('EUR');
    expect(next.settings.valuationMethod).toBe('Weighted Average');
    expect(next.settings.stockMovementsFrozen).toBe(true);

    next = workspaceReducer(next, {
      type: 'RUN_VALUATION_SNAPSHOT',
      timestamp: '2026-12-18 at 10:00:00',
    });
    expect(next.settings.lastValuationSnapshotAt).toBe('2026-12-18 at 10:00:00');

    next = workspaceReducer(next, {
      type: 'HYDRATE_STATE',
      state: {
        activeBranchId: 'loc_1',
        settings: {
          ...next.settings,
          taxRatePct: 9.5,
        },
      },
    });
    expect(next.activeBranchId).toBe('loc_1');
    expect(next.settings.taxRatePct).toBe(9.5);
    expect(next.settings.currency).toBe('EUR');
  });

  it('computes order totals with discounts, tax, and shipping accurately', () => {
    const totals = calculateOrderTotals(
      [
        {
          itemId: 'itm_1',
          sku: 'MER-CRW-BLK',
          name: 'Merino Crewneck',
          quantity: 10,
          unitPrice: 100,
        },
      ],
      185,
      0.08,
      50,
    );
    expect(totals).toEqual({ subtotal: 1000, tax: 76, total: 1211 });
  });

  it('supports KES/Ksh currency normalization, labels, options, and formatting', () => {
    expect(
      SUPPORTED_CURRENCY_OPTIONS.some((o) => o.value === 'KES' && o.label === 'KES (Ksh)'),
    ).toBe(true);
    expect(normalizeSupportedCurrency('kes')).toBe('KES');
    expect(normalizeSupportedCurrency('EUR')).toBe('EUR');
    expect(normalizeSupportedCurrency('XYZ')).toBe('USD');
    expect(formatCurrencyCodeLabel('KES')).toBe('Ksh');
    expect(formatCurrencyCodeLabel('USD')).toBe('USD');
    expect(formatCurrency(1250.5, 'KES')).toContain('Ksh');
    expect(formatCurrency(1250.5, 'KES')).toContain('1,250.5');

    const next = workspaceReducer(INITIAL_WORKSPACE_STATE, {
      type: 'UPDATE_SETTINGS',
      settings: { currency: 'KES' },
    });
    expect(next.settings.currency).toBe('KES');
  });
});
