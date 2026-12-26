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
  Building2,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  FolderTree,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Package,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Store,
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
import { hasErpPermission, type OrgPermissionRequirement } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { type ThemePreference, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { type AppShellLiveMetrics, fetchAppShellLiveMetrics } from '@/lib/workspace-api';

interface NavEntry {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  requiredPermission?: OrgPermissionRequirement;
}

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
  if (pathname.startsWith('/variants')) return { section: 'Catalog', page: 'Variant Attributes' };
  if (pathname.startsWith('/orders/new')) return { section: 'Orders', page: 'Create Order' };
  if (pathname.startsWith('/orders/')) return { section: 'Orders', page: 'Order Detail' };
  if (pathname.startsWith('/orders')) return { section: 'Operations', page: 'Orders' };
  if (pathname.startsWith('/invoices/new')) return { section: 'Invoices', page: 'Create Invoice' };
  if (pathname.startsWith('/invoices/')) return { section: 'Invoices', page: 'Invoice Detail' };
  if (pathname.startsWith('/invoices')) return { section: 'Operations', page: 'Invoices' };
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

  const branches = metrics.branches.length > 0 ? metrics.branches : state.branches;
  const activeBranch = branches.find((b) => b.id === state.activeBranchId);
  const breadcrumb = getBreadcrumb(pathname);
  const alerts = metrics.alerts;
  const totalBadgeCount = unreadNotificationCount > 0 ? unreadNotificationCount : alerts.length;

  const rawNavGroups: { title: string; items: NavEntry[] }[] = [
    {
      title: 'Core',
      items: [{ to: '/', label: 'Overview', icon: LayoutDashboard }],
    },
    {
      title: 'Operations',
      items: [
        {
          to: '/inventory',
          label: 'Inventory',
          icon: Package,
          requiredPermission: { inventory: ['read'] },
        },
        {
          to: '/alerts',
          label: 'Alerts & Restock',
          icon: ShieldAlert,
          badge: unreadNotificationCount > 0 ? unreadNotificationCount : undefined,
          requiredPermission: { inventory: ['read'] },
        },
        {
          to: '/items',
          label: 'Items & Services',
          icon: Tag,
          requiredPermission: { item: ['read'] },
        },
        {
          to: '/categories',
          label: 'Categories',
          icon: FolderTree,
          requiredPermission: { item: ['read'] },
        },
        {
          to: '/variants',
          label: 'Variant Attributes',
          icon: SlidersHorizontal,
          requiredPermission: { item: ['read'] },
        },
        {
          to: '/orders',
          label: 'Orders',
          icon: ReceiptText,
          badge: metrics.openOrdersCount,
          requiredPermission: { order: ['read'] },
        },
        {
          to: '/invoices',
          label: 'Invoices',
          icon: FileSpreadsheet,
          requiredPermission: { invoice: ['read'] },
        },
        {
          to: '/transfers',
          label: 'Stock Transfers',
          icon: ArrowLeftRight,
          badge: metrics.activeTransfersCount,
          requiredPermission: { inventory: ['read'] },
        },
        {
          to: '/reception',
          label: 'Goods Reception',
          icon: PackageCheck,
          badge: metrics.pendingReceptionsCount,
          requiredPermission: { purchaseOrder: ['read'] },
        },
        {
          to: '/suppliers',
          label: 'Suppliers',
          icon: Truck,
          requiredPermission: { supplier: ['read'] },
        },
        {
          to: '/branches',
          label: 'Branches & Zones',
          icon: Building2,
          requiredPermission: { location: ['read'] },
        },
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
      ],
    },
    {
      title: 'Workforce',
      items: [
        {
          to: '/staff',
          label: 'Staff & Roles',
          icon: Users,
          requiredPermission: { staff: ['read'] },
        },
        {
          to: '/shifts',
          label: 'Shift Coverage',
          icon: Clock,
          requiredPermission: { workShift: ['read'] },
        },
        {
          to: '/tasks',
          label: 'Tasks',
          icon: CheckSquare,
          badge: metrics.openTasksCount,
          requiredPermission: { workItem: ['read'] },
        },
        {
          to: '/calendar',
          label: 'Calendar',
          icon: CalendarDays,
          requiredPermission: { calendar: ['read'] },
        },
      ],
    },
    {
      title: 'Analytics',
      items: [
        {
          to: '/valuation',
          label: 'Stock Valuation',
          icon: BarChart3,
          requiredPermission: { report: ['read'] },
        },
        {
          to: '/audit-log',
          label: 'Audit Log',
          icon: Activity,
          requiredPermission: { auditLog: ['read'] },
        },
      ],
    },
  ];

  const navGroups = rawNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !item.requiredPermission || hasErpPermission(session, item.requiredPermission),
      ),
    }))
    .filter((group) => group.items.length > 0);

  const canViewSettings = hasErpPermission(session, { organizationSettings: ['read'] });

  const isRouteActive = (to: string) => {
    if (to === '/') return pathname === '/';
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  const brandLabel = organization?.name || state.settings.companyName || 'Scace';

  const renderSidebarBody = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-surface-base">
      <div className="flex flex-col min-h-0 flex-1 overflow-y-auto">
        <div className="h-14 shrink-0 px-3.5 border-b border-border flex items-center justify-between">
          <Link
            to="/"
            onClick={() => isMobile && setMobileOpen(false)}
            className="flex items-center gap-2 min-w-0"
          >
            <div className="size-7 shrink-0 rounded-[4px] bg-primary text-primary-foreground flex items-center justify-center font-headline text-sm font-bold">
              {brandLabel.slice(0, 1).toUpperCase()}
            </div>
            {(!collapsed || isMobile) && (
              <>
                <span className="font-headline text-[17px] font-semibold tracking-tight text-foreground truncate">
                  {brandLabel}
                </span>
                <span className="px-1.5 py-0.5 rounded-[2px] bg-surface-elevated border border-border text-muted-foreground font-mono text-[10px] font-medium shrink-0">
                  ERP
                </span>
              </>
            )}
          </Link>
          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1 rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </button>
          )}
        </div>

        {(!collapsed || isMobile) && (
          <div className="p-3 border-b border-border">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    className="w-full px-2.5 py-1.5 bg-surface-subtle border border-border rounded-[4px] flex items-center justify-between gap-2 hover:border-border-strong transition-colors text-left"
                  />
                }
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Store className="size-4 shrink-0 text-primary" />
                  <span className="text-xs font-medium text-foreground truncate">
                    {activeBranch
                      ? `${activeBranch.code ?? activeBranch.id} · ${activeBranch.city || activeBranch.name}`
                      : `All Branches (${branches.length})`}
                  </span>
                </div>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-60">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Branch Scope
                  </DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => dispatch({ type: 'SET_BRANCH', branchId: 'ALL' })}
                  >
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
          </div>
        )}

        <nav aria-label="Main navigation" className="p-2.5 flex flex-col gap-4">
          {navGroups.map((group) => (
            <div key={group.title} className="flex flex-col gap-0.5">
              {(!collapsed || isMobile) && (
                <span className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                  {group.title}
                </span>
              )}
              {group.items.map((item) => {
                const active = isRouteActive(item.to);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => isMobile && setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={cn(
                      'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] text-[13px] font-medium transition-colors duration-100',
                      active
                        ? 'bg-secondary text-secondary-foreground'
                        : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
                      collapsed && !isMobile && 'justify-center px-2',
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={cn('size-4 shrink-0', active && 'text-primary')} />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </span>
                    {(!collapsed || isMobile) && item.badge !== undefined && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-[3px] bg-surface-elevated border border-border text-[11px] font-mono tabular-nums text-foreground">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="p-2.5 border-t border-border flex flex-col gap-2 shrink-0">
        {(!collapsed || isMobile) && (
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[4px] bg-surface-subtle border border-border">
            {(
              [
                { id: 'system', label: 'System', icon: Monitor },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'light', label: 'Light', icon: Sun },
              ] as {
                id: ThemePreference;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
              }[]
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = preference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreference(opt.id)}
                  className={cn(
                    'flex items-center justify-center gap-1 py-1 rounded-[3px] text-[11px] font-medium transition-colors',
                    selected
                      ? 'bg-surface-base text-foreground border border-border'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="size-3" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {canViewSettings && (
          <Link
            to="/settings"
            onClick={() => isMobile && setMobileOpen(false)}
            className={cn(
              'flex items-center gap-2.5 px-2.5 py-1.5 rounded-[4px] text-[13px] font-medium transition-colors',
              isRouteActive('/settings')
                ? 'bg-secondary text-secondary-foreground'
                : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
              collapsed && !isMobile && 'justify-center px-2',
            )}
          >
            <Settings className="size-4 shrink-0" />
            {(!collapsed || isMobile) && <span>Settings</span>}
          </Link>
        )}

        <div className="pt-1">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label="User account menu"
                  className={cn(
                    'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[4px] bg-surface-subtle border border-border hover:bg-surface-hover hover:border-border-strong transition-colors text-left',
                    collapsed && !isMobile && 'justify-center p-2',
                  )}
                />
              }
            >
              <div className="size-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[11px] font-semibold shrink-0">
                {initials}
              </div>
              {(!collapsed || isMobile) && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground truncate">{displayName}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {organization?.name ? `${organization.name} · ${displayRole}` : displayRole}
                  </p>
                </div>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align={collapsed && !isMobile ? 'center' : 'end'} className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-xs font-semibold text-foreground truncate">{displayName}</p>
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
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-surface-canvas text-foreground">
      <aside
        className={cn(
          'hidden lg:flex shrink-0 sticky top-0 h-screen border-r border-border flex-col transition-[width] duration-150',
          collapsed ? 'w-16' : 'w-56',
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
                              void markNotificationRead(session, notif.id).then(() =>
                                loadNotifications(),
                              );
                            }
                          }}
                          className={cn(
                            'flex items-start justify-between gap-2 p-3 hover:bg-surface-hover transition-colors',
                            !notif.readAt && 'bg-secondary/20',
                          )}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground truncate">
                              {notif.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground line-clamp-2">
                              {notif.body}
                            </p>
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
                            <p className="text-xs font-medium text-foreground truncate">
                              {alert.title}
                            </p>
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
