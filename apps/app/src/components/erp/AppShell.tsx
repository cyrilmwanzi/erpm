import { Button } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@scace/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@scace/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@scace/ui/sheet';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  Building2,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  FolderTree,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Minus,
  Monitor,
  Moon,
  Package,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ReceiptText,
  Ruler,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Tag,
  Truck,
  Users,
  Workflow,
} from 'lucide-react';
import * as React from 'react';
import { CommandSearchDialog } from '@/components/erp/CommandSearchDialog';
import {
  fetchInAppNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type StaffNotificationDto,
} from '@/lib/alerts-replenishment-api';
import { isSessionAuthenticated, prioritizeActiveOrganization } from '@/lib/auth';
import { useAuth } from '@/lib/auth-context';
import { fetchPendingMcpDraftCount } from '@/lib/mcp-api';
import { hasErpPermission, type OrgPermissionRequirement } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { type ThemePreference, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { type AppShellLiveMetrics, fetchAppShellLiveMetrics } from '@/lib/workspace-api';

interface NavLeaf {
  to: string;
  label: string;
  badge?: number;
  requiredPermission?: OrgPermissionRequirement;
  /** Used for child rows in the collapsed rail; expanded child rows are text only. */
  railIcon?: React.ComponentType<{ className?: string }>;
}

/** A top-level sidebar row: either a link, or an expandable parent with children. */
type NavEntry = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
} & (
  | (NavLeaf & { children?: undefined })
  | { children: NavLeaf[]; to?: undefined; badge?: undefined; requiredPermission?: undefined }
);

interface NavSection {
  title: string;
  defaultOpen: boolean;
  items: NavEntry[];
}

function NavBadge({ count }: { count?: number }) {
  if (!count || count <= 0) return null;
  return (
    <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted-foreground">
      {count > 99 ? '99+' : count}
    </span>
  );
}

const rowBase =
  'w-full flex items-center gap-2.5 h-9 px-2 rounded-[8px] border text-[13.5px] transition-colors';
const rowIdle =
  'border-transparent text-muted-foreground hover:bg-surface-hover hover:text-foreground';
const rowActive = 'border-border bg-surface-base text-foreground shadow-xs';

