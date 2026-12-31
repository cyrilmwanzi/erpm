import type {
  CatalogItem,
  ErpTask,
  OrderLineItem,
  ScaceWorkspaceState,
  ShiftAssignment,
  SupportedCurrency,
  TaskPriority,
  TaskStatus,
} from '@/types/erp';

export type StockHealth = 'In Stock' | 'Low Stock' | 'Out of Stock';

export function getItemStock(item: CatalogItem, branchId: string): number {
  if (item.type === 'service') {
    return branchId === 'ALL' ? 999 : (item.stockByBranch[branchId] ?? 999);
  }
  if (branchId === 'ALL') {
    return Object.values(item.stockByBranch).reduce((sum, qty) => sum + qty, 0);
  }
  return item.stockByBranch[branchId] ?? 0;
}

export function getStockHealth(qty: number, reorderPoint: number, isService = false): StockHealth {
  if (isService) {
    return 'In Stock';
  }
  if (qty <= 0) {
    return 'Out of Stock';
  }
  if (qty <= reorderPoint) {
    return 'Low Stock';
  }
  return 'In Stock';
}

export function calculateItemMarginPct(costBasis: number, unitPrice: number): number {
  if (unitPrice <= 0) {
    return 0;
  }
  return Number((((unitPrice - costBasis) / unitPrice) * 100).toFixed(1));
}

export function calculateOrderTotals(
  items: OrderLineItem[],
  shippingFee: number,
  taxRate: number,
  discountAmount = 0,
): { subtotal: number; tax: number; total: number } {
  const subtotal = items.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const discount = Math.min(subtotal, Math.max(0, discountAmount));
  const taxable = Math.max(0, subtotal - discount);
  const tax = Number((taxable * taxRate).toFixed(2));
  const total = Number((taxable + tax + shippingFee).toFixed(2));
  return { subtotal, tax, total };
}

export function calculateValuationSummary(state: ScaceWorkspaceState, branchId: string) {
  const physicalItems = state.items.filter((item) => item.type !== 'service');
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let totalUnits = 0;
  let healthyCount = 0;
  let lowStockCount = 0;
  let stockoutCount = 0;

  for (const item of physicalItems) {
    const qty = getItemStock(item, branchId);
    totalUnits += qty;
    totalCostValue += qty * item.costBasis;
    totalRetailValue += qty * item.unitPrice;
    const threshold = branchId === 'ALL' ? item.reorderPoint * 2 : item.reorderPoint;
    const health = getStockHealth(qty, threshold);
    if (health === 'In Stock') healthyCount += 1;
    else if (health === 'Low Stock') lowStockCount += 1;
    else stockoutCount += 1;
  }

  const weightedMarginPct =
    totalRetailValue > 0
      ? Number((((totalRetailValue - totalCostValue) / totalRetailValue) * 100).toFixed(1))
      : 0;

  const branchBreakdown = state.branches.map((branch) => {
    const branchValue = physicalItems.reduce(
      (sum, item) => sum + (item.stockByBranch[branch.id] ?? 0) * item.costBasis,
      0,
    );
    return {
      branch,
      value: branchValue,
      sharePct: totalCostValue > 0 ? Number(((branchValue / totalCostValue) * 100).toFixed(1)) : 0,
    };
  });

  return {
    totalCostValue,
    totalRetailValue,
    totalUnits,
    weightedMarginPct,
    healthyCount,
    lowStockCount,
    stockoutCount,
    branchBreakdown,
  };
}

