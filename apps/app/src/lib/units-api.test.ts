import { describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '@/lib/auth';
import {
  centsToMajorInput,
  convertQuantity,
  createRepackOrder,
  formatDecimalQty,
  listUnits,
  majorInputToCents,
} from '@/lib/units-api';

const mockSession = {
  user: { id: 'usr_1', email: 'ops@scace.io', name: 'Ops Manager', role: 'admin' },
  tokens: {
    accessToken: 'tok_test',
    expiresAt: Date.now() + 60_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_1', name: 'Scace Test', slug: 'scace-test' },
  organizations: [{ id: 'org_1', name: 'Scace Test', slug: 'scace-test' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
} as AuthSession;

const mockSdk = {
  units: {
    listUnits: vi.fn().mockResolvedValue({
      units: [
        {
          id: 'u_kg',
          code: 'KG',
          name: 'Kilogram',
          symbol: 'kg',
          dimension: 'WEIGHT',
          allowDecimals: true,
          decimalPlaces: 3,
          isBaseForDimension: false,
          isSystem: true,
          isActive: true,
          notes: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    }),
    convertQuantity: vi.fn().mockResolvedValue({
      inputQuantity: 1.5,
      inputQuantityDecimal: '1.5',
      factor: 1000,
      factorDecimal: '1000',
      resultQuantity: 1500,
      resultQuantityDecimal: '1500',
      exactResultDecimal: '1500',
      isExact: true,
    }),
  },
  repackOrders: {
    createRepackOrder: vi.fn().mockResolvedValue({
      repackOrder: {
        id: 'rp_1',
        repackNumber: 'RP-0001',
        status: 'POSTED',
      },
    }),
  },
};

vi.mock('@/lib/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth')>();
  return {
    ...actual,
    createAuthenticatedScaceClient: () => mockSdk,
  };
});

describe('units-api helpers & SDK wrappers', () => {
  it('formats fractional decimal quantities cleanly', () => {
    expect(formatDecimalQty('1.5000')).toBe('1.5');
    expect(formatDecimalQty('12.0000')).toBe('12');
    expect(formatDecimalQty(0.25)).toBe('0.25');
    expect(formatDecimalQty(null)).toBe('0');
  });

  it('converts major currency inputs to cents safely', () => {
    expect(centsToMajorInput(1250)).toBe('12.50');
    expect(centsToMajorInput(2000)).toBe('20');
    expect(centsToMajorInput(null)).toBe('');
    expect(majorInputToCents('12.50')).toBe(1250);
    expect(majorInputToCents('')).toBeNull();
    expect(majorInputToCents('-5')).toBeNull();
  });

  it('delegates listUnits, convertQuantity, and createRepackOrder to SDK', async () => {
    const units = await listUnits(mockSession, { dimension: 'WEIGHT' });
    expect(units).toHaveLength(1);
    expect(mockSdk.units.listUnits).toHaveBeenCalledWith({ dimension: 'WEIGHT' });

    const conv = await convertQuantity(mockSession, {
      quantity: '1.5',
      fromUnitCode: 'KG',
      toUnitCode: 'G',
    });
    expect(conv.resultQuantityDecimal).toBe('1500');

    const created = await createRepackOrder(mockSession, {
      locationId: 'loc_1',
      sourceItemId: 'itm_1',
      sourceQty: '1',
      lines: [{ targetItemId: 'itm_2', actualQty: '12' }],
    });
    expect(created.repackNumber).toBe('RP-0001');
  });
});