function getBreadcrumb(pathname: string): { section: string; page: string } {
  if (pathname === '/') return { section: 'Overview', page: 'Dashboard Overview' };
  if (pathname.startsWith('/inventory'))
    return { section: 'Operations', page: 'Inventory & Stock' };
  if (pathname.startsWith('/items/new'))
    return { section: 'Catalog', page: 'Create Item / Service' };
  if (pathname.startsWith('/items/')) return { section: 'Catalog', page: 'Item Detail' };
  if (pathname.startsWith('/services/')) return { section: 'Catalog', page: 'Service Detail' };
  if (pathname.startsWith('/items')) return { section: 'Operations', page: 'Items & Services' };
  if (pathname.startsWith('/categories')) return { section: 'Catalog', page: 'Categories' };
  if (pathname.startsWith('/units')) return { section: 'Catalog', page: 'Units & Conversions' };
  if (pathname.startsWith('/repack')) return { section: 'Operations', page: 'Repack & Break-Bulk' };
  if (pathname.startsWith('/orders/new')) return { section: 'Orders', page: 'Create Order' };
  if (pathname.startsWith('/orders/')) return { section: 'Orders', page: 'Order Detail' };
  if (pathname.startsWith('/orders')) return { section: 'Operations', page: 'Orders' };
  if (pathname.startsWith('/invoices/new')) return { section: 'Invoices', page: 'Create Invoice' };
  if (pathname.startsWith('/invoices/')) return { section: 'Invoices', page: 'Invoice Detail' };
  if (pathname.startsWith('/invoices')) return { section: 'Operations', page: 'Invoices' };
  if (pathname.startsWith('/compliance'))
    return { section: 'Accounting', page: 'KRA eTIMS Ledger' };
  if (pathname.startsWith('/manifests/')) return { section: 'Logistics', page: 'Stock Manifest' };
  if (pathname.startsWith('/transfers')) return { section: 'Operations', page: 'Stock Transfers' };
  if (pathname.startsWith('/purchase-orders/new'))
    return { section: 'Procurement', page: 'Create Purchase Order' };
  if (pathname.startsWith('/purchase-orders/'))
    return { section: 'Procurement', page: 'Purchase Order Detail' };
  if (pathname.startsWith('/reception')) return { section: 'Operations', page: 'Goods Reception' };
  if (pathname.startsWith('/suppliers/')) return { section: 'Suppliers', page: 'Supplier Detail' };
  if (pathname.startsWith('/suppliers'))
    return { section: 'Operations', page: 'Suppliers & Vendors' };
  if (pathname.startsWith('/branches/')) return { section: 'Branches', page: 'Branch Detail' };
  if (pathname.startsWith('/branches')) return { section: 'Operations', page: 'Branches & Zones' };
  if (pathname.startsWith('/devices')) return { section: 'Operations', page: 'Devices' };
  if (pathname.startsWith('/workflows'))
    return { section: 'Operations', page: 'Workflows & Automation' };
  if (pathname.startsWith('/staff/')) return { section: 'Workforce', page: 'Staff Profile' };
  if (pathname.startsWith('/staff')) return { section: 'Workforce', page: 'Staff & Roles' };
  if (pathname.startsWith('/shifts')) return { section: 'Workforce', page: 'Shift Coverage' };
  if (pathname.startsWith('/tasks')) return { section: 'Workforce', page: 'Task Management' };
  if (pathname.startsWith('/calendar'))
    return { section: 'Workforce', page: 'Operations Calendar' };
  if (pathname.startsWith('/valuation')) return { section: 'Analytics', page: 'Stock Valuation' };
  if (pathname.startsWith('/audit-log')) return { section: 'Analytics', page: 'Audit Log' };
  if (pathname.startsWith('/mcp-approvals')) return { section: 'System', page: 'MCP Approvals' };
  if (pathname.startsWith('/settings')) return { section: 'System', page: 'Workspace Settings' };
  return { section: 'Scace', page: 'Workspace' };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, dispatch } = useWorkspace();
  const { preference, setPreference } = useTheme();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { session, user, organization, organizations, signOut, switchOrganization } = useAuth();
  const orderedOrganizations = React.useMemo(
    () => prioritizeActiveOrganization(organizations, organization),
    [organizations, organization],
  );

  const displayName = user?.name || user?.email || 'Scace Member';
  const displayRole = user?.role || 'Operator';
  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'SC';

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [helpOpen, setHelpOpen] = React.useState(false);
  // Only explicit user toggles are stored; otherwise open state follows the active route.
  const [openState, setOpenState] = React.useState<Record<string, boolean>>({});
  const [metrics, setMetrics] = React.useState<AppShellLiveMetrics>({
    branches: [],
    openOrdersCount: 0,
    activeTransfersCount: 0,
    pendingReceptionsCount: 0,
    openTasksCount: 0,
    alerts: [],
  });

  React.useEffect(() => {
    let cancelled = false;
    if (!isSessionAuthenticated(session) || !organization?.id) {
      return;
    }
    void fetchAppShellLiveMetrics(session, state.activeBranchId, organization.id)
      .then((res) => {
        if (!cancelled) {
          setMetrics(res);
          if (res.branches.length > 0 && state.branches.length === 0) {
            dispatch({ type: 'SET_BRANCHES', branches: res.branches });
          }
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [session, organization?.id, state.activeBranchId, state.branches.length, dispatch]);

  const [inAppNotifications, setInAppNotifications] = React.useState<StaffNotificationDto[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = React.useState(0);

  const loadNotifications = React.useCallback(async () => {
    if (!session || !isSessionAuthenticated(session)) return;
    try {
      const res = await fetchInAppNotifications(session, { limit: 15 });
      setInAppNotifications(res.items);
      setUnreadNotificationCount(res.unreadCount);
    } catch {
      // Non-fatal in shell chrome
    }
  }, [session]);

  React.useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const [pendingMcpDraftCount, setPendingMcpDraftCount] = React.useState(0);
  const canReadMcp = hasErpPermission(session, { mcp: ['read'] });

  React.useEffect(() => {
    let cancelled = false;
    if (!session || !isSessionAuthenticated(session) || !organization?.id || !canReadMcp) {
      setPendingMcpDraftCount(0);
      return;
    }
    void fetchPendingMcpDraftCount(session, organization.id)
      .then((count) => {
        if (!cancelled) {
          setPendingMcpDraftCount(count);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [session, organization?.id, canReadMcp, pathname]);

  const branches = metrics.branches.length > 0 ? metrics.branches : state.branches;
  const activeBranch = branches.find((b) => b.id === state.activeBranchId);
  const breadcrumb = getBreadcrumb(pathname);
  const alerts = metrics.alerts;
  const totalBadgeCount = unreadNotificationCount > 0 ? unreadNotificationCount : alerts.length;

  const rawNavSections: NavSection[] = [
    {
      title: 'Daily Operation',
      defaultOpen: true,
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard },
        {
          label: 'Inventory',
          icon: Package,
          children: [
            {
              to: '/inventory',
              railIcon: Package,
              label: 'Stock',
              requiredPermission: { inventory: ['read'] },
            },
            {
              to: '/alerts',
              railIcon: ShieldAlert,
              label: 'Alerts & Restock',
              badge: unreadNotificationCount,
              requiredPermission: { inventory: ['read'] },
            },
            {
              to: '/transfers',
              railIcon: ArrowLeftRight,
              label: 'Stock Transfers',
              badge: metrics.activeTransfersCount,
              requiredPermission: { inventory: ['read'] },
            },
            {
              to: '/reception',
              railIcon: PackageCheck,
              label: 'Goods Reception',
              badge: metrics.pendingReceptionsCount,
              requiredPermission: { purchaseOrder: ['read'] },
            },
            {
              to: '/repack',
              railIcon: Boxes,
              label: 'Repack & Break-Bulk',
              requiredPermission: { item: ['read'] },
            },
          ],
        },
        {
          label: 'Catalog',
          icon: Tag,
          children: [
            {
              to: '/items',
              railIcon: Tag,
              label: 'Items & Services',
              requiredPermission: { item: ['read'] },
            },
            {
              to: '/categories',
              railIcon: FolderTree,
              label: 'Categories',
              requiredPermission: { item: ['read'] },
            },
            {
              to: '/units',
              railIcon: Ruler,
              label: 'Units & Conversions',
              requiredPermission: { item: ['read'] },
            },
          ],
        },
        {
          to: '/orders',
          label: 'Orders',
          icon: ReceiptText,
          badge: metrics.openOrdersCount,
          requiredPermission: { order: ['read'] },
        },
        {
          to: '/suppliers',
          label: 'Suppliers',
          icon: Truck,
          requiredPermission: { supplier: ['read'] },
        },
        {
          label: 'Manage Staff',
          icon: Users,
          children: [
            {
              to: '/staff',
              railIcon: Users,
              label: 'Staff & Roles',
              requiredPermission: { staff: ['read'] },
            },
            {
              to: '/shifts',
              railIcon: Clock,
              label: 'Shift Coverage',
              requiredPermission: { workShift: ['read'] },
            },
            {
              to: '/tasks',
              railIcon: CheckSquare,
              label: 'Tasks',
              badge: metrics.openTasksCount,
              requiredPermission: { workItem: ['read'] },
            },
            {
              to: '/calendar',
              railIcon: CalendarDays,
              label: 'Calendar',
              requiredPermission: { calendar: ['read'] },
            },
          ],
        },
        {
          to: '/branches',
          label: 'Branches & Zones',
          icon: Building2,
          requiredPermission: { location: ['read'] },
        },
      ],
    },
    {
      title: 'Accounting',
      defaultOpen: false,
      items: [
        {
          to: '/invoices',
          label: 'Invoices',
          icon: FileSpreadsheet,
          requiredPermission: { invoice: ['read'] },
        },
        {
          to: '/compliance',
          label: 'KRA eTIMS Ledger',
          icon: ShieldCheck,
          requiredPermission: { kra: ['read'] },
        },
        {
          to: '/valuation',
          label: 'Stock Valuation',
          icon: BarChart3,
          requiredPermission: { report: ['read'] },
        },
      ],
    },
    {
      title: 'System Options',
      defaultOpen: false,
      items: [
        {
          to: '/devices',
          label: 'Devices',
          icon: Monitor,
          requiredPermission: { device: ['read'] },
        },
        {
          to: '/workflows',
          label: 'Workflows',
          icon: Workflow,
          requiredPermission: { workflow: ['read'] },
        },
        {
          to: '/mcp-approvals',
          label: 'MCP Approvals',
          icon: Bot,
          badge: pendingMcpDraftCount,
          requiredPermission: { mcp: ['read'] },
        },
        {
          to: '/audit-log',
          label: 'Audit Log',
          icon: Activity,
          requiredPermission: { auditLog: ['read'] },
        },
        {
          to: '/settings',
          label: 'Settings',
          icon: Settings,
          requiredPermission: { organizationSettings: ['read'] },
        },
      ],
    },
  ];

  const isAllowed = (item: { requiredPermission?: OrgPermissionRequirement }) =>
    !item.requiredPermission || hasErpPermission(session, item.requiredPermission);

  const navSections = rawNavSections
    .map((section) => ({
      ...section,
      items: section.items.flatMap<NavEntry>((item) => {
        if (item.children) {
          const children = item.children.filter(isAllowed);
          return children.length > 0 ? [{ ...item, children }] : [];
        }
        return isAllowed(item) ? [item] : [];
      }),
    }))
    .filter((section) => section.items.length > 0);

  const isRouteActive = (to: string) => {
    if (to === '/') return pathname === '/';
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  const brandLabel = organization?.name || state.settings.companyName || 'Scace';

  const themeOptions: {
    id: ThemePreference;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'system', label: 'System', icon: Monitor },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'light', label: 'Light', icon: Sun },
  ];

  const renderAlertsPanel = () => (
    <>
      <div className="px-3.5 py-2.5 border-b border-border flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          Alerts &amp; Notifications ({totalBadgeCount})
        </span>
        <div className="flex items-center gap-2">
          {unreadNotificationCount > 0 && session && (
            <button
              type="button"
              onClick={async () => {
                await markAllNotificationsRead(session);
                await loadNotifications();
              }}
              className="text-[10px] font-medium text-primary hover:underline"
            >
              Mark all read
            </button>
          )}
          <Link
            to="/alerts"
            search={{ tab: 'expiry', draftId: undefined }}
            className="text-[10px] font-medium text-muted-foreground hover:text-foreground"
          >
            Alert Center
          </Link>
        </div>
      </div>
      <div className="divide-y divide-border max-h-80 overflow-y-auto">
        {inAppNotifications.length === 0 && alerts.length === 0 ? (
          <div className="p-4 text-xs text-muted-foreground">
            All expiry alerts, low-stock thresholds, and SLA tasks are nominal.
          </div>
        ) : (
          <>
            {inAppNotifications.map((notif) => (
              <Link
                key={notif.id}
                to="/alerts"
                search={{
                  tab: notif.category === 'LOW_STOCK' ? 'low-stock' : 'expiry',
                  draftId: undefined,
                }}
                onClick={() => {
                  if (!notif.readAt && session) {
                    void markNotificationRead(session, notif.id).then(() => loadNotifications());
                  }
                }}
                className={cn(
                  'flex items-start justify-between gap-2 p-3 hover:bg-surface-hover transition-colors',
                  !notif.readAt && 'bg-secondary/20',
                )}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{notif.title}</p>
                  <p className="text-[11px] text-muted-foreground line-clamp-2">{notif.body}</p>
                </div>
                <span
                  className={cn(
                    'shrink-0 px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold',
                    notif.severity === 'CRITICAL'
                      ? 'bg-status-error-bg text-status-error-fg'
                      : notif.severity === 'WARNING'
                        ? 'bg-status-warning-bg text-status-warning-fg'
                        : 'bg-status-info-bg text-status-info-fg',
                  )}
                >
                  {notif.category === 'LOW_STOCK' ? 'LOW' : notif.category}
                </span>
              </Link>
            ))}
            {alerts.map((alert) => (
              <Link
                key={alert.id}
                to={alert.to}
                className="flex items-start justify-between gap-2 p-3 hover:bg-surface-hover transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{alert.title}</p>
                  <p className="text-[11px] text-muted-foreground">{alert.meta}</p>
                </div>
                <span className="shrink-0 px-1.5 py-0.5 rounded-[3px] bg-status-error-bg text-status-error-fg text-[10px] font-semibold">
                  {alert.severity}
                </span>
              </Link>
            ))}
          </>
        )}
      </div>
    </>
  );

  const renderSidebarBody = (isMobile = false) => {
    const compact = collapsed && !isMobile;
    const closeMobile = () => {
      if (isMobile) setMobileOpen(false);
    };
    const switcherTitle = activeBranch ? activeBranch.name : brandLabel;
    const switcherSubtitle = activeBranch
      ? [activeBranch.code, activeBranch.city].filter(Boolean).join(' · ') || 'Branch'
      : `All branches (${branches.length})`;

    /** Top-level link row. In the collapsed rail it shows the icon only. */
    const renderLink = (item: NavLeaf & { icon: React.ComponentType<{ className?: string }> }) => {
      const active = isRouteActive(item.to);
      const Icon = item.icon;
      return (
        <Link
          key={item.to}
          to={item.to}
          onClick={closeMobile}
          title={compact ? item.label : undefined}
          aria-label={compact ? item.label : undefined}
          aria-current={active ? 'page' : undefined}
          className={cn(
            rowBase,
            active ? cn(rowActive, 'font-semibold') : rowIdle,
            compact && 'justify-center px-0',
          )}
        >
          <Icon className="size-4 shrink-0" />
          {!compact && (
            <>
              <span className="flex-1 truncate">{item.label}</span>
              <NavBadge count={item.badge} />
            </>
          )}
        </Link>
      );
    };

    /** Expandable parent with the tree connector pointing at the active child. */
    const renderParent = (item: NavEntry & { children: NavLeaf[] }) => {
      const activeIndex = item.children.findIndex((child) => isRouteActive(child.to));
      const open = openState[item.label] ?? activeIndex >= 0;
      const Icon = item.icon;
      const Chevron = open ? ChevronUp : ChevronDown;
      const total = item.children.reduce((sum, child) => sum + (child.badge ?? 0), 0);
      return (
        <div key={item.label}>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpenState((prev) => ({ ...prev, [item.label]: !open }))}
            className={cn(rowBase, 'text-left', open ? cn(rowActive, 'font-semibold') : rowIdle)}
          >
            <Icon className="size-4 shrink-0" />
            <span className="flex-1 truncate">{item.label}</span>
            {!open && <NavBadge count={total} />}
            <Chevron className="size-3.5 shrink-0" />
          </button>
          {open && (
            <div className="relative mt-1 flex flex-col">
              {activeIndex >= 0 && (
                <>
                  {/* Rows are 36px tall, so the elbow ends at the active row's middle. */}
                  <span
                    aria-hidden
                    className="absolute left-[3px] -top-1 w-3 rounded-bl-[8px] border-b border-l border-border-strong"
                    style={{ height: activeIndex * 36 + 22 }}
                  />
                  <span
                    aria-hidden
                    className="absolute left-[10px] size-1.5 rotate-45 border-r border-t border-border-strong"
                    style={{ top: activeIndex * 36 + 15 }}
                  />
                </>
              )}
              {item.children.map((child) => {
                const active = isRouteActive(child.to);
                return (
                  <Link
                    key={child.to}
                    to={child.to}
                    onClick={closeMobile}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      rowBase,
                      'ml-[22px] w-auto pl-[7px]',
                      active ? cn(rowActive, 'font-semibold') : rowIdle,
                    )}
                  >
                    <span className="flex-1 truncate">{child.label}</span>
                    <NavBadge count={child.badge} />
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="flex h-full flex-col bg-surface-canvas px-3.5">
        <div
          className={cn(
            'h-16 shrink-0 flex items-center gap-2',
            compact ? 'justify-center' : 'justify-between',
          )}
        >
          {!compact && (
            <Link to="/" onClick={closeMobile} className="flex items-center gap-2 min-w-0">
              <span className="size-6 shrink-0 rounded-[6px] bg-primary/15 text-primary flex items-center justify-center text-sm font-bold">
                S
              </span>
              <span className="font-headline text-[17px] font-bold tracking-tight text-foreground truncate">
                Scace
              </span>
            </Link>
          )}
          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="h-6 w-7 shrink-0 flex items-center justify-center rounded-[6px] border border-border text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-3.5" />
              ) : (
                <PanelLeftClose className="size-3.5" />
              )}
            </button>
          )}
        </div>

        {!compact && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label="Switch branch"
                  className="w-full shrink-0 h-10 px-2 mb-3 rounded-[8px] bg-surface-base border border-border shadow-xs flex items-center gap-2 text-left hover:border-border-strong transition-colors"
                />
              }
            >
              <span className="size-5 shrink-0 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[10px] font-semibold">
                {switcherTitle.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold leading-tight text-foreground">
                  {switcherTitle}
                </span>
                <span className="block truncate text-[10px] leading-tight text-muted-foreground">
                  {switcherSubtitle}
                </span>
              </span>
              <span className="size-5 shrink-0 rounded-full border border-border flex items-center justify-center">
                <ChevronDown className="size-3 text-muted-foreground" />
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Branch Scope
                </DropdownMenuLabel>
                <DropdownMenuItem onClick={() => dispatch({ type: 'SET_BRANCH', branchId: 'ALL' })}>
                  <span className="font-medium">All Branches ({branches.length})</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              {branches.map((b) => (
                <DropdownMenuItem
                  key={b.id}
                  onClick={() => dispatch({ type: 'SET_BRANCH', branchId: b.id })}
                >
                  <span className="font-mono text-[11px] text-muted-foreground mr-2">
                    {b.code ?? b.id.slice(0, 8)}
                  </span>
                  <span className="truncate">{b.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <nav aria-label="Main navigation" className="flex-1 min-h-0 overflow-y-auto pb-3">
          {navSections.map((section) => {
            const hasActive = section.items.some((item) =>
              item.children
                ? item.children.some((child) => isRouteActive(child.to))
                : isRouteActive(item.to),
            );
            const open = openState[section.title] ?? (section.defaultOpen || hasActive);
            const Toggle = open ? Minus : Plus;
            return (
              <div key={section.title} className="pt-1 pb-1">
                {!compact && (
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenState((prev) => ({ ...prev, [section.title]: !open }))}
                    className="w-full h-8 flex items-center justify-between pr-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground"
                  >
                    <span>{section.title}</span>
                    <Toggle className="size-3.5" />
                  </button>
                )}
                {(compact || open) && (
                  <div className="flex flex-col gap-px">
                    {section.items.map((item) => {
                      if (!item.children) return renderLink(item);
                      if (!compact) return renderParent(item);
                      return item.children.map((child) =>
                        renderLink({ ...child, icon: child.railIcon ?? item.icon }),
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 pb-3">
          <Popover>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  aria-label="Notifications"
                  className={cn(rowBase, rowIdle, 'relative', compact && 'justify-center px-0')}
                />
              }
            >
              <Bell className="size-4 shrink-0" />
              {!compact && <span className="flex-1 text-left">Notifications</span>}
              {totalBadgeCount > 0 && (
                <span
                  className={cn(
                    'min-w-5 h-5 px-1 rounded-full bg-status-error text-white text-[10px] font-semibold flex items-center justify-center',
                    compact && 'absolute -top-0.5 right-0 min-w-4 h-4',
                  )}
                >
                  {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
                </span>
              )}
            </PopoverTrigger>
            <PopoverContent side="right" align="end" className="w-80 p-0">
              {renderAlertsPanel()}
            </PopoverContent>
          </Popover>

          <button
            type="button"
            onClick={() => {
              closeMobile();
              setHelpOpen(true);
            }}
            aria-label="Support"
            className={cn(rowBase, rowIdle, compact && 'justify-center px-0')}
          >
            <HelpCircle className="size-4 shrink-0" />
            {!compact && <span>Support</span>}
          </button>

          <div className="mt-2 pt-2 border-t border-border">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    aria-label="User account menu"
                    className={cn(
                      'w-full flex items-center gap-2.5 p-1.5 rounded-[8px] hover:bg-surface-hover transition-colors text-left',
                      compact && 'justify-center p-0.5',
                    )}
                  />
                }
              >
                <span className="size-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[11px] font-semibold shrink-0">
                  {initials}
                </span>
                {!compact && (
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-foreground">
                      {displayName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {displayRole}
                    </span>
                  </span>
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent align={compact ? 'center' : 'end'} className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {displayName}
                      </p>
                      {user?.email && (
                        <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                      )}
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {orderedOrganizations.length > 0 && (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
                        {orderedOrganizations.length > 1
                          ? 'Active & Switch Organization'
                          : 'Active Organization'}
                      </DropdownMenuLabel>
                      {orderedOrganizations.map((org) => {
                        const isActiveOrg = organization?.id === org.id;
                        return (
                          <DropdownMenuItem
                            key={org.id}
                            onClick={() => {
                              if (!isActiveOrg) {
                                void switchOrganization(org.id);
                              }
                            }}
                            className={cn(
                              'text-xs justify-between gap-2',
                              isActiveOrg && 'font-semibold text-primary',
                            )}
                          >
                            <span className="truncate">{org.name}</span>
                            {isActiveOrg && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-primary shrink-0">
                                <span className="size-1.5 rounded-full bg-primary" />
                                Active
                              </span>
                            )}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
                    Theme
                  </DropdownMenuLabel>
                  {themeOptions.map(({ id, label, icon: Icon }) => (
                    <DropdownMenuItem
                      key={id}
                      onClick={() => setPreference(id)}
                      className={cn(
                        'text-xs gap-2',
                        preference === id && 'font-semibold text-primary',
                      )}
                    >
                      <Icon className="size-3.5" />
                      <span>{label}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => signOut()}
                  className="text-xs text-status-error focus:text-status-error focus:bg-status-error-bg cursor-pointer"
                >
                  <LogOut className="size-3.5 mr-2" />
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-surface-canvas text-foreground">
      <aside
        className={cn(
          'hidden lg:flex shrink-0 sticky top-0 h-screen border-r border-border flex-col transition-[width] duration-150',
          collapsed ? 'w-16' : 'w-[218px]',
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Scace Navigation</SheetTitle>
          </SheetHeader>
          {renderSidebarBody(true)}
        </SheetContent>
      </Sheet>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 shrink-0 bg-surface-base border-b border-border px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="outline"
              size="icon-sm"
              className="lg:hidden rounded-[4px]"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-4" />
            </Button>
            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="text-xs text-muted-foreground hidden sm:inline">
                {breadcrumb.section}
              </span>
              <span className="text-muted-foreground hidden sm:inline">/</span>
              <h1 className="font-headline text-[15px] font-semibold text-foreground truncate">
                {breadcrumb.page}
              </h1>
              {activeBranch && (
                <span className="ml-1 hidden md:inline-flex items-center px-2 py-0.5 rounded-[4px] bg-secondary text-secondary-foreground font-mono text-[11px]">
                  {activeBranch.code ?? activeBranch.name}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="h-8 w-44 sm:w-64 md:w-72 px-2.5 rounded-[4px] bg-surface-subtle border border-border flex items-center justify-between text-xs text-muted-foreground hover:border-border-strong transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="size-3.5 shrink-0" />
                <span className="truncate">Search SKU, order, task...</span>
              </span>
              <kbd className="px-1.5 py-0.5 rounded-[2px] bg-surface-base border border-border font-mono text-[10px] text-muted-foreground shrink-0">
                ⌘K
              </kbd>
            </button>

            <Popover>
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    aria-label="Operational alerts"
                    className="relative size-8 rounded-[4px] border border-border bg-surface-base flex items-center justify-center text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                  />
                }
              >
                <Bell className="size-4" />
                {totalBadgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-status-error text-white text-[9px] font-mono font-semibold flex items-center justify-center">
                    {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
                  </span>
                )}
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-0">
                {renderAlertsPanel()}
              </PopoverContent>
            </Popover>

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Help & Shortcuts"
              className="size-8 rounded-[4px] border border-border bg-surface-base flex items-center justify-center text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
            >
              <HelpCircle className="size-4" />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    aria-label="User account"
                    className="size-8 rounded-[4px] border border-border bg-surface-base flex items-center justify-center text-xs font-semibold text-foreground hover:bg-surface-hover transition-colors"
                  />
                }
              >
                <span className="text-[11px] font-semibold text-primary">{initials}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {displayName}
                      </p>
                      {user?.email && (
                        <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                      )}
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {orderedOrganizations.length > 0 && (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
                        {orderedOrganizations.length > 1
                          ? 'Active & Switch Organization'
                          : 'Active Organization'}
                      </DropdownMenuLabel>
                      {orderedOrganizations.map((org) => {
                        const isActiveOrg = organization?.id === org.id;
                        return (
                          <DropdownMenuItem
                            key={org.id}
                            onClick={() => {
                              if (!isActiveOrg) {
                                void switchOrganization(org.id);
                              }
                            }}
                            className={cn(
                              'text-xs justify-between gap-2',
                              isActiveOrg && 'font-semibold text-primary',
                            )}
                          >
                            <span className="truncate">{org.name}</span>
                            {isActiveOrg && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-primary shrink-0">
                                <span className="size-1.5 rounded-full bg-primary" />
                                Active
                              </span>
                            )}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  onClick={() => signOut()}
                  className="text-xs text-status-error focus:text-status-error focus:bg-status-error-bg cursor-pointer"
                >
                  <LogOut className="size-3.5 mr-2" />
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      <CommandSearchDialog open={commandOpen} onOpenChange={setCommandOpen} />

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="sm:max-w-md rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="font-headline">Scace Workspace Guide</DialogTitle>
            <DialogDescription>
              Keyboard shortcuts and quick operational references.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-border">
              <span className="text-muted-foreground">Open Global Command Search</span>
              <kbd className="px-2 py-0.5 rounded-[3px] bg-surface-subtle border border-border font-mono">
                ⌘K / Ctrl+K
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-border">
              <span className="text-muted-foreground">Active Theme Configuration</span>
              <span className="font-mono capitalize">{preference} (Default: System)</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-muted-foreground">Workspace Backend</span>
              <span className="text-status-success-fg font-medium">Synced via Scace API</span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
