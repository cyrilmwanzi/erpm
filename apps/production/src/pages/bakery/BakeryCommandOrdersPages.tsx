import { Fragment, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  ListPlus,
  Plus,
  Search,
  Trash2,
  Utensils,
} from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { resolveUserPermissions, ROLE_DEFINITIONS } from "@/src/lib/permissions";
import { checkBakeryItemMaterials, checkBakeryOrderAggregateMaterials, type MaterialRequirement } from "@/src/lib/materialCheck";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { EmptyState } from "@/src/components/shared/EmptyState";
import { ShortageOverrideModal } from "@/src/components/shared/ShortageOverrideModal";
import {
  MaterialReadinessBanner,
  MaterialRequirementsTable,
  MaterialSummaryChip,
} from "@/src/components/shared/MaterialReadinessBanner";
import { B2BSchedulesPanel } from "@/src/components/shared/B2BSchedulesPanel";
import { Badge } from "@scace/ui/badge";
import { Button } from "@scace/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@scace/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@scace/ui/dialog";
import { Input } from "@scace/ui/input";
import { Label } from "@scace/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@scace/ui/tabs";

export function BakeryCommandPage() {
  const { connection, bakeryBatches, bakeryQa, bakeryOvens, bakerySettings, bakeryLots, navigate } = useScace();
  const [waveFilter, setWaveFilter] = useState<"ALL" | "Dawn" | "Morning" | "Midday">("ALL");

  const activeCount = bakeryBatches.filter((b) =>
    ["BAKING", "PROOFING", "MIXING", "IN_OVEN", "QUEUED"].includes(b.status),
  ).length;
  const proofingCount = bakeryBatches.filter((b) => b.status === "PROOFING").length;
  const qaHoldItems = bakeryQa.filter((q) => q.status === "QA_HOLD");
  const expiringLots = bakeryLots.filter((l) => l.status === "USE_FIRST" || l.status === "QUARANTINE" || l.status === "LOW");
  const totalOvens = bakeryOvens.length;
  const assignedOvens = bakeryOvens.filter((o) => Boolean(o.currentBatchId)).length;
  const ovenUtilizationPct = totalOvens > 0 ? Math.round((assignedOvens / totalOvens) * 100) : 0;

  const alerts = useMemo(() => {
    const list: Array<{
      id: string;
      tone: "warning" | "destructive" | "tertiary";
      tag: string;
      message: string;
      cta?: string;
      onClick: () => void;
    }> = [];

    for (const q of qaHoldItems.slice(0, 2)) {
      list.push({
        id: `bqa-${q.id}`,
        tone: "warning",
        tag: "QA_HOLD",
        message: `${q.batchId} (${q.product}) awaiting post-bake QA sign-off.`,
        cta: "Open QA Gate →",
        onClick: () => navigate("b-qa-detail", q.batchId),
      });
    }

    for (const lot of expiringLots.slice(0, 2)) {
      list.push({
        id: `blot-${lot.id}`,
        tone: lot.status === "QUARANTINE" ? "destructive" : "tertiary",
        tag: lot.status,
        message: `${lot.id} ${lot.ingredient} · ${lot.qtyOnHand} ${lot.unit} in ${lot.storage}.`,
        cta: "Inspect Inventory →",
        onClick: () => navigate("b-inventory"),
      });
    }

    return list;
  }, [qaHoldItems, expiringLots, navigate]);

  const rows = bakeryBatches.filter((b) => waveFilter === "ALL" || b.wave.startsWith(waveFilter));
  const locationLabel = connection.branchName || connection.orgName || "active facility";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bakery Command Center"
        subtitle={`Production wave schedules, recipe bake targets, and post-bake QA gates for ${locationLabel}.`}
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("b-schedule")}>
              <CalendarRange className="h-3.5 w-3.5" />
              Open Bake Schedule
            </Button>
            <Button onClick={() => navigate("b-qa")}>
              <ClipboardCheck className="h-3.5 w-3.5" />
              Inspect QA Gate ({qaHoldItems.length})
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Active Dough Batches"
          value={activeCount}
          statusTag="BAKING · PROOF"
          statusTone="info"
          subtext={`${proofingCount} in proofing`}
          onClick={() => navigate("b-batches")}
        />
        <KpiCard
          label="Awaiting Post-Bake QA"
          value={qaHoldItems.length}
          statusTag="QA_HOLD"
          statusTone={qaHoldItems.length > 0 ? "warning" : "success"}
          subtext={qaHoldItems.length > 0 ? "Awaiting sign-off" : "All batches cleared"}
          onClick={() => navigate("b-qa")}
        />
        <KpiCard
          label="Oven Utilization"
          value={totalOvens > 0 ? `${ovenUtilizationPct}%` : "—"}
          statusTag="DECK SCHEDULE"
          statusTone="tertiary"
          subtext={totalOvens > 0 ? `${assignedOvens} of ${totalOvens} ovens assigned` : "No work centers loaded"}
          onClick={() => navigate("b-schedule")}
        />
        <KpiCard
          label="Proofer Target"
          value={`${bakerySettings.prooferTempC} °C`}
          statusTag="RECIPE SPEC"
          statusTone="success"
          subtext={`${bakerySettings.prooferHumidityPct}% RH target`}
          onClick={() => navigate("b-settings")}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Active Bake Waves</CardTitle>
              <CardDescription>Morning wholesale &amp; retail hearth runs</CardDescription>
            </div>
            <Tabs value={waveFilter} onValueChange={(v) => setWaveFilter(v as typeof waveFilter)}>
              <TabsList>
                <TabsTrigger value="ALL">All Waves</TabsTrigger>
                <TabsTrigger value="Dawn">Dawn (04:00)</TabsTrigger>
                <TabsTrigger value="Midday">Midday</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch</TableHead>
                  <TableHead>Product &amp; Station</TableHead>
                  <TableHead>Baker</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead className="text-right">Bake Target</TableHead>
                  <TableHead className="text-right">Yield</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <EmptyState actionLabel="Show All Waves" onAction={() => setWaveFilter("ALL")} />
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((b) => (
                    <TableRow key={b.id} className="cursor-pointer" onClick={() => navigate("b-batch-detail", b.id)}>
                      <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{b.id}</TableCell>
                      <TableCell>
                        <div className="font-medium">{b.product}</div>
                        <div className="text-[11px] text-muted-foreground">{b.station}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{b.baker}</TableCell>
                      <TableCell className="font-mono text-[10px] text-muted-foreground">{b.stage}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums whitespace-nowrap">
                        {b.targetTempC} °C · {b.totalMinutes}m
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums whitespace-nowrap">
                        {b.yieldDone || b.yieldTarget} / {b.yieldTarget} {b.unitLabel}
                      </TableCell>
                      <TableCell><StatusBadge status={b.status} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Food Safety &amp; Alerts</CardTitle>
                <Badge variant={alerts.length > 0 ? "warning" : "success"}>
                  {alerts.length} active
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {alerts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-[4px] border border-border bg-background p-3 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  No active QA holds or flagged ingredient lots.
                </div>
              ) : (
                alerts.map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={alert.onClick}
                    className={
                      alert.tone === "warning"
                        ? "flex w-full items-start gap-2.5 rounded-[4px] border border-warning/30 bg-warning-bg/50 p-2.5 text-left hover:bg-warning-bg cursor-pointer"
                        : alert.tone === "destructive"
                          ? "flex w-full items-start gap-2.5 rounded-[4px] border border-destructive/30 bg-destructive-bg/50 p-2.5 text-left hover:bg-destructive-bg cursor-pointer"
                          : "flex w-full items-start gap-2.5 rounded-[4px] border border-tertiary/25 bg-tertiary-container/40 p-2.5 text-left hover:bg-tertiary-container/60 cursor-pointer"
                    }
                  >
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        alert.tone === "warning"
                          ? "text-warning"
                          : alert.tone === "destructive"
                            ? "text-destructive"
                            : "text-tertiary"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] font-bold text-foreground">{alert.tag}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">{alert.message}</div>
                      {alert.cta && <div className="text-[10px] font-semibold text-primary mt-1">{alert.cta}</div>}
                    </div>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Quick Actions</CardTitle></CardHeader>
            <CardContent className="space-y-1.5">
              <button
                type="button"
                onClick={() => navigate("b-station")}
                className="flex w-full items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2 text-left hover:bg-surface-container cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Utensils className="h-3.5 w-3.5 text-tertiary" />
                  <div>
                    <div className="text-xs font-semibold">Baker &amp; Mixing Station</div>
                    <div className="text-[10px] text-muted-foreground">{activeCount} active dough &amp; oven tasks</div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-outline" />
              </button>
              <button
                type="button"
                onClick={() => navigate("b-recipes")}
                className="flex w-full items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2 text-left hover:bg-surface-container cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Flame className="h-3.5 w-3.5 text-primary" />
                  <div>
                    <div className="text-xs font-semibold">Recipes &amp; Baker&apos;s %</div>
                    <div className="text-[10px] text-muted-foreground">Scale formulas &amp; allergen matrix</div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-outline" />
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function BakeryOrdersPage() {
  const { bakeryOrders, refreshAll, navigate } = useScace();
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [query, setQuery] = useState("");

  const openOrders = useMemo(
    () => bakeryOrders.filter((o) => o.status !== "DISPATCHED"),
    [bakeryOrders],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return openOrders.filter((o) => {
      if (channelFilter !== "ALL" && o.channel !== channelFilter) return false;
      if (!q) return true;
      return `${o.id} ${o.customer} ${o.routeId} ${o.summaryItems}`.toLowerCase().includes(q);
    });
  }, [openOrders, channelFilter, query]);

  const morningOrders = openOrders.filter((o) => o.dropPeriod === "MORNING");
  const morningUnits = morningOrders.reduce((sum, o) => sum + o.totalUnits, 0);
  const middayUnits = openOrders
    .filter((o) => o.dropPeriod !== "MORNING")
    .reduce((sum, o) => sum + o.totalUnits, 0);
  const activeAccounts = new Set(openOrders.map((o) => o.customer)).size;
  const activeRoutes = new Set(openOrders.map((o) => o.routeId).filter((r) => r && r !== "UNASSIGNED")).size;
  const qaImpacted = openOrders.filter((o) => o.status === "QA_PENDING").length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Wholesale & Café Preorders"
        subtitle="Standing daily bake commitments, morning café drops, and wholesale restaurant allocations."
        actions={
          <Button variant="outline" onClick={() => navigate("b-schedule")}>
            <CalendarRange className="h-3.5 w-3.5" />
            View Bake Schedule
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Morning Drop"
          value={`${morningUnits.toLocaleString()} units`}
          subtext={`${morningOrders.length} open order${morningOrders.length === 1 ? "" : "s"}`}
        />
        <KpiCard label="Midday & Event Restock" value={`${middayUnits.toLocaleString()} units`} subtext="In cold retard / prep" />
        <KpiCard
          label="Active Wholesale Accounts"
          value={activeAccounts}
          subtext={`${activeRoutes} assigned route${activeRoutes === 1 ? "" : "s"}`}
        />
        <KpiCard
          label="QA Hold Impacted"
          value={`${qaImpacted} order${qaImpacted === 1 ? "" : "s"}`}
          statusTag={qaImpacted > 0 ? "QA_PENDING" : "CLEAR"}
          statusTone={qaImpacted > 0 ? "warning" : "success"}
          subtext="Awaiting core temp check"
          onClick={() => navigate("b-qa")}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs value={channelFilter} onValueChange={setChannelFilter}>
            <TabsList>
              <TabsTrigger value="ALL">All Preorders ({openOrders.length})</TabsTrigger>
              <TabsTrigger value="WHOLESALE">Wholesale</TabsTrigger>
              <TabsTrigger value="CAFE">Café Drops</TabsTrigger>
              <TabsTrigger value="STANDING">Standing</TabsTrigger>
              <TabsTrigger value="EVENT">Events</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="relative w-60">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search order, account, route..." className="pl-8" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <EmptyState
              actionLabel="Reset filters"
              onAction={() => {
                setQuery("");
                setChannelFilter("ALL");
              }}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Account &amp; Route</TableHead>
                  <TableHead>Drop Window</TableHead>
                  <TableHead className="text-right">Units</TableHead>
                  <TableHead>Key Items</TableHead>
                  <TableHead>Bake &amp; QA</TableHead>
                  <TableHead className="text-right">Dispatch</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((o) => (
                  <TableRow key={o.id} className="cursor-pointer" onClick={() => navigate("b-order-detail", o.id)}>
                    <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{o.id}</TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground">{o.customer}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">{o.routeId}</div>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] whitespace-nowrap">{o.deliveryWindow}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-medium">{o.totalUnits}</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[230px] truncate">{o.summaryItems}</TableCell>
                    <TableCell><StatusBadge status={o.status} /></TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        variant={o.status === "NEEDS_PRODUCTION" ? "default" : "ghost"}
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (o.status === "QA_PENDING") navigate("b-qa");
                          else navigate("b-order-detail", o.id);
                        }}
                      >
                        {o.status === "NEEDS_PRODUCTION"
                          ? "Produce & Queue"
                          : o.status === "QA_PENDING"
                            ? "Inspect Batch"
                            : o.status === "QA_RELEASED" || o.status === "READY_TO_LOAD"
                              ? "Ready to Load"
                              : o.status === "DISPATCHED"
                                ? "Dispatched"
                                : "Open"}
                        <ArrowRight className="h-3 w-3" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <B2BSchedulesPanel onBatchGenerated={() => void refreshAll()} />
    </div>
  );
}

