import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Package,
  ReceiptText,
  ScanBarcode,
  ScrollText,
  SlidersHorizontal,
  Truck,
  Users,
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { PosScreen, ShiftSession } from '@/src/types/pos';

interface SidebarRailProps {
  activeScreen: PosScreen;
  onNavigate: (screen: PosScreen) => void;
  onLockTerminal: () => void;
  shift: ShiftSession;
  heldCount: number;
  pendingDeliveriesCount?: number;
}

const CASHIER_AVATAR = '/src/assets/images/cashier_portrait_1795789234003.jpg';

export function SidebarRail({
  activeScreen,
  onNavigate,
  onLockTerminal,
  shift,
  heldCount,
  pendingDeliveriesCount = 0,
}: SidebarRailProps) {
  const [expanded, setExpanded] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const navItems: Array<{
    id: PosScreen;
    label: string;
    icon: typeof ScanBarcode;
    badge?: number;
    matches?: PosScreen[];
  }> = [
    { id: 'sales', label: 'Sales Register', icon: ScanBarcode },
    {
      id: 'receipts',
      label: 'Receipts & Orders',
      icon: ReceiptText,
      badge: heldCount,
      matches: ['receipts', 'held-orders'],
    },
    {
      id: 'branch-stock',
      label: 'Branch Stock',
      icon: Package,
      matches: ['branch-stock'],
    },
    {
      id: 'deliveries',
      label: 'Deliveries',
      icon: Truck,
      badge: pendingDeliveriesCount,
      matches: ['deliveries', 'stock-receiving'],
    },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'receipt-customization', label: 'Receipt Design', icon: ScrollText },
    { id: 'settings', label: 'Register Settings', icon: SlidersHorizontal },
  ];

  return (
    <aside
      className={cn(
        'shrink-0 bg-surface-low border-r border-border h-screen overflow-hidden flex flex-col justify-between py-4 transition-[width] duration-150 select-none',
        expanded ? 'w-[216px] px-3' : 'w-[68px] items-center px-2',
      )}
    >
      <div className={cn('flex flex-col gap-4 w-full', !expanded && 'items-center')}>
        <button
          type="button"
          onClick={() => onNavigate('sales')}
          title="Scace POS"
          className={cn(
            'flex items-center gap-2.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
            expanded ? 'px-1.5 py-1' : 'justify-center',
          )}
        >
          <div className="w-9 h-9 rounded bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M4 7l8-4 8 4-8 4-8-4z" />
              <path d="M4 12l8 4 8-4" />
              <path d="M4 17l8 4 8-4" />
            </svg>
          </div>
          {expanded && (
            <div className="text-left min-w-0">
              <p className="text-sm font-semibold text-foreground leading-tight truncate">Scace POS</p>
              <p className="text-[11px] text-muted-foreground truncate">{shift.registerName}</p>
            </div>
          )}
        </button>

        <nav aria-label="POS Navigation" className={cn('flex flex-col gap-1.5 w-full', !expanded && 'items-center')}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.matches
              ? item.matches.includes(activeScreen)
              : activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                title={item.label}
                className={cn(
                  'relative h-10 rounded flex items-center transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  expanded ? 'w-full px-2.5 justify-between' : 'w-10 justify-center',
                  isActive
                    ? 'bg-card border border-border text-primary font-medium'
                    : 'text-muted-foreground hover:bg-surface-container hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  {expanded && <span className="text-xs truncate whitespace-nowrap">{item.label}</span>}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={cn(
                      'font-mono-tabular text-[10px] font-medium',
                      expanded
                        ? 'text-foreground'
                        : 'absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary text-transparent overflow-hidden',
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className={cn('flex flex-col gap-3 pt-3 border-t border-border w-full', !expanded && 'items-center')}>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          className={cn(
            'h-9 rounded border border-border bg-card text-muted-foreground hover:border-primary hover:text-foreground flex items-center cursor-pointer',
            expanded ? 'w-full px-2.5 justify-between' : 'w-9 justify-center',
          )}
        >
          {expanded && <span className="text-xs font-medium whitespace-nowrap">Collapse Rail</span>}
          {expanded ? (
            <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
        </button>

        <div className={cn('flex items-center gap-2.5', expanded ? 'w-full px-1 justify-between' : 'flex-col')}>
          <div className="flex items-center gap-2 min-w-0">
            {!avatarFailed ? (
              <img
                src={CASHIER_AVATAR}
                alt={shift.cashierName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-8 h-8 rounded-full object-cover border border-border shrink-0"
                title={`${shift.cashierName} · Cashier`}
              />
            ) : (
              <div
                title={`${shift.cashierName} · Cashier`}
                className="w-8 h-8 rounded-full bg-primary text-primary-foreground text-xs font-semibold flex items-center justify-center shrink-0"
              >
                {shift.cashierName
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)}
              </div>
            )}
            {expanded && (
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground truncate">{shift.cashierName}</p>
                <p className="text-[11px] text-muted-foreground truncate">Cashier</p>
              </div>
            )}
          </div>
          {expanded && (
            <button
              type="button"
              onClick={onLockTerminal}
              title="Lock Terminal"
              aria-label="Lock Terminal"
              className="p-1.5 rounded border border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