export function filterErpTasks<T extends ErpTask>(
  tasks: T[],
  filters: {
    branchId: string;
    query?: string;
    status?: TaskStatus | 'All';
    priority?: TaskPriority | 'All';
    assigneeId?: string | 'All';
  },
): T[] {
  const q = (filters.query ?? '').trim().toLowerCase();
  return tasks.filter((task) => {
    if (filters.branchId !== 'ALL' && task.branchId !== filters.branchId) {
      return false;
    }
    if (filters.status && filters.status !== 'All' && task.status !== filters.status) {
      return false;
    }
    if (filters.priority && filters.priority !== 'All' && task.priority !== filters.priority) {
      return false;
    }
    if (
      filters.assigneeId &&
      filters.assigneeId !== 'All' &&
      !task.assigneeIds.includes(filters.assigneeId)
    ) {
      return false;
    }
    if (q) {
      const hay =
        `${task.id} ${task.title} ${task.project} ${task.sectionLabel} ${task.linkedEntity ?? ''}`.toLowerCase();
      if (!hay.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

function parseClockMinutes(clock: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

export function formatShiftWindowLabel(label: string, startTime: string, endTime: string): string {
  const cleanLabel = label.trim() || 'Custom';
  return `${cleanLabel} (${startTime}–${endTime})`;
}

export function parseShiftTimes(
  shiftWindow: string,
  explicitStart?: string,
  explicitEnd?: string,
): {
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  durationHours: number;
  isOvernight: boolean;
} {
  let start = explicitStart;
  let end = explicitEnd;

  if (!start || !end) {
    const match = /(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})/.exec(shiftWindow);
    if (match) {
      start = start ?? match[1];
      end = end ?? match[2];
    }
  }

  const startTime = start && parseClockMinutes(start) !== null ? start : '06:00';
  const endTime = end && parseClockMinutes(end) !== null ? end : '14:00';

  const startMinutes = parseClockMinutes(startTime) ?? 360;
  const rawEndMinutes = parseClockMinutes(endTime) ?? 840;
  const isOvernight = rawEndMinutes <= startMinutes;
  const endMinutes = isOvernight ? rawEndMinutes + 24 * 60 : rawEndMinutes;
  const durationHours = Number(((endMinutes - startMinutes) / 60).toFixed(1));

  return {
    startTime,
    endTime,
    startMinutes,
    endMinutes,
    durationHours,
    isOvernight,
  };
}

export function groupShiftCoverageByHour(shifts: ShiftAssignment[]): number[] {
  const hourly = Array.from({ length: 24 }, () => 0);
  for (const shift of shifts) {
    if (shift.status === 'Leave') continue;
    const { startMinutes, endMinutes } = parseShiftTimes(
      shift.shiftWindow,
      shift.startTime,
      shift.endTime,
    );
    for (let h = 0; h < 24; h++) {
      const slotStart = h * 60;
      const slotEnd = (h + 1) * 60;
      const overlapsToday = startMinutes < slotEnd && endMinutes > slotStart;
      const overlapsNextDayWrap =
        endMinutes > 24 * 60 &&
        startMinutes < slotEnd + 24 * 60 &&
        endMinutes > slotStart + 24 * 60;
      if (overlapsToday || overlapsNextDayWrap) {
        hourly[h] += 1;
      }
    }
  }
  return hourly;
}

export function resolveTaskDateSpan(task: ErpTask): { startIso: string; endIso: string } {
  const endIso = /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate) ? task.dueDate : '2026-12-13';
  if (task.startDate && /^\d{4}-\d{2}-\d{2}$/.test(task.startDate)) {
    return task.startDate <= endIso
      ? { startIso: task.startDate, endIso }
      : { startIso: endIso, endIso };
  }
  const endParts = endIso.split('-').map(Number);
  const endDate = new Date(endParts[0], endParts[1] - 1, endParts[2]);
  endDate.setDate(endDate.getDate() - 2);
  const y = endDate.getFullYear();
  const m = String(endDate.getMonth() + 1).padStart(2, '0');
  const d = String(endDate.getDate()).padStart(2, '0');
  return { startIso: `${y}-${m}-${d}`, endIso };
}

export const SUPPORTED_CURRENCY_OPTIONS: ReadonlyArray<{
  value: SupportedCurrency;
  label: string;
  symbol: string;
}> = [
  { value: 'USD', label: 'USD ($)', symbol: '$' },
  { value: 'EUR', label: 'EUR (€)', symbol: '€' },
  { value: 'GBP', label: 'GBP (£)', symbol: '£' },
  { value: 'KES', label: 'KES (Ksh)', symbol: 'Ksh' },
];

export function normalizeSupportedCurrency(currency?: string | null): SupportedCurrency {
  const code = currency?.trim().toUpperCase();
  if (code === 'EUR' || code === 'GBP' || code === 'KES' || code === 'USD') {
    return code;
  }
  return 'USD';
}

export function formatCurrencyCodeLabel(currency?: string | null): string {
  const code = currency?.trim().toUpperCase();
  if (!code) return 'USD';
  return code === 'KES' ? 'Ksh' : code;
}

export function formatCurrency(amount: number, currency = 'USD'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const safeCode = currency && /^[A-Z]{3}$/i.test(currency) ? currency.toUpperCase() : 'USD';
  const locale = safeCode === 'KES' ? 'en-KE' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: safeCode,
      maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    }).format(safeAmount);
  }
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  if (typeof window === 'undefined') {
    return;
  }
  const escapeCsvCell = (val: string | number) => `"${String(val).replaceAll('"', '""')}"`;
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
