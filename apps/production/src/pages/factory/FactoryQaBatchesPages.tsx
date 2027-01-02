import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  Flame,
  Plus,
  Printer,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { resolveUserPermissions } from "@/src/lib/permissions";
import { computeFactoryBatchCosting, formatCurrency } from "@/src/lib/productionMetrics";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { BatchYieldCostPanel } from "@/src/components/shared/BatchYieldCostPanel";
import { BatchConsumptionVarianceLoader } from "@/src/components/shared/MaterialShortageBlockerDialog";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { PrintDocumentModal, type PrintableDocument } from "@/src/components/shared/PrintDocumentModal";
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
import { Progress } from "@scace/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@scace/ui/tabs";
import { Textarea } from "@scace/ui/textarea";
import { downloadJsonFile } from "@/src/lib/utils";
import { BatchTasksPanel } from "@/src/components/shared/BatchTasksPanel";
import type { QaInspection } from "@/src/types/scace";

export function FactoryQaPage() {
  const { qaInspections, navigate } = useScace();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return qaInspections.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (!q) return true;
      return `${item.id} ${item.batchId} ${item.orderId} ${item.product} ${item.inspector}`.toLowerCase().includes(q);
    });
  }, [qaInspections, query, statusFilter]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="QA Inspection"
        subtitle="Post-production quality verification queue, dimensional audits, and automatic WF-01 holds."
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search batch, order, inspector..."
            className="pl-8"
          />
        </div>
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList>
            <TabsTrigger value="ALL">All ({qaInspections.length})</TabsTrigger>
            <TabsTrigger value="QA_HOLD">QA Hold</TabsTrigger>
            <TabsTrigger value="IN_REVIEW">In Review</TabsTrigger>
            <TabsTrigger value="RELEASED">Released</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Post-Production QA Queue</CardTitle>
          <CardDescription>{filtered.length} batches in quality workflow</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch / Order</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Inspector</TableHead>
                <TableHead>Queue Age</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((q) => (
                <TableRow key={q.id} className="cursor-pointer" onClick={() => navigate("f-qa-detail", q.batchId)}>
                  <TableCell>
                    <div className="font-mono font-semibold text-primary">{q.batchId}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{q.orderId}</div>
                  </TableCell>
                  <TableCell className="font-medium">{q.product}</TableCell>
                  <TableCell>{q.inspector}</TableCell>
                  <TableCell className="font-mono text-[11px] tabular-nums">{q.aged}</TableCell>
                  <TableCell><StatusBadge status={q.severity} /></TableCell>
                  <TableCell><StatusBadge status={q.status} /></TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm">
                      Inspect <ArrowRight className="h-3 w-3" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function FactoryQaDetailPage({ batchId }: { batchId?: string }) {
  const { user, qaInspections, toggleQaCheckpoint, setQaDisposition, navigate } = useScace();
  const perms = resolveUserPermissions(user);
  const qa = qaInspections.find((q) => q.batchId === batchId || q.id === batchId) ?? qaInspections[0];
  const [modalOpen, setModalOpen] = useState(false);
  const [decision, setDecision] = useState<QaInspection["status"]>("RELEASED");
  const [inspector, setInspector] = useState(
    qa?.inspector ?? (user.name !== "Signed Out" ? user.name : ""),
  );
  const [rationale, setRationale] = useState(qa?.notes ?? "");
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);

  if (!qa) return null;

  const passedCount = qa.checkpoints.filter((c) => c.passed === true).length;

  const openPrintCoa = () => {
    setPrintDoc({
      type: "qa-sheet",
      title: `QA Certificate / Inspection · ${qa.batchId}`,
      docCode: qa.id,
      facilityLabel: "SCACE PRODUCTION · QUALITY ASSURANCE",
      subtitle: `${qa.product} · Order ${qa.orderId}`,
      meta: [
        { label: "Batch ID", value: qa.batchId },
        { label: "Inspector", value: qa.inspector },
        { label: "Severity", value: qa.severity },
        { label: "Disposition", value: qa.status },
      ],
      tableTitle: "Measured Inspection Checkpoints",
      columns: ["Parameter", "Target Spec", "Measured", "Result"],
      rows: qa.checkpoints.map((c) => [
        c.param,
        c.target,
        c.measured,
        c.passed === true ? "PASS" : c.passed === false ? "FAIL" : "PENDING",
      ]),
      notes: qa.notes,
      barcodeValue: qa.id,
      signatures: [`Inspector (${qa.inspector})`, "QA Director Approval"],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`QA Inspection · ${qa.batchId}`}
        subtitle={`${qa.product} · Order ${qa.orderId} · Inspector ${qa.inspector}`}
        meta={
          <>
            <StatusBadge status={qa.severity} />
            <StatusBadge status={qa.status} />
          </>
        }
        backLabel="Back to QA Inspection"
        onBack={() => navigate("f-qa")}
        actions={
          <>
            <Button variant="outline" onClick={openPrintCoa}>
              <Printer className="h-3.5 w-3.5" />
              Print COA Sheet
            </Button>
            <Button
              disabled={!perms.signQa}
              title={!perms.signQa ? "Requires QA Manager or Supervisor role" : "Commit final disposition and unblock fulfillment"}
              onClick={() => setModalOpen(true)}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Final Batch Disposition
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Inspection Checkpoints</CardTitle>
              <CardDescription>Click any result badge to toggle PASS / FAIL before final disposition</CardDescription>
            </div>
            <span className="font-mono text-xs font-semibold text-primary tabular-nums">
              {passedCount} / {qa.checkpoints.length} PASS
            </span>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Parameter</TableHead>
                  <TableHead>Target Spec</TableHead>
                  <TableHead className="text-right">Measured</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {qa.checkpoints.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.param}</TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">{c.target}</TableCell>
                    <TableCell className="text-right font-mono text-[11px] font-semibold tabular-nums">{c.measured}</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        disabled={!perms.signQa}
                        onClick={() => toggleQaCheckpoint(qa.id, c.id)}
                        className="cursor-pointer disabled:cursor-not-allowed"
                        title="Toggle Pass / Fail"
                      >
                        <StatusBadge
                          status={c.passed === true ? "PASS" : c.passed === false ? "FAIL" : "PENDING"}
                          tone={c.passed === true ? "success" : c.passed === false ? "destructive" : "warning"}
                        />
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Operator Build Proofs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="rounded-[4px] border border-border bg-background p-2.5">
                <div className="font-mono text-[10px] text-muted-foreground">INSPECTOR NOTE</div>
                <p className="text-[11px] text-foreground mt-0.5">
                  {qa.notes || "No inspection notes recorded yet."}
                </p>
              </div>
              {!perms.signQa && (
                <div className="rounded-[4px] border border-warning/40 bg-warning-bg/40 p-2.5 text-[11px] text-warning-fg">
                  Switch role to <strong>QA Manager</strong> or <strong>Supervisor</strong> to sign off this disposition.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Final Batch Disposition · {qa.batchId}</DialogTitle>
            <DialogDescription>
              Releasing automatically clears linked shipment holds in Fulfillment.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {(["RELEASED", "REWORK", "REJECTED"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDecision(opt)}
                  className={`rounded-[4px] border py-2 text-xs font-semibold cursor-pointer ${
                    decision === opt ? "border-primary bg-secondary-container/60 text-primary" : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qa-inspector">Signing Inspector</Label>
              <Input
                id="qa-inspector"
                value={inspector}
                onChange={(e) => setInspector(e.target.value)}
                placeholder="Enter inspector name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qa-rationale">Inspector Rationale</Label>
              <Textarea
                id="qa-rationale"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Document torque calibration check or disposition reasoning..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                setQaDisposition(qa.id, decision, rationale, inspector);
                setModalOpen(false);
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Commit {decision}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}

export function FactoryBatchesPage() {
  const {
    user,
    factoryBatches,
    factoryOrders,
    specs,
    lots,
    factorySettings,
    formatFactoryBatchPreview,
    createFactoryBatch,
    navigate,
  } = useScace();
  const perms = resolveUserPermissions(user);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [newOpen, setNewOpen] = useState(false);

  const [orderId, setOrderId] = useState(factoryOrders[0]?.id ?? "");
  const [specId, setSpecId] = useState(specs[0]?.id ?? "");
  const [station, setStation] = useState("");
  const [operator, setOperator] = useState(user.name !== "Signed Out" ? user.name : "");
  const [shift, setShift] = useState<"Shift A" | "Shift B">("Shift A");
  const [priority, setPriority] = useState<"RUSH" | "HIGH" | "NORMAL">("NORMAL");
  const [outputTarget, setOutputTarget] = useState(120);
  const [lotId, setLotId] = useState(lots[0]?.id ?? "");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return factoryBatches.filter((b) => {
      if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
      if (!q) return true;
      return `${b.id} ${b.orderId} ${b.product} ${b.specId} ${b.operator}`.toLowerCase().includes(q);
    });
  }, [factoryBatches, query, statusFilter]);

  const previewId = formatFactoryBatchPreview(factorySettings);
  const selectedOrder = factoryOrders.find((o) => o.id === orderId);
  const selectedSpec = specs.find((s) => s.id === specId);
  const selectedLot = lots.find((l) => l.id === lotId);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createFactoryBatch({
      orderId,
      specId,
      product: selectedOrder?.product ?? selectedSpec?.name ?? "Production Assembly",
      station,
      operator,
      shift,
      outputTarget: Math.max(1, Number(outputTarget) || 100),
      priority,
      lotId: lotId || undefined,
      deductQty: Math.max(1, Number(outputTarget) || 100),
    });
    if (!created) return;
    setNewOpen(false);
    navigate("f-batch-detail", created.id);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Batches & Electronic Batch Records"
        subtitle="Full lot genealogy, automated material deduction, operation sequences, and signed EBR compliance artifacts."
        actions={
          <Button
            disabled={!perms.launchBatch}
            title={!perms.launchBatch ? "Requires Supervisor or Planner role" : "Launch a new batch with automatic lot deduction"}
            onClick={() => setNewOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            New Production Batch
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search batch, order, operator..."
            className="pl-8"
          />
        </div>
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="ALL">All ({factoryBatches.length})</TabsTrigger>
            <TabsTrigger value="IN_PRODUCTION">In Production</TabsTrigger>
            <TabsTrigger value="SCHEDULED">Scheduled</TabsTrigger>
            <TabsTrigger value="QC_HOLD">QC Hold</TabsTrigger>
            <TabsTrigger value="RELEASED">Released</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Avg First-Pass Yield"
          value={`${(
            factoryBatches.reduce((s, b) => s + computeFactoryBatchCosting(b, specs, lots).yieldPct, 0) /
            Math.max(1, factoryBatches.length)
          ).toFixed(1)}%`}
          statusTag="FIRST PASS"
          statusTone="info"
          subtext={`Across ${factoryBatches.length} active EBRs`}
        />
        <KpiCard
          label="Total Batch Cost"
          value={formatCurrency(
            factoryBatches.reduce((s, b) => s + computeFactoryBatchCosting(b, specs, lots).totalCost, 0),
          )}
          statusTag="BOM + LAB + OVH"
          statusTone="neutral"
          subtext="Allocated production cost"
        />
        <KpiCard
          label="Scrap & Rework Impact"
          value={formatCurrency(
            factoryBatches.reduce((s, b) => {
              const c = computeFactoryBatchCosting(b, specs, lots);
              return s + c.scrapCost + c.reworkCost;
            }, 0),
          )}
          statusTag="COST OF QUALITY"
          statusTone="destructive"
          subtext="Logged variance"
        />
        <KpiCard
          label="Shortage Overrides"
          value={String(factoryBatches.filter((b) => Boolean(b.shortageOverride)).length)}
          statusTag="SUPERVISOR"
          statusTone={factoryBatches.some((b) => b.shortageOverride) ? "warning" : "success"}
          subtext="Audited short launches"
        />
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch ID</TableHead>
                <TableHead>Order / Spec</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Station</TableHead>
                <TableHead>Operator</TableHead>
                <TableHead className="text-right">Yield</TableHead>
                <TableHead className="text-right">Total Cost</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((b) => {
                const cost = computeFactoryBatchCosting(b, specs, lots);
                return (
                  <TableRow key={b.id} className="cursor-pointer" onClick={() => navigate("f-batch-detail", b.id)}>
                    <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{b.id}</TableCell>
                    <TableCell className="font-mono text-[11px]">
                      <div>{b.orderId}</div>
                      <div className="text-muted-foreground">{b.specId}</div>
                    </TableCell>
                    <TableCell className="font-medium">{b.product}</TableCell>
                    <TableCell className="text-muted-foreground">{b.station}</TableCell>
                    <TableCell>{b.operator}</TableCell>
                    <TableCell className="text-right">
                      <div className="font-mono text-[11px] tabular-nums">
                        {b.outputDone} / {b.outputTarget} ({cost.yieldPct.toFixed(0)}%)
                      </div>
                      <Progress value={b.progress} className="w-16 ml-auto mt-1" />
                    </TableCell>
                    <TableCell className="text-right font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrency(cost.totalCost)}
                    </TableCell>
                    <TableCell><StatusBadge status={b.status} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Launch New Production Batch</DialogTitle>
            <DialogDescription>
              Uses your numbering rules and automatically deducts stock from the selected raw material lot.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="flex items-center justify-between rounded-[4px] border border-primary/30 bg-primary/5 px-3 py-2">
              <span className="text-[11px] font-medium text-muted-foreground">Next Auto-Generated Batch ID</span>
              <span className="font-mono text-sm font-semibold text-primary">{previewId}</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Order ID</Label>
                <select
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs font-mono"
                >
                  {factoryOrders.map((o) => (
                    <option key={o.id} value={o.id}>{o.id} · {o.customer}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Engineering Spec</Label>
                <select
                  value={specId}
                  onChange={(e) => setSpecId(e.target.value)}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs font-mono"
                >
                  {specs.map((s) => (
                    <option key={s.id} value={s.id}>{s.id} ({s.revision})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Work Center</Label>
                <Input
                  value={station}
                  onChange={(e) => setStation(e.target.value)}
                  placeholder="Enter work center"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Operator</Label>
                <Input
                  value={operator}
                  onChange={(e) => setOperator(e.target.value)}
                  placeholder="Enter operator name"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Shift</Label>
                <select
                  value={shift}
                  onChange={(e) => setShift(e.target.value as "Shift A" | "Shift B")}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="Shift A">Shift A</option>
                  <option value="Shift B">Shift B</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Target Qty (pcs)</Label>
                <Input
                  type="number"
                  min={1}
                  className="font-mono"
                  value={outputTarget}
                  onChange={(e) => setOutputTarget(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Priority</Label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as "RUSH" | "HIGH" | "NORMAL")}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="RUSH">RUSH</option>
                  <option value="HIGH">HIGH</option>
                  <option value="NORMAL">NORMAL</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Auto-Deduct Material Lot</Label>
              <select
                value={lotId}
                onChange={(e) => setLotId(e.target.value)}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs font-mono"
              >
                {lots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.id} · {l.material} ({l.qtyOnHand} {l.unit} on hand · {l.status})
                  </option>
                ))}
              </select>
              {selectedLot && (
                <div className="text-[11px] text-muted-foreground">
                  Auto-deducts <strong className="font-mono">{outputTarget} {selectedLot.unit}</strong> on launch.
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>Cancel</Button>
              <Button type="submit">
                <Flame className="h-3.5 w-3.5" />
                Launch {previewId}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function FactoryBatchDetailPage({ batchId }: { batchId?: string }) {
  const {
    connection,
    user,
    factoryBatches,
    specs,
    lots,
    updateFactoryBatchProgress,
    logFactoryScrapRework,
    updateFactoryBatchCostParams,
    unloadFactoryBatchToQa,
    refreshAll,
    taskRefreshTick,
    navigate,
  } = useScace();
  const perms = resolveUserPermissions(user);
  const batch = factoryBatches.find((b) => b.id === batchId) ?? factoryBatches[0];
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [completeExpiresAt, setCompleteExpiresAt] = useState("");

  if (!batch) return null;

  const costMetrics = computeFactoryBatchCosting(batch, specs, lots);

  const openPrintTraveler = () => {
    setPrintDoc({
      type: "batch-traveler",
      title: `Electronic Batch Record · ${batch.id}`,
      docCode: batch.id,
      facilityLabel: connection.branchName || connection.orgName || "SCACE PRODUCTION",
      subtitle: `${batch.product} · Spec ${batch.specId} · ${batch.station}`,
      meta: [
        { label: "Order ID", value: batch.orderId },
        { label: "Operator", value: batch.operator },
        { label: "Output", value: `${batch.outputDone} / ${batch.outputTarget}` },
        { label: "Status", value: batch.status },
      ],
      tableTitle: "Consumed Material Lot Genealogy",
      columns: ["Lot ID", "Material", "Issued Qty", "Verified"],
      rows: batch.lotsConsumed.map((l) => [l.lotId, l.material, l.qty, l.verified ? "VERIFIED" : "PENDING"]),
      checklist: batch.operations.map((op) => ({
        label: `${op.step} · ${op.title}`,
        detail: `${op.operator} · ${op.reading} · ${op.timestamp}`,
        status: op.status,
      })),
      barcodeValue: batch.id,
      signatures: ["Lead Operator", "QA Release Authority"],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`EBR · ${batch.id}`}
        subtitle={`${batch.product} · Order ${batch.orderId} · Spec ${batch.specId} · ${batch.station}`}
        meta={<StatusBadge status={batch.status} />}
        backLabel="Back to Batches & EBR"
        onBack={() => navigate("f-batches")}
        actions={
          <>
            <Button variant="outline" onClick={openPrintTraveler}>
              <Printer className="h-3.5 w-3.5" />
              Print Traveler
            </Button>
            <Button variant="outline" onClick={() => downloadJsonFile(`${batch.id}-ebr.json`, batch)}>
              <FileDown className="h-3.5 w-3.5" />
              Export JSON
            </Button>
            {batch.status === "IN_PRODUCTION" && (
              <Button
                variant="outline"
                disabled={!perms.executeStation}
                onClick={() => updateFactoryBatchProgress(batch.id, batch.outputDone + 10)}
              >
                +10 Units
              </Button>
            )}
            {batch.status === "QC_HOLD" ? (
              <Button onClick={() => navigate("f-qa-detail", batch.id)}>
                <ClipboardCheck className="h-3.5 w-3.5" />
                Inspect in QA Gate
              </Button>
            ) : (
              <Button
                disabled={!perms.executeStation || batch.status === "RELEASED"}
                onClick={() => {
                  setCompleteExpiresAt("");
                  setCompleteOpen(true);
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Unload to QA Gate
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Batch Progress"
          value={`${batch.progress}%`}
          statusTag={batch.status}
          statusTone={batch.status === "RELEASED" ? "success" : batch.status === "QC_HOLD" ? "warning" : "info"}
          subtext={`${batch.outputDone} / ${batch.outputTarget} pcs logged`}
        />
        <KpiCard
          label="Station & Shift"
          value={batch.shift}
          statusTag={batch.window}
          statusTone="secondary"
          subtext={batch.station}
        />
        <KpiCard
          label="Assigned Operator"
          value={batch.operator}
          statusTag={batch.priority ?? "NORMAL"}
          statusTone={batch.priority === "RUSH" ? "destructive" : "neutral"}
          subtext={`Order ${batch.orderId}`}
        />
        <KpiCard
          label="Lots Consumed"
          value={String(batch.lotsConsumed.length)}
          statusTag="TRACEABLE"
          statusTone="success"
          subtext={batch.lotsConsumed[0]?.lotId ?? "None issued"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Consumed Material Lot Genealogy</CardTitle>
            <CardDescription>Click any lot to run a full Reverse Recall Trace</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lot ID</TableHead>
                  <TableHead>Material</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Verified</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batch.lotsConsumed.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">No material lots issued yet.</TableCell></TableRow>
                ) : (
                  batch.lotsConsumed.map((l) => (
                    <TableRow key={l.lotId} className="cursor-pointer" onClick={() => navigate("f-lot-detail", l.lotId)}>
                      <TableCell className="font-mono font-semibold text-primary">{l.lotId}</TableCell>
                      <TableCell>{l.material}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{l.qty}</TableCell>
                      <TableCell><StatusBadge status={l.verified ? "VERIFIED" : "PENDING"} tone={l.verified ? "success" : "warning"} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>EBR Operation Sequence &amp; Sign-Offs</CardTitle>
            <CardDescription>Live execution log for {batch.outputDone} / {batch.outputTarget} units</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Step</TableHead>
                  <TableHead>Operator</TableHead>
                  <TableHead>Reading</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batch.operations.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">Operations not started yet.</TableCell></TableRow>
                ) : (
                  batch.operations.map((op) => (
                    <TableRow key={op.step} className="cursor-pointer" onClick={() => navigate("f-task-detail", op.step)}>
                      <TableCell>
                        <div className="font-mono font-semibold text-primary">{op.step}</div>
                        <div className="text-[11px] text-muted-foreground">{op.title}</div>
                      </TableCell>
                      <TableCell>{op.operator}</TableCell>
                      <TableCell className="font-mono text-[11px]">{op.reading}</TableCell>
                      <TableCell><StatusBadge status={op.status} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {batch.events && batch.events.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Batch Event Log</CardTitle>
            <CardDescription>Timestamped audit trail including automatic stock deductions and QA events</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {batch.events.map((ev, i) => (
              <div
                key={`${ev.time}-${i}`}
                className="flex items-start gap-2.5 rounded-[4px] border border-border bg-background px-3 py-2 text-xs"
              >
                <span className="font-mono text-[10px] font-semibold text-primary whitespace-nowrap pt-0.5">
                  {ev.time}
                </span>
                <span className="text-foreground">{ev.text}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <BatchYieldCostPanel
        batchId={batch.id}
        unitLabel="pcs"
        metrics={costMetrics}
        canEdit={perms.executeStation || perms.launchBatch}
        shortageOverride={batch.shortageOverride}
        onLogScrapRework={(entry) => logFactoryScrapRework(batch.id, entry)}
        onUpdateCostParams={(patch) => updateFactoryBatchCostParams(batch.id, patch)}
        onLotClick={(lotId) => navigate("f-lot-detail", lotId)}
      />

      <BatchConsumptionVarianceLoader batchId={batch.id} onConsumed={() => void refreshAll()} />

      <BatchTasksPanel
        batchId={batch.id}
        batchNumber={batch.id}
        refreshKey={taskRefreshTick}
      />

      <Dialog open={completeOpen} onOpenChange={setCompleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Complete Batch to QA Gate</DialogTitle>
            <DialogDescription>
              Optionally override the output lot expiry date. Leave blank to compute automatically
              from the item shelf life.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            <Label htmlFor="factory-batch-expiry">Output Lot Expiry Date (Optional)</Label>
            <Input
              id="factory-batch-expiry"
              type="date"
              className="font-mono"
              value={completeExpiresAt}
              onChange={(e) => setCompleteExpiresAt(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCompleteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                unloadFactoryBatchToQa(batch.id, completeExpiresAt || undefined);
                setCompleteOpen(false);
              }}
            >
              Confirm &amp; Send to QA
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}
