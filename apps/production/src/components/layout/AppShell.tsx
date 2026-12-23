import { useState } from "react";
import {
  Activity,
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
  Search,
  Server,
  Settings,
  ShieldCheck,
  Truck,
  UserCheck,
  Utensils,
} from "lucide-react";
import { BRANCH_OPTIONS } from "@/src/data/mockData";
import { useScace } from "@/src/store/useScaceStore";
import { cn } from "@/src/lib/utils";
import { isTauriDesktop } from "@/src/lib/tauriBridge";
import { ROLE_DEFINITIONS, ROLE_ORDER } from "@/src/lib/permissions";
import { computeBakeryShortageBoard, computeFactoryShortageBoard } from "@/src/lib/productionMetrics";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/src/components/ui/select";
import { Sheet, SheetContent, SheetTitle } from "@/src/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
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
    setBranch,
    setUserRole,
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
  } = useScace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    { route: "f-approvals", label: "Approvals", icon: CheckCircle2, badge: pendingApprovals, matches: ["f-approvals", "f-approval-detail"] },
    { route: "f-workflows", label: "Workflows", icon: GitBranch, matches: ["f-workflows", "f-workflow-detail"] },
    { route: "b-settings", label: "Settings", icon: Settings, matches: ["b-settings"] },
  ];

  const navItems = isBakery ? bakeryNav : factoryNav;
  const branchOptions = BRANCH_OPTIONS[connection.facilityMode];
  const desktopRuntime = isTauriDesktop();

  const renderSidebar = (onSelect?: () => void) => (
    <div className="flex h-full flex-col bg-card text-foreground">
      {/* Brand header */}
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-3.5 shrink-0">
        <img
          src="/assets/aistudio/logo_bb241547.jpeg"
          alt="Scace Production"
          className="h-7 w-7 rounded-[5px] object-cover bg-black border border-border shrink-0 shadow-xs"
        />
        <div className="min-w-0 leading-tight">
          <div className="font-display text-xs font-bold tracking-tight truncate flex items-center gap-1.5">
            <span>{isBakery ? "Scace Bakery" : "Scace Production"}</span>
          </div>
          <div className="font-mono text-[10px] text-muted-foreground tracking-wide flex items-center gap-1.5">
            <span>{isBakery ? "BAKERY · v4.2" : "MES · v4.2"}</span>
            <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">scace.io</span>
          </div>
        </div>
      </div>

      {/* Nav list */}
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

      {/* Active Facility Footer (switch exclusively in Setup) */}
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
          <span className="truncate">{isBakery ? "Scace Bakery Org" : "Scace Mfg Org"}</span>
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
      {/* Desktop persistent 224px sidebar */}
      <aside className="hidden lg:block w-56 shrink-0 border-r border-border h-full">
        {renderSidebar()}
      </aside>

      {/* Mobile slide-out drawer */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="w-60 p-0">
          <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
          {renderSidebar(() => setMobileMenuOpen(false))}
        </SheetContent>
      </Sheet>

      {/* Main Content Column */}
      <div className="flex flex-1 flex-col min-w-0 h-full">
        {/* Top 56px Header */}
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

            <div className="w-[210px] hidden sm:block">
              <Select value={connection.branchId} onValueChange={setBranch}>
                <SelectTrigger className="h-8 bg-background text-[11px] font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {branchOptions.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.id} · {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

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
            <div className="hidden xl:flex items-center">
              <Select value={user.roleKey ?? "SUPERVISOR"} onValueChange={(v) => setUserRole(v as keyof typeof ROLE_DEFINITIONS)}>
                <SelectTrigger className="h-8 w-[142px] bg-background text-[11px] font-medium" title="Switch active RBAC role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_ORDER.map((rk) => (
                    <SelectItem key={rk} value={rk}>
                      {ROLE_DEFINITIONS[rk].shortLabel}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => navigate(isBakery ? "b-qa" : "f-approvals")}
              className="relative"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {pendingApprovals > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                  {pendingApprovals}
                </span>
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-[4px] border border-border bg-background px-2.5 h-8 text-xs hover:bg-surface-container transition-colors cursor-pointer"
                >
                  <span className="font-mono text-[10px] text-muted-foreground hidden sm:inline">
                    {user.terminalId}
                  </span>
                  <span className="h-3.5 w-px bg-border hidden sm:inline" />
                  <span className="font-medium text-foreground whitespace-nowrap">{user.name}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="flex items-center justify-between gap-2">
                  <span>{user.role}</span>
                  <Badge variant="info" className="text-[9px]">
                    {ROLE_DEFINITIONS[user.roleKey ?? "SUPERVISOR"].shortLabel}
                  </Badge>
                </DropdownMenuLabel>
                <div className="px-2 pb-1.5 text-[10px] font-mono text-muted-foreground">
                  {user.email} · {desktopRuntime ? "Desktop Tauri" : "Web Mock"}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] font-normal text-muted-foreground py-1">
                  Switch Permission Role
                </DropdownMenuLabel>
                {ROLE_ORDER.map((rk) => (
                  <DropdownMenuItem
                    key={rk}
                    onClick={() => setUserRole(rk)}
                    className={cn(
                      "text-xs",
                      (user.roleKey ?? "SUPERVISOR") === rk && "bg-secondary-container/60 text-primary font-semibold",
                    )}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {ROLE_DEFINITIONS[rk].label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("signin")}>
                  <UserCheck className="h-3.5 w-3.5" />
                  Switch Operator / Sign In
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("setup")}>
                  <Server className="h-3.5 w-3.5" />
                  API &amp; Instance Setup
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate(isBakery ? "b-settings" : "f-settings")}>
                  <Settings className="h-3.5 w-3.5" />
                  {isBakery ? "Bakery Settings" : "Production Settings"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("signin")}>
                  <LogOut className="h-3.5 w-3.5" />
                  Lock Terminal
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      <CommandPalette />
    </div>
  );
}