export function BakeryOrderDetailPage({ orderId }: { orderId?: string }) {
  const {
    user,
    bakeryOrders,
    bakeryBatches,
    bakeryRecipes,
    bakeryLots,
    addBakeryOrderLineItem,
    updateBakeryOrderLineItem,
    removeBakeryOrderLineItem,
    queueOrderLineItem,
    queueAllOrderLineItems,
    dispatchOrderToPickup,
    navigate,
  } = useScace();
  const openOrders = bakeryOrders.filter((o) => o.status !== "DISPATCHED");
  const order = openOrders.find((o) => o.id === orderId) ?? openOrders[0];
  const perms = resolveUserPermissions(user);

  const [priority, setPriority] = useState<"STANDARD" | "RUSH">("STANDARD");
  const [justQueued, setJustQueued] = useState(false);
  const [expandedItemIds, setExpandedItemIds] = useState<string[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [newRecipeId, setNewRecipeId] = useState(bakeryRecipes[0]?.id ?? "");
  const [newName, setNewName] = useState("");
  const [newQty, setNewQty] = useState(12);
  const [newStation, setNewStation] = useState("");
  const [overrideCtx, setOverrideCtx] = useState<{
    mode: "SINGLE" | "ALL";
    lineItemId?: string;
    label: string;
    shortReqs: MaterialRequirement[];
  } | null>(null);

  const orderItems = order?.lineItems ?? [];
  const aggregateCheck = useMemo(
    () => checkBakeryOrderAggregateMaterials(orderItems, bakeryRecipes, bakeryLots),
    [orderItems, bakeryRecipes, bakeryLots],
  );
  const itemChecks = useMemo(() => {
    const map = new Map<string, ReturnType<typeof checkBakeryItemMaterials>>();
    for (const li of orderItems) {
      map.set(li.id, checkBakeryItemMaterials(li, bakeryRecipes, bakeryLots));
    }
    return map;
  }, [orderItems, bakeryRecipes, bakeryLots]);

  const previewRecipe = bakeryRecipes.find((r) => r.id === newRecipeId);
  const previewCheck = useMemo(
    () =>
      checkBakeryItemMaterials(
        {
          recipeId: newRecipeId,
          qty: Math.max(1, Number(newQty) || 1),
          name: newName || previewRecipe?.name || "Work Item",
        },
        bakeryRecipes,
        bakeryLots,
      ),
    [newRecipeId, newQty, newName, previewRecipe, bakeryRecipes, bakeryLots],
  );

  if (!order) return null;

  const toggleExpand = (id: string) => {
    setExpandedItemIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const unqueuedCount = order.lineItems.filter((li) => li.status === "NOT_QUEUED" && !li.batchId).length;
  const queuedCount = order.lineItems.length - unqueuedCount;
  const linkedBatches = bakeryBatches.filter(
    (b) => b.orderId === order.id || order.lineItems.some((li) => li.batchId === b.id),
  );

  const handleOpenAdd = () => {
    const defaultRecipe = bakeryRecipes[0];
    setNewRecipeId(defaultRecipe?.id ?? "");
    setNewName(defaultRecipe?.name ?? "");
    setNewQty(defaultRecipe?.defaultYield ?? 12);
    setNewStation("");
    setAddOpen(true);
  };

  const handleAddWorkItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewRecipe) return;
    const added = addBakeryOrderLineItem(order.id, {
      recipeId: previewRecipe.id,
      name: newName.trim() || previewRecipe.name,
      subtitle: previewRecipe.subtitle,
      qty: Math.max(1, Number(newQty) || previewRecipe.defaultYield),
      unit: previewRecipe.yieldUnit,
      targetStation: newStation,
    });
    if (added) {
      setExpandedItemIds((prev) => [...prev, added.id]);
    }
    setAddOpen(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${order.customer} — Order Production`}
        subtitle={`${order.orderNumber ?? order.id} · ${order.orderType ?? "STANDARD"} · ${order.routeId} · Drop ${order.deliveryWindow}${
          order.paymentStanding ? ` · Payment: ${order.paymentStanding.replace(/_/g, " ")}` : ""
        }${
          order.balanceDue && order.balanceDue > 0
            ? ` (Balance ${order.balanceDue.toFixed(2)})`
            : ""
        }`}
        meta={
          <>
            {unqueuedCount > 0 && <Badge variant="tertiary">{unqueuedCount} ITEMS UNQUEUED</Badge>}
            {aggregateCheck.shortfallCount > 0 && (
              <Badge variant="destructive">{aggregateCheck.shortfallCount} MATERIAL SHORT</Badge>
            )}
            <StatusBadge status={order.status} />
          </>
        }
        backLabel="Back to Orders & Preorders"
        onBack={() => navigate("b-orders")}
        actions={
          <>
            <Button variant="outline" onClick={handleOpenAdd} disabled={!perms.launchBatch}>
              <Plus className="h-3.5 w-3.5" />
              Add Work Item
            </Button>
            <Button variant="outline" onClick={() => navigate("b-station")}>
              <Utensils className="h-3.5 w-3.5" />
              Open Baker Station
            </Button>
            {(order.orderType === "PREORDER" || order.orderType === "CUSTOM") &&
              order.status !== "DISPATCHED" &&
              order.status !== "READY_TO_LOAD" && (
                <Button
                  variant="outline"
                  disabled={!perms.launchBatch}
                  onClick={() => void dispatchOrderToPickup(order.id)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Dispatch to Pickup
                </Button>
              )}
            {unqueuedCount > 0 && (
              <Button
                disabled={!perms.launchBatch}
                onClick={() => {
                  const shortReqs = aggregateCheck.requirements.filter(
                    (r) => r.status === "SHORTFALL" || r.status === "MISSING_LOT" || r.status === "QUARANTINE_ONLY",
                  );
                  if (shortReqs.length > 0) {
                    setOverrideCtx({
                      mode: "ALL",
                      label: `${unqueuedCount} unqueued item(s) on ${order.id}`,
                      shortReqs,
                    });
                    return;
                  }
                  const n = queueAllOrderLineItems(order.id, priority);
                  if (n > 0) setJustQueued(true);
                }}
              >
                <ListPlus className="h-3.5 w-3.5" />
                Produce &amp; Queue All ({unqueuedCount})
              </Button>
            )}
          </>
        }
      />

      {/* Order-wide Raw Material Readiness Alert */}
      <MaterialReadinessBanner
        result={aggregateCheck}
        unqueuedCount={unqueuedCount}
        onOpenInventory={() => navigate("b-shortages")}
        onLotClick={() => navigate("b-inventory")}
        inventoryLabel="Open Shortage Board"
      />

      {justQueued && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-success/30 bg-success-bg/70 px-3.5 py-2.5 text-xs text-success-fg">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Batch(es) added to Baker Station queue and matched raw material lots deducted from inventory.
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate("b-station")}>
              Go to Baker Station
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate("b-schedule")}>
              View Bake Schedule
            </Button>
          </div>
        </div>
      )}

      {/* 4 Summary Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Account & Route" value={order.customer} subtext={`${order.routeId} · ${order.channel}`} />
        <KpiCard label="Drop Window" value={order.deliveryWindow} subtext={`${order.totalUnits} total units (${order.itemCount} work items)`} />
        <KpiCard
          label="Production Queue"
          value={`${queuedCount} / ${order.lineItems.length} queued`}
          statusTag={unqueuedCount === 0 ? "READY" : "PARTIAL"}
          statusTone={unqueuedCount === 0 ? "success" : "warning"}
          subtext="Links batch & deducts lots"
        />
        <KpiCard
          label="Raw Materials"
          value={
            unqueuedCount === 0
              ? "Allocated"
              : aggregateCheck.shortfallCount > 0
                ? `${aggregateCheck.shortfallCount} Short`
                : "In Stock"
          }
          statusTag={
            unqueuedCount === 0
              ? "DONE"
              : aggregateCheck.shortfallCount > 0
                ? "ALERT"
                : aggregateCheck.lowStockCount > 0
                  ? "LOW"
                  : "READY"
          }
          statusTone={
            unqueuedCount === 0
              ? "info"
              : aggregateCheck.shortfallCount > 0
                ? "destructive"
                : aggregateCheck.lowStockCount > 0
                  ? "warning"
                  : "success"
          }
          subtext="Checked across all recipes"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Work Items to Produce ({order.lineItems.length})</CardTitle>
              <CardDescription>
                Each item links to a recipe formula, scaled raw material check, and production batch
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Priority</span>
              <Tabs value={priority} onValueChange={(v) => setPriority(v as "STANDARD" | "RUSH")}>
                <TabsList>
                  <TabsTrigger value="STANDARD">Standard</TabsTrigger>
                  <TabsTrigger value="RUSH">Rush</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Work Item &amp; Recipe</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Ingredients</TableHead>
                  <TableHead>Status &amp; Batch</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.lineItems.map((li) => {
                  const mat = itemChecks.get(li.id) ?? checkBakeryItemMaterials(li, bakeryRecipes, bakeryLots);
                  const expanded = expandedItemIds.includes(li.id);
                  const canEdit = li.status === "NOT_QUEUED" && !li.batchId && perms.launchBatch;
                  return (
                    <Fragment key={li.id}>
                      <TableRow>
                        <TableCell>
                          <div className="font-medium text-foreground">{li.name}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <button
                              type="button"
                              onClick={() => navigate("b-recipe-detail", li.recipeId)}
                              className="font-mono text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                            >
                              {li.recipeId}
                            </button>
                            <span className="text-[10px] text-muted-foreground">· {li.targetStation}</span>
                            {li.variantName && (
                              <span className="text-[10px] text-muted-foreground">· {li.variantName}</span>
                            )}
                          </div>
                          {li.addons && li.addons.length > 0 && (
                            <div className="text-[10px] text-foreground/80 mt-1">
                              Add-ons:{" "}
                              {li.addons
                                .map((a) =>
                                  a.groupName ? `${a.groupName}: ${a.optionName}` : a.optionName,
                                )
                                .join(" · ")}
                            </div>
                          )}
                          {li.customNotes && (
                            <div className="text-[10px] text-muted-foreground mt-0.5">
                              Specs: {li.customNotes}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {canEdit ? (
                            <div className="inline-flex items-center justify-end gap-1">
                              <Input
                                type="number"
                                min={1}
                                value={li.qty}
                                onChange={(e) =>
                                  updateBakeryOrderLineItem(order.id, li.id, {
                                    qty: Math.max(1, Number(e.target.value) || 1),
                                  })
                                }
                                className="h-7 w-16 px-1.5 text-right font-mono text-xs tabular-nums"
                                aria-label={`Quantity for ${li.name}`}
                              />
                              <span className="text-[11px] text-muted-foreground">{li.unit}</span>
                            </div>
                          ) : (
                            <span className="font-mono tabular-nums">
                              {li.qty} {li.unit}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <MaterialSummaryChip
                            result={mat}
                            expanded={expanded}
                            onClick={() => toggleExpand(li.id)}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={li.status} />
                            {li.batchId && (
                              <button
                                type="button"
                                onClick={() => navigate(li.status === "QA_HOLD" ? "b-qa-detail" : "b-batch-detail", li.batchId)}
                                className="font-mono text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                              >
                                {li.batchId}
                              </button>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {li.status === "NOT_QUEUED" ? (
                              <>
                                <Button
                                  size="sm"
                                  disabled={!perms.launchBatch}
                                  variant={mat.shortfallCount > 0 ? "outline" : "default"}
                                  onClick={() => {
                                    const shortReqs = mat.requirements.filter(
                                      (r) => r.status === "SHORTFALL" || r.status === "MISSING_LOT" || r.status === "QUARANTINE_ONLY",
                                    );
                                    if (shortReqs.length > 0) {
                                      setOverrideCtx({
                                        mode: "SINGLE",
                                        lineItemId: li.id,
                                        label: `${li.qty}× ${li.name}`,
                                        shortReqs,
                                      });
                                      return;
                                    }
                                    const created = queueOrderLineItem(order.id, li.id, priority);
                                    if (created) setJustQueued(true);
                                  }}
                                >
                                  <Plus className="h-3 w-3" />
                                  {mat.shortfallCount > 0 ? "Override & Queue" : "Produce"}
                                </Button>
                                {canEdit && (
                                  <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    title="Remove work item"
                                    onClick={() => removeBakeryOrderLineItem(order.id, li.id)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive-fg" />
                                  </Button>
                                )}
                              </>
                            ) : li.status === "QA_HOLD" ? (
                              <Button size="sm" variant="outline" onClick={() => navigate("b-qa-detail", li.batchId)}>
                                Inspect QA
                              </Button>
                            ) : (
                              <Button size="sm" variant="ghost" onClick={() => navigate("b-batch-detail", li.batchId)}>
                                Batch <ArrowRight className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      {expanded && (
                        <TableRow className="bg-surface-container/40 hover:bg-surface-container/40">
                          <TableCell colSpan={5} className="p-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="font-semibold text-foreground">
                                Scaled Ingredients for {li.qty} {li.unit} of {li.name}{" "}
                                <span className="font-mono text-muted-foreground">({li.recipeId})</span>
                              </div>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => navigate("b-recipe-detail", li.recipeId)}
                              >
                                Open Recipe Formula <ArrowRight className="h-3 w-3" />
                              </Button>
                            </div>
                            <MaterialRequirementsTable
                              requirements={mat.requirements}
                              onLotClick={() => navigate("b-inventory")}
                              compact
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Batches Linked to {order.id}</CardTitle>
              <button
                type="button"
                onClick={() => navigate("b-batches")}
                className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                View All Batches
              </button>
            </CardHeader>
            <CardContent className="space-y-2">
              {linkedBatches.length === 0 ? (
                <p className="text-xs text-muted-foreground">No batches queued yet.</p>
              ) : (
                linkedBatches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => navigate(b.status === "QA_HOLD" ? "b-qa-detail" : "b-batch-detail", b.id)}
                    className="flex w-full items-center justify-between rounded-[4px] border border-border bg-background p-2.5 text-left hover:bg-surface-container cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-mono text-[11px] font-semibold text-primary">{b.id}</div>
                      <div className="text-[11px] text-foreground truncate">{b.product} · {b.station}</div>
                    </div>
                    <StatusBadge status={b.status} />
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Order Prep &amp; Allergen Notes</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {order.allergens.map((a) => <Badge key={a} variant="tertiary">{a}</Badge>)}
              </div>
              <p className="text-xs text-foreground rounded-[4px] border border-border bg-background p-3 leading-relaxed">
                {order.prepNotes}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Add Work Item Modal with Live Ingredient Availability Preview */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Add Work Item to {order.id}</DialogTitle>
            <DialogDescription>
              Link a product (e.g. Vanilla Cake) to its recipe formula and quantity to check required raw materials immediately.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddWorkItem} className="space-y-3.5 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Linked Recipe Formula</Label>
                <select
                  value={newRecipeId}
                  onChange={(e) => {
                    const next = bakeryRecipes.find((r) => r.id === e.target.value);
                    setNewRecipeId(e.target.value);
                    if (next) {
                      setNewName(next.name);
                      setNewQty(next.defaultYield);
                    }
                  }}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  {bakeryRecipes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id} · {r.name} (default {r.defaultYield} {r.yieldUnit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Work Item Name</Label>
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Classic Vanilla Sponge Cake 8&quot;"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Quantity ({previewRecipe?.yieldUnit ?? "units"})</Label>
                <Input
                  type="number"
                  min={1}
                  className="font-mono"
                  value={newQty}
                  onChange={(e) => setNewQty(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Target Station / Oven</Label>
                <Input
                  value={newStation}
                  onChange={(e) => setNewStation(e.target.value)}
                  placeholder="Enter target station or oven"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>Live Required Raw Materials Check</Label>
                <Badge
                  variant={
                    previewCheck.shortfallCount > 0
                      ? "destructive"
                      : previewCheck.lowStockCount > 0
                        ? "warning"
                        : "success"
                  }
                >
                  {previewCheck.shortfallCount > 0
                    ? `${previewCheck.shortfallCount} SHORTFALL`
                    : previewCheck.lowStockCount > 0
                      ? `${previewCheck.lowStockCount} LOW AFTER RUN`
                      : "ALL MATERIALS IN STOCK"}
                </Badge>
              </div>
              <MaterialRequirementsTable requirements={previewCheck.requirements} compact />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                <Plus className="h-3.5 w-3.5" />
                Add Work Item to Order
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ShortageOverrideModal
        open={Boolean(overrideCtx)}
        onOpenChange={(open) => !open && setOverrideCtx(null)}
        title="Raw Material Shortfall Gate"
        targetLabel={overrideCtx?.label ?? order.id}
        shortRequirements={overrideCtx?.shortReqs ?? []}
        canOverride={perms.overrideShortage}
        roleLabel={ROLE_DEFINITIONS[user.roleKey ?? "SUPERVISOR"].label}
        onOpenShortages={() => navigate("b-shortages")}
        onConfirmOverride={(reason) => {
          if (!overrideCtx) return;
          if (overrideCtx.mode === "ALL") {
            const n = queueAllOrderLineItems(order.id, priority, reason);
            if (n > 0) setJustQueued(true);
          } else if (overrideCtx.lineItemId) {
            const created = queueOrderLineItem(order.id, overrideCtx.lineItemId, priority, reason);
            if (created) setJustQueued(true);
          }
          setOverrideCtx(null);
        }}
      />
    </div>
  );
}
