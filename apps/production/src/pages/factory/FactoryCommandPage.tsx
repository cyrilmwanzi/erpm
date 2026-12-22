import { useState } from "react";
import { AlertTriangle, ArrowRight, CalendarRange, CheckCircle2, ClipboardList, Cpu, GitBranch, Layers, ShieldCheck } from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Progress } from "@/src/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/src/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/src/components/ui/tabs";

export function FactoryCommandPage() {
  const { connection, factoryBatches, factoryOrders, qaInspections, approvals, lots, workflows, navigate } = useScace();
  const [shiftFilter, setShiftFilter] = useState<"ALL" | "Shift A" | "Shift B">("ALL");

  const activeBatches = factoryBatches.filter((b) => b.status === "IN_PRODUCTION");
  const qcHoldCount = qaInspections.filter((q) => q.status === "QA_HOLD" || q.status === "IN_REVIEW").length;
  const pendingOrders = factoryOrders.filter((o) => o.status === "PENDING_REVIEW").length;
  const pendingApprovals = approvals.filter((a) => a.status === "PENDING").length;
  const expiringLots = lots.filter((l) => l.status === "EXPIRING" || l.status === "LOW_STOCK" || l.status === "QUARANTINE").length;
  const enabledWorkflows = workflows.filter((w) => w.enabled).length;

  const filteredBatches = factoryBatches.filter((b) => shiftFilter === "ALL" || b.shift === shiftFilter);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Command Center"
        subtitle={`Live shop-floor operations, batch progress, and escalations for ${connection.branchName}.`}
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("f-dispatch")}>
              <CalendarRange className="h-3.5 w-3.5" />
              Open Dispatch
            </Button>
            <Button onClick={() => navigate("f-qa")}>
              <ShieldCheck className="h-3.5 w-3.5" />
              Inspect QC Queue ({qcHoldCount})
            </Button>
          </>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          label="Active Batches"
          value={activeBatches.length + 15}
          statusTag="IN_PRODUCTION"
          statusTone="info"
          subtext="4 ahead of takt"
          onClick={() => navigate("f-batches")}
        />
        <KpiCard
          label="Awaiting QC"
          value={qcHoldCount}
          statusTag="QC_HOLD"
          statusTone="warning"
          subtext="2 aged > 2h"
          onClick={() => navigate("f-qa")}
        />
        <KpiCard
          label="Orders Pending"
          value={pendingOrders + 11}
          statusTag="REVIEW"
          statusTone="secondary"
          subtext="7 review · 5 restock"
          onClick={() => navigate("f-orders")}
        />
        <KpiCard
          label="Overloaded Operators"
          value={2}
          statusTag="FULL"
          statusTone="destructive"
          subtext="Line B & Packaging"
          onClick={() => navigate("f-dispatch")}
        />
        <KpiCard
          label="Pending Approvals"
          value={pendingApprovals}
          statusTag="PENDING"
          statusTone="warning"
          subtext="2 BOM · 2 lot override"
          onClick={() => navigate("f-approvals")}
        />
        <KpiCard
          label="Critical / Expiring Lots"
          value={expiringLots}
          statusTag="ALERT"
          statusTone="destructive"
          subtext="LOT-8841 expires 48h"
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
              <CardDescription>Active and queued runs across {connection.branchName} work centers today</CardDescription>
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
                {filteredBatches.map((b) => (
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
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Right Rail: Escalations, Automation Health & Quick Actions */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Workflow Automation Health</CardTitle>
                <StatusBadge status="RUNNING" tone="success" />
              </div>
              <CardDescription>{enabledWorkflows} of {workflows.length} rules active</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-2xl font-bold tabular-nums">99.4%</span>
                <span className="font-mono text-[11px] text-muted-foreground">1,248 runs / 24h</span>
              </div>
              <Progress value={99.4} indicatorClassName="bg-success" />
              <Button variant="outline" size="sm" className="w-full" onClick={() => navigate("f-workflows")}>
                <GitBranch className="h-3.5 w-3.5" />
                Inspect Workflows
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Alerts &amp; Escalations</CardTitle>
              <CardDescription>Items requiring immediate supervisor review</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <button
                type="button"
                onClick={() => navigate("f-qa-detail", "BCH-4088")}
                className="flex w-full items-start gap-2.5 rounded-[4px] border border-warning/30 bg-warning-bg/50 p-2.5 text-left hover:bg-warning-bg cursor-pointer"
              >
                <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-warning-fg">BCH-4088 on Automatic QA Hold</div>
                  <div className="text-[11px] text-warning-fg/80">2 consecutive low-torque readings (WF-01).</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => navigate("f-lot-detail", "LOT-8841")}
                className="flex w-full items-start gap-2.5 rounded-[4px] border border-destructive/30 bg-destructive-bg/50 p-2.5 text-left hover:bg-destructive-bg cursor-pointer"
              >
                <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-destructive-fg">LOT-8841 Expiring in 48h</div>
                  <div className="text-[11px] text-destructive-fg/80">Epoxy Resin Compound Type-B (6 L unallocated).</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => navigate("f-approval-detail", "APR-1042")}
                className="flex w-full items-start gap-2.5 rounded-[4px] border border-border bg-background p-2.5 text-left hover:bg-surface-container cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground">APR-1042 Torque Spec Change</div>
                  <div className="text-[11px] text-muted-foreground">Awaiting electronic sign-off for ENG-440-D.</div>
                </div>
              </button>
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
