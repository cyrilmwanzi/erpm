import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CalendarRange, CheckCircle2, ClipboardList, Cpu, GitBranch, Layers, ShieldCheck } from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { EmptyState } from "@/src/components/shared/EmptyState";
import { Button } from "@scace/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@scace/ui/card";
import { Progress } from "@scace/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@scace/ui/tabs";

export function FactoryCommandPage() {
  const { connection, factoryBatches, factoryOrders, qaInspections, approvals, lots, workflows, navigate } = useScace();
  const [shiftFilter, setShiftFilter] = useState<"ALL" | "Shift A" | "Shift B">("ALL");

  const activeBatches = factoryBatches.filter((b) => b.status === "IN_PRODUCTION");
  const scheduledBatches = factoryBatches.filter((b) => b.status === "SCHEDULED");
  const qcHoldItems = qaInspections.filter((q) => q.status === "QA_HOLD" || q.status === "IN_REVIEW");
  const openOrders = factoryOrders.filter((o) => o.status !== "DISPATCHED");
  const pendingOrders = openOrders.filter((o) => o.status === "PENDING_REVIEW");
  const pendingApprovals = approvals.filter((a) => a.status === "PENDING");
  const criticalLots = lots.filter((l) => l.status === "EXPIRING" || l.status === "LOW_STOCK" || l.status === "QUARANTINE");
  const enabledWorkflows = workflows.filter((w) => w.enabled).length;
  const workflowPct = workflows.length > 0 ? Math.round((enabledWorkflows / workflows.length) * 100) : 0;

  const overloadedOperators = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of activeBatches) {
      if (!b.operator || b.operator === "Unassigned") continue;
      counts.set(b.operator, (counts.get(b.operator) ?? 0) + 1);
    }
    return [...counts.values()].filter((c) => c >= 3).length;
  }, [activeBatches]);

  const filteredBatches = factoryBatches.filter((b) => shiftFilter === "ALL" || b.shift === shiftFilter);

  const alerts = useMemo(() => {
    const items: Array<{
      id: string;
      tone: "warning" | "destructive" | "default";
      title: string;
      detail: string;
      onClick: () => void;
    }> = [];

    for (const q of qcHoldItems.slice(0, 2)) {
      items.push({
        id: `qa-${q.id}`,
        tone: "warning",
        title: `${q.batchId} on QA Hold`,
        detail: `${q.product} awaiting inspection sign-off.`,
        onClick: () => navigate("f-qa-detail", q.batchId),
      });
    }

    for (const lot of criticalLots.slice(0, 2)) {
      items.push({
        id: `lot-${lot.id}`,
        tone: "destructive",
        title: `${lot.id} (${lot.status.replace(/_/g, " ")})`,
        detail: `${lot.material} · ${lot.qtyOnHand} ${lot.unit} remaining.`,
        onClick: () => navigate("f-lot-detail", lot.id),
      });
    }

    for (const apr of pendingApprovals.slice(0, 2)) {
      items.push({
        id: `apr-${apr.id}`,
        tone: "default",
        title: apr.title || `${apr.id} pending review`,
        detail: `Requested by ${apr.requestedBy} for ${apr.refId}.`,
        onClick: () => navigate("f-approval-detail", apr.id),
      });
    }

    return items.slice(0, 5);
  }, [qcHoldItems, criticalLots, pendingApprovals, navigate]);

  const locationLabel = connection.branchName || connection.orgName || "active facility";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Command Center"
        subtitle={`Live shop-floor operations, batch progress, and escalations for ${locationLabel}.`}
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("f-dispatch")}>
              <CalendarRange className="h-3.5 w-3.5" />
              Open Dispatch
            </Button>
            <Button onClick={() => navigate("f-qa")}>
              <ShieldCheck className="h-3.5 w-3.5" />
              Inspect QC Queue ({qcHoldItems.length})
            </Button>
          </>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          label="Active Batches"
          value={activeBatches.length}
          statusTag="IN_PRODUCTION"
          statusTone="info"
          subtext={`${scheduledBatches.length} scheduled`}
          onClick={() => navigate("f-batches")}
        />
        <KpiCard
          label="Awaiting QC"
          value={qcHoldItems.length}
          statusTag="QC_HOLD"
          statusTone={qcHoldItems.length > 0 ? "warning" : "success"}
          subtext={qcHoldItems.length > 0 ? "Pending sign-off" : "Queue clear"}
          onClick={() => navigate("f-qa")}
        />
        <KpiCard
          label="Orders Pending"
          value={pendingOrders.length}
          statusTag="REVIEW"
          statusTone="secondary"
          subtext={`${openOrders.length} open orders`}
          onClick={() => navigate("f-orders")}
        />
        <KpiCard
          label="Overloaded Operators"
          value={overloadedOperators}
          statusTag={overloadedOperators > 0 ? "FULL" : "BALANCED"}
          statusTone={overloadedOperators > 0 ? "destructive" : "success"}
          subtext="3+ active batches"
          onClick={() => navigate("f-dispatch")}
        />
        <KpiCard
          label="Pending Approvals"
          value={pendingApprovals.length}
          statusTag="PENDING"
          statusTone={pendingApprovals.length > 0 ? "warning" : "success"}
          subtext={`${approvals.length} total records`}
          onClick={() => navigate("f-approvals")}
        />
        <KpiCard
          label="Critical / Expiring Lots"
          value={criticalLots.length}
          statusTag={criticalLots.length > 0 ? "ALERT" : "HEALTHY"}
          statusTone={criticalLots.length > 0 ? "destructive" : "success"}
          subtext={criticalLots[0] ? `${criticalLots[0].id} flagged` : "No flagged lots"}
          onClick={() => navigate("f-inventory")}
        />
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Schedule Table */}
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Production Schedule</CardTitle>
              <CardDescription>Active and queued runs across {locationLabel} work centers</CardDescription>
            </div>
            <Tabs value={shiftFilter} onValueChange={(v) => setShiftFilter(v as typeof shiftFilter)}>
              <TabsList>
                <TabsTrigger value="ALL">All Shifts</TabsTrigger>
                <TabsTrigger value="Shift A">Shift A</TabsTrigger>
                <TabsTrigger value="Shift B">Shift B</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch / Order</TableHead>
                  <TableHead>Item &amp; Station</TableHead>
                  <TableHead>Operator</TableHead>
                  <TableHead>Window</TableHead>
                  <TableHead className="text-right">Output</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBatches.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <EmptyState
                        title="No production batches found"
                        description="Create a batch from an order or adjust the shift filter to inspect live runs."
                        actionLabel={shiftFilter !== "ALL" ? "Show All Shifts" : "Open Orders"}
                        onAction={() => (shiftFilter !== "ALL" ? setShiftFilter("ALL") : navigate("f-orders"))}
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredBatches.map((b) => (
                    <TableRow
                      key={b.id}
                      className="cursor-pointer"
                      onClick={() => navigate("f-batch-detail", b.id)}
                    >
                      <TableCell className="whitespace-nowrap">
                        <div className="font-mono font-semibold text-primary">{b.id}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">{b.orderId}</div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-foreground">{b.product}</div>
                        <div className="text-[11px] text-muted-foreground">{b.station}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{b.operator}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-[11px] tabular-nums">{b.window}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="font-mono text-[11px] font-medium tabular-nums">
                          {b.outputDone} / {b.outputTarget}
                        </div>
                        <Progress value={b.progress} className="w-16 ml-auto mt-1" />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={b.status} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Right Rail: Escalations, Automation Health & Quick Actions */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Workflow Policies</CardTitle>
                <StatusBadge
                  status={workflows.length === 0 ? "NONE" : enabledWorkflows > 0 ? "ACTIVE" : "PAUSED"}
                  tone={enabledWorkflows > 0 ? "success" : "neutral"}
                />
              </div>
              <CardDescription>{enabledWorkflows} of {workflows.length} rules active</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-2xl font-bold tabular-nums">{workflowPct}%</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {workflows.length} configured
                </span>
              </div>
              <Progress value={workflowPct} indicatorClassName="bg-success" />
              <Button variant="outline" size="sm" className="w-full" onClick={() => navigate("f-workflows")}>
                <GitBranch className="h-3.5 w-3.5" />
                Inspect Workflows
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Alerts &amp; Escalations</CardTitle>
              <CardDescription>Live items requiring supervisor review</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {alerts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-[4px] border border-border bg-background p-3 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  No active QA holds, lot flags, or pending approvals.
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
                          : "flex w-full items-start gap-2.5 rounded-[4px] border border-border bg-background p-2.5 text-left hover:bg-surface-container cursor-pointer"
                    }
                  >
                    {alert.tone === "default" ? (
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle
                        className={`h-4 w-4 shrink-0 mt-0.5 ${alert.tone === "warning" ? "text-warning" : "text-destructive"}`}
                      />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-semibold ${
                          alert.tone === "warning"
                            ? "text-warning-fg"
                            : alert.tone === "destructive"
                              ? "text-destructive-fg"
                              : "text-foreground"
                        }`}
                      >
                        {alert.title}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{alert.detail}</div>
                    </div>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-1.5">
              {[
                { label: "Open Operator Station", icon: Cpu, route: "f-operator" as const },
                { label: "Review Orders & Preorders", icon: ClipboardList, route: "f-orders" as const },
                { label: "Browse Batches & EBRs", icon: Layers, route: "f-batches" as const },
              ].map((act) => (
                <button
                  key={act.route}
                  type="button"
                  onClick={() => navigate(act.route)}
                  className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-container cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <act.icon className="h-3.5 w-3.5 text-primary" />
                    {act.label}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-outline" />
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
