import { useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Cpu,
  Factory,
  Flame,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Truck,
  UserCheck,
  Utensils,
} from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { cn } from "@/src/lib/utils";
import { isTauriDesktop } from "@/src/lib/tauriBridge";
import { ROLE_DEFINITIONS } from "@/src/lib/permissions";
import { computeBakeryShortageBoard, computeFactoryShortageBoard } from "@/src/lib/productionMetrics";
import { Badge } from "@scace/ui/badge";
import { Button } from "@scace/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@scace/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@scace/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@scace/ui/dropdown-menu";
import { CommandPalette } from "@/src/components/shared/CommandPalette";
import type { RouteId } from "@/src/types/scace";

interface NavItem {
  route: RouteId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  matches: RouteId[];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    nav,
    navigate,
    connection,
    user,
    organizations,
    locations,
    isLoadingData,
    syncError,
    sectionErrors,
    selectOrganization,
    setBranch,
    refreshAll,
    signOut,
    setCommandOpen,
    factoryOrders,
    specs,
    lots,
    qaInspections,
    approvals,
    bakeryOrders,
    bakeryRecipes,
    bakeryLots,
    bakeryQa,
    expiryPolicy,
    expiryAlerts,
    inAppNotifications,
    unreadNotificationsCount,
    runExpiryScan,
    updateExpiryEnforcementMode,
    markNotificationRead,
    markAllNotificationsRead,
    quarantineLotCascade,
  } = useScace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [scanningExpiry, setScanningExpiry] = useState(false);

  const isBakery = connection.facilityMode === "bakery";
  const pendingFactoryOrders = factoryOrders.filter((o) => o.status === "PENDING_REVIEW").length;
  const pendingFactoryQa = qaInspections.filter((q) => q.status === "QA_HOLD" || q.status === "IN_REVIEW").length;
  const pendingApprovals = approvals.filter((a) => a.status === "PENDING").length;
  const pendingBakeryOrders = bakeryOrders.filter((o) => o.status !== "DISPATCHED").length;
  const pendingBakeryQa = bakeryQa.filter((q) => q.status === "QA_HOLD").length;
  const factoryShortCount = computeFactoryShortageBoard(factoryOrders, specs, lots).filter(
    (s) => s.status !== "LOW_STOCK",
  ).length;
  const bakeryShortCount = computeBakeryShortageBoard(bakeryOrders, bakeryRecipes, bakeryLots).filter(
    (s) => s.status !== "LOW_STOCK",
  ).length;

  const sectionErrorCount = Object.keys(sectionErrors).length;
  const totalBellBadge = unreadNotificationsCount + pendingApprovals;

  const factoryNav: NavItem[] = [
    { route: "f-command", label: "Command Center", icon: LayoutDashboard, matches: ["f-command"] },
    { route: "f-orders", label: "Orders & Preorders", icon: ClipboardList, badge: pendingFactoryOrders, matches: ["f-orders", "f-order-detail"] },
    { route: "f-shortages", label: "Shortage Board", icon: AlertTriangle, badge: factoryShortCount, matches: ["f-shortages"] },
    { route: "f-dispatch", label: "Dispatch & Schedule", icon: CalendarRange, matches: ["f-dispatch"] },
    { route: "f-operator", label: "Operator Station", icon: Cpu, matches: ["f-operator", "f-task-detail"] },
    { route: "f-qa", label: "QA Inspection", icon: ShieldCheck, badge: pendingFactoryQa, matches: ["f-qa", "f-qa-detail"] },
    { route: "f-batches", label: "Batches & EBR", icon: Layers, matches: ["f-batches", "f-batch-detail"] },
    { route: "f-engineering", label: "Engineering", icon: Activity, matches: ["f-engineering", "f-spec-detail"] },
    { route: "f-inventory", label: "Inventory & Lots", icon: Package, matches: ["f-inventory", "f-lot-detail"] },
    { route: "f-fulfillment", label: "Fulfillment", icon: Truck, matches: ["f-fulfillment", "f-fulfillment-detail"] },
    { route: "f-approvals", label: "Approvals", icon: CheckCircle2, badge: pendingApprovals, matches: ["f-approvals", "f-approval-detail"] },
    { route: "f-workflows", label: "Workflows", icon: GitBranch, matches: ["f-workflows", "f-workflow-detail"] },
    { route: "f-settings", label: "Settings", icon: Settings, matches: ["f-settings"] },
  ];

  const bakeryNav: NavItem[] = [
    { route: "b-command", label: "Command Center", icon: LayoutDashboard, matches: ["b-command"] },
    { route: "b-orders", label: "Orders & Preorders", icon: ClipboardList, badge: pendingBakeryOrders, matches: ["b-orders", "b-order-detail"] },
    { route: "b-shortages", label: "Shortage Board", icon: AlertTriangle, badge: bakeryShortCount, matches: ["b-shortages"] },
    { route: "b-schedule", label: "Bake Schedule", icon: CalendarRange, matches: ["b-schedule"] },
    { route: "b-station", label: "Baker Station", icon: Utensils, matches: ["b-station"] },
    { route: "b-qa", label: "QA & Food Safety", icon: ClipboardCheck, badge: pendingBakeryQa, matches: ["b-qa", "b-qa-detail"] },
    { route: "b-batches", label: "Batches & Bake Logs", icon: Layers, matches: ["b-batches", "b-batch-detail", "b-new-batch"] },
    { route: "b-recipes", label: "Recipes & Formulas", icon: BookOpen, matches: ["b-recipes", "b-recipe-detail", "b-create-recipe"] },
    { route: "b-inventory", label: "Inventory & Lots", icon: Package, matches: ["b-inventory"] },
    { route: "b-fulfillment", label: "Fulfillment", icon: Truck, matches: ["b-fulfillment"] },
    { route: "b-approvals", label: "Approvals", icon: CheckCircle2, badge: pendingApprovals, matches: ["b-approvals", "b-approval-detail"] },
    { route: "b-workflows", label: "Workflows", icon: GitBranch, matches: ["b-workflows", "b-workflow-detail"] },
    { route: "b-settings", label: "Settings", icon: Settings, matches: ["b-settings"] },
  ];

  const navItems = isBakery ? bakeryNav : factoryNav;
  const desktopRuntime = isTauriDesktop();
  const roleInfo = ROLE_DEFINITIONS[user.roleKey ?? "READ_ONLY"];

  const renderSidebar = (onSelect?: () => void) => (
    <div className="flex h-full flex-col bg-card text-foreground">
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-3.5 shrink-0">
        <img
          src="/assets/aistudio/logo_bb241547.jpeg"
          alt="Scace Production"
          className="h-7 w-7 rounded-[5px] object-cover bg-black border border-border shrink-0 shadow-xs"
        />
        <div className="min-w-0 leading-tight">
          <div className="font-display text-xs font-bold tracking-tight truncate">
            {isBakery ? "Scace Bakery" : "Scace Production"}
          </div>
          <div className="font-mono text-[10px] text-muted-foreground tracking-wide flex items-center gap-1.5">
            <span>{isBakery ? "BAKERY" : "MES"}</span>
            <span className="text-[9px] font-semibold text-primary truncate">
              {connection.orgSlug || "live"}
            </span>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-2.5 space-y-0.5">
        {navItems.map((item) => {
          const active = item.matches.includes(nav.route);
          const Icon = item.icon;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => {
                navigate(item.route);
                onSelect?.();
              }}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-[4px] px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                active
                  ? "bg-secondary-container/75 text-primary"
                  : "text-muted-foreground hover:bg-surface-container hover:text-foreground",
              )}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon className={cn("h-3.5 w-3.5 shrink-0", active ? "text-primary" : "text-outline")} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span
                  className={cn(
                    "inline-flex h-4 min-w-[18px] items-center justify-center rounded-[3px] px-1 font-mono text-[10px] font-semibold tabular-nums",
                    active ? "bg-primary text-white" : "bg-surface-container text-foreground",
                  )}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-border p-2.5 space-y-1.5 shrink-0 bg-background/60">
        <div className="flex items-center gap-2 rounded-[4px] border border-border bg-surface-container/60 px-2.5 py-1.5 text-[11px] font-medium">
          {isBakery ? (
            <Flame className="h-3.5 w-3.5 text-tertiary shrink-0" />
          ) : (
            <Factory className="h-3.5 w-3.5 text-primary shrink-0" />
          )}
          <span className="truncate text-foreground">
            {isBakery ? "Commercial Bakery" : "Factory Mode"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1 px-1 text-[10px] text-muted-foreground font-mono">
          <span className="truncate">{connection.orgName || "No org selected"}</span>
          <button
            type="button"
            onClick={() => {
              navigate("setup");
              onSelect?.();
            }}
            className="text-primary hover:underline cursor-pointer shrink-0 font-semibold"
          >
            Setup
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-full w-full overflow-hidden bg-workspace">
      <aside className="hidden lg:block w-56 shrink-0 border-r border-border h-full">
        {renderSidebar()}
      </aside>

      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="w-60 p-0">
          <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
          {renderSidebar(() => setMobileMenuOpen(false))}
        </SheetContent>
      </Sheet>

      <div className="flex flex-1 flex-col min-w-0 h-full">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-border bg-card px-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>

            {locations.length > 0 && (
              <div className="w-[210px] hidden sm:block">
                <Select value={connection.branchId} onValueChange={(v) => v && setBranch(v)}>
                  <SelectTrigger className="h-8 bg-background text-[11px] font-medium">
                    <SelectValue placeholder="Select location" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.code} · {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex h-8 w-44 md:w-64 items-center justify-between gap-2 rounded-[4px] border border-border bg-background px-2.5 text-[11px] text-muted-foreground hover:border-outline transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Search batch, order, lot...</span>
              </span>
              <kbd className="hidden md:inline rounded-[3px] border border-border bg-card px-1 font-mono text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="info" className="hidden xl:inline-flex">
              {user.serverRole ? `${user.serverRole} · ${roleInfo.shortLabel}` : roleInfo.shortLabel}
            </Badge>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void refreshAll()}
              disabled={isLoadingData}
              title="Refresh live data"
            >
              <RefreshCw className={cn("h-4 w-4", isLoadingData && "animate-spin")} />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setAlertsOpen(true)}
              className="relative"
              title="Alerts & Notifications"
            >
              <Bell className="h-4 w-4" />
              {totalBellBadge > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                  {totalBellBadge}
                </span>
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    className="flex items-center gap-2 rounded-[4px] border border-border bg-background px-2.5 h-8 text-xs hover:bg-surface-container transition-colors cursor-pointer"
                  />
                }
              >
                <span className="font-mono text-[10px] text-muted-foreground hidden sm:inline">
                  {desktopRuntime ? "DESKTOP" : "WEB"}
                </span>
                <span className="h-3.5 w-px bg-border hidden sm:inline" />
                <span className="font-medium text-foreground whitespace-nowrap">{user.name}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="flex items-center justify-between gap-2">
                  <span className="truncate">{roleInfo.label}</span>
                  <Badge variant="info" className="text-[9px] shrink-0">
                    {user.serverRole ?? roleInfo.shortLabel}
                  </Badge>
                </DropdownMenuLabel>
                <div className="px-2 pb-1.5 text-[10px] font-mono text-muted-foreground truncate">
                  {user.email}
                </div>
                {organizations.length > 1 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] font-normal text-muted-foreground py-1">
                      Switch Organization
                    </DropdownMenuLabel>
                    {organizations.map((org) => (
                      <DropdownMenuItem
                        key={org.id}
                        onClick={() => void selectOrganization(org.id)}
                        className={cn(
                          "text-xs",
                          connection.orgId === org.id && "bg-secondary-container/60 text-primary font-semibold",
                        )}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span className="truncate">{org.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("setup")}>
                  <Server className="h-3.5 w-3.5" />
                  API &amp; Instance Setup
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate(isBakery ? "b-settings" : "f-settings")}>
                  <Settings className="h-3.5 w-3.5" />
                  {isBakery ? "Bakery Settings" : "Production Settings"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void signOut()} className="text-destructive focus:text-destructive">
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {(syncError || sectionErrorCount > 0) && (
          <div className="flex items-center justify-between gap-3 border-b border-warning/30 bg-warning-bg px-4 py-2 text-xs text-warning-fg shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {syncError ?? `${sectionErrorCount} API section(s) failed to load: ${Object.keys(sectionErrors).join(", ")}`}
              </span>
            </div>
            <Button variant="outline" size="sm" onClick={() => void refreshAll()} disabled={isLoadingData}>
              Retry
            </Button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      <Sheet open={alertsOpen} onOpenChange={setAlertsOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md flex flex-col gap-0 p-0">
          <SheetHeader className="p-4 border-b border-border space-y-1">
            <div className="flex items-center justify-between gap-2 pr-6">
              <SheetTitle className="text-sm font-bold">Alerts &amp; Notification Center</SheetTitle>
              <Badge variant={expiryPolicy.enforcementMode === "BLOCK_EXPIRED" ? "destructive" : "warning"}>
                {expiryPolicy.enforcementMode === "BLOCK_EXPIRED" ? "BLOCK EXPIRED" : "WARN ONLY"}
              </Badge>
            </div>
            <SheetDescription className="text-[11px]">
              In-app expiry, low-stock, and operational alerts for this organization.
            </SheetDescription>
          </SheetHeader>

          <div className="p-3 border-b border-border bg-surface-container/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={scanningExpiry}
                onClick={async () => {
                  setScanningExpiry(true);
                  await runExpiryScan();
                  setScanningExpiry(false);
                }}
              >
                <RefreshCw className={cn("h-3 w-3", scanningExpiry && "animate-spin")} />
                Scan Expiry
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void updateExpiryEnforcementMode(
                    expiryPolicy.enforcementMode === "BLOCK_EXPIRED" ? "WARN_ONLY" : "BLOCK_EXPIRED",
                  )
                }
              >
                {expiryPolicy.enforcementMode === "BLOCK_EXPIRED" ? "Switch to Warn" : "Switch to Block"}
              </Button>
            </div>
            {unreadNotificationsCount > 0 && (
              <Button size="sm" variant="ghost" onClick={() => void markAllNotificationsRead()}>
                Mark All Read
              </Button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {pendingApprovals > 0 && (
              <div className="rounded-[4px] border border-border bg-card p-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold">{pendingApprovals} Pending Approval(s)</div>
                  <div className="text-[11px] text-muted-foreground">Awaiting supervisor sign-off</div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAlertsOpen(false);
                    navigate(isBakery ? "b-approvals" : "f-approvals");
                  }}
                >
                  Open Queue
                </Button>
              </div>
            )}

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Open Expiry Alerts ({expiryAlerts.length})
                </h3>
              </div>
              {expiryAlerts.length === 0 ? (
                <div className="rounded-[4px] border border-dashed border-border p-3 text-[11px] text-muted-foreground">
                  No open near-expiry or expired lot alerts.
                </div>
              ) : (
                <div className="space-y-2">
                  {expiryAlerts.slice(0, 10).map((alert) => (
                    <div
                      key={alert.id}
                      className="rounded-[4px] border border-border bg-card p-2.5 space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold truncate">
                            {alert.item.sku} · {alert.item.name}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            Lot {alert.stockLot?.lotNumber ?? alert.stockLotId} · {alert.location.name}
                          </div>
                        </div>
                        <Badge
                          variant={
                            alert.severity === "EXPIRED"
                              ? "destructive"
                              : alert.severity === "CRITICAL"
                                ? "warning"
                                : "info"
                          }
                        >
                          {alert.daysUntilExpiry < 0
                            ? `${Math.abs(alert.daysUntilExpiry)}d past`
                            : `${alert.daysUntilExpiry}d left`}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-[10px] text-muted-foreground">
                          Qty at risk: {alert.quantityAtRisk} {alert.item.unitOfMeasure}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            quarantineLotCascade(
                              isBakery ? "bakery" : "factory",
                              alert.stockLotId,
                              `Quarantined from ${alert.severity} expiry alert`,
                            )
                          }
                        >
                          Quarantine
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  In-App Notifications ({inAppNotifications.length})
                </h3>
              </div>
              {inAppNotifications.length === 0 ? (
                <div className="rounded-[4px] border border-dashed border-border p-3 text-[11px] text-muted-foreground">
                  No in-app notifications yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {inAppNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={cn(
                        "rounded-[4px] border p-2.5 text-xs space-y-1",
                        n.readAt
                          ? "border-border bg-card/60 text-muted-foreground"
                          : "border-primary/40 bg-secondary-container/25 text-foreground",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold leading-snug">{n.title}</div>
                        <Badge
                          variant={
                            n.category === "EXPIRY"
                              ? "warning"
                              : n.category === "LOW_STOCK"
                                ? "info"
                                : "secondary"
                          }
                        >
                          {n.category}
                        </Badge>
                      </div>
                      <p className="text-[11px] leading-relaxed">{n.body}</p>
                      <div className="flex items-center justify-between pt-0.5 text-[10px] font-mono text-muted-foreground">
                        <span>{n.createdAt.slice(0, 16).replace("T", " ")}</span>
                        {!n.readAt && (
                          <button
                            type="button"
                            onClick={() => void markNotificationRead(n.id)}
                            className="text-primary hover:underline cursor-pointer font-semibold"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </SheetContent>
      </Sheet>

      <CommandPalette />
    </div>
  );
}
