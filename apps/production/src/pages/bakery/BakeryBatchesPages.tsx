import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Flame,
  Pause,
  Play,
  Plus,
  Printer,
  Scissors,
  Search,
  Tag,
  Wind,
} from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { resolveUserPermissions } from "@/src/lib/permissions";
import { computeBakeryBatchCosting, formatCurrency } from "@/src/lib/productionMetrics";
import {
  PRODUCT_TEMPLATES,
  PRODUCT_TEMPLATE_LIST,
  computeWeightVariance,
  inferProductTemplate,
  parseQtyNumber,
} from "@/src/lib/bakeryBatchUtils";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { BatchYieldCostPanel } from "@/src/components/shared/BatchYieldCostPanel";
import { BatchConsumptionVarianceLoader } from "@/src/components/shared/MaterialShortageBlockerDialog";
import { PrintDocumentModal, type PrintableDocument } from "@/src/components/shared/PrintDocumentModal";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { EmptyState } from "@/src/components/shared/EmptyState";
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
import { Progress } from "@scace/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@scace/ui/tabs";
import { BatchTasksPanel } from "@/src/components/shared/BatchTasksPanel";
import { BatchTaskAssignmentMatrix } from "@/src/components/shared/BatchTaskAssignmentMatrix";
import type { BatchTaskAssignmentDraft } from "@/src/lib/productionTasksApi";
import type { BakeryBatch, BakeryFinalCheck, BakeryProductTemplate } from "@/src/types/scace";

function addDaysFormatted(days: number): string {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export function BakeryBatchesPage() {
  const { bakeryBatches, bakeryRecipes, bakeryLots, bakeryQa, navigate } = useScace();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const qaHoldCount = bakeryQa.filter((q) => q.status === "QA_HOLD").length;

  const costMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof computeBakeryBatchCosting>>();
    for (const b of bakeryBatches) {
      m.set(b.id, computeBakeryBatchCosting(b, bakeryRecipes, bakeryLots));
    }
    return m;
  }, [bakeryBatches, bakeryRecipes, bakeryLots]);

  const metricsArr = Array.from(costMap.values());
  const avgYield =
    metricsArr.length > 0
      ? metricsArr.reduce((s, c) => s + c.yieldPct, 0) / metricsArr.length
      : 100;
  const totalCost = metricsArr.reduce((s, c) => s + c.totalCost, 0);
  const totalScrapRework = metricsArr.reduce((s, c) => s + c.scrapCost + c.reworkCost, 0);
  const overrideCount = bakeryBatches.filter((b) => Boolean(b.shortageOverride)).length;

  const filtered = useMemo(() => {
    return bakeryBatches.filter((b) => {
      if (statusFilter === "BAKING" && !(b.status === "BAKING" || b.status === "IN_OVEN")) return false;
      if (statusFilter !== "ALL" && statusFilter !== "BAKING" && b.status !== statusFilter) return false;
      const hay = `${b.id} ${b.product} ${b.recipeId} ${b.flourLot} ${b.station} ${b.baker} ${b.source}`.toLowerCase();
      return hay.includes(query.trim().toLowerCase());
    });
  }, [bakeryBatches, query, statusFilter]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bakery Batches & Bake Records"
        subtitle="Real-world Batch IDs, ingredient lot check-off, stage checklists, manual final checks, and post-bake QA sign-offs."
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("b-qa")}>
              <ClipboardCheck className="h-3.5 w-3.5" />
              Open QA Gate ({qaHoldCount})
            </Button>
            <Button onClick={() => navigate("b-new-batch")}>
              <Plus className="h-3.5 w-3.5" />
              New Batch
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Avg First-Pass Yield"
          value={`${avgYield.toFixed(1)}%`}
          statusTag={avgYield >= 97 ? "ON TARGET" : "VARIANCE"}
          statusTone={avgYield >= 97 ? "success" : "warning"}
          subtext={`Across ${bakeryBatches.length} bake records`}
        />
        <KpiCard
          label="Total Batch Cost"
          value={formatCurrency(totalCost)}
          statusTag="MAT + LAB + OVH"
          statusTone="info"
          subtext="Open & completed runs"
        />
        <KpiCard
          label="Scrap & Rework Impact"
          value={formatCurrency(totalScrapRework)}
          statusTag={totalScrapRework > 0 ? "LOGGED LOSS" : "CLEAN"}
          statusTone={totalScrapRework > 0 ? "destructive" : "success"}
          subtext="Tracked across all hearths"
        />
        <KpiCard
          label="Shortage Overrides"
          value={String(overrideCount)}
          statusTag={overrideCount > 0 ? "SUPERVISOR" : "NONE"}
          statusTone={overrideCount > 0 ? "warning" : "neutral"}
          subtext="Audited short launches"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search batch, flour lot, recipe..."
            className="pl-8"
          />
        </div>
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="ALL">All ({bakeryBatches.length})</TabsTrigger>
            <TabsTrigger value="BAKING">Baking</TabsTrigger>
            <TabsTrigger value="PROOFING">Proofing</TabsTrigger>
            <TabsTrigger value="MIXING">Mixing</TabsTrigger>
            <TabsTrigger value="QUEUED">Queued</TabsTrigger>
            <TabsTrigger value="PAUSED">Paused</TabsTrigger>
            <TabsTrigger value="QA_HOLD">QA Hold</TabsTrigger>
            <TabsTrigger value="RELEASED">Released</TabsTrigger>
            <TabsTrigger value="CANCELLED">Cancelled</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title="No matching batches"
            description="Adjust your search term or status filter, or launch a new bake batch."
            actionLabel="Reset filters"
            onAction={() => {
              setQuery("");
              setStatusFilter("ALL");
            }}
          />
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch Code</TableHead>
                  <TableHead>Product &amp; Recipe</TableHead>
                  <TableHead>Target Profile</TableHead>
                  <TableHead>Primary Lot</TableHead>
                  <TableHead>Best Before</TableHead>
                  <TableHead className="text-right">Yield / Cost</TableHead>
                  <TableHead>Checklist</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((b) => {
                  const isHold = b.status === "QA_HOLD";
                  const isReleased = b.status === "RELEASED";
                  const matchingQa = bakeryQa.find((q) => q.batchId === b.id);
                  const cost = costMap.get(b.id);
                  const doneStages = b.stageLog.filter((s) => s.status === "DONE").length;

                  return (
                    <TableRow
                      key={b.id}
                      className="cursor-pointer"
                      onClick={() => navigate("b-batch-detail", b.id)}
                    >
                      <TableCell className="whitespace-nowrap">
                        <div className="font-mono font-semibold text-primary">{b.id}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {b.source === "STANDING" ? "Standing Run" : b.source} · {b.priority}
                          {b.splitFromBatchId ? ` · Split` : ""}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-foreground">{b.product}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {b.recipeId} · {b.yieldTarget} {b.unitLabel} · {b.station}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap tabular-nums">
                        {b.targetTempC} °C · {b.totalMinutes}m
                        {b.steamPulseSec > 0 ? ` · ${b.steamPulseSec}s steam` : ""}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="font-mono text-[11px] font-medium">{b.flourLot}</div>
                        {b.butterLot && (
                          <div className="font-mono text-[10px] text-muted-foreground">Butter {b.butterLot}</div>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] whitespace-nowrap">{b.bestBefore}</TableCell>
                      <TableCell className="text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                        {cost ? (
                          <>
                            <div className={cost.yieldPct < 97 ? "text-warning-fg font-semibold" : "text-foreground font-semibold"}>
                              {cost.yieldPct.toFixed(1)}%
                            </div>
                            <div className="text-[10px] text-muted-foreground">{formatCurrency(cost.totalCost)}</div>
                          </>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell
                        className="whitespace-nowrap"
                        onClick={(e) => {
                          if (isHold && matchingQa) {
                            e.stopPropagation();
                            navigate("b-qa-detail", matchingQa.id);
                          }
                        }}
                      >
                        {isReleased ? (
                          <span className="text-[11px] font-medium text-success">
                            Signed{b.qaSignedBy ? ` · ${b.qaSignedBy}` : ""}
                          </span>
                        ) : isHold ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning hover:underline">
                            QA Hold
                            <ArrowRight className="h-3 w-3" />
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {doneStages}/{b.stageLog.length} stages
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={b.status} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function BakeryBatchDetailPage({ batchId }: { batchId?: string }) {
  const {
    user,
    bakeryBatches,
    bakeryRecipes,
    bakeryLots,
    bakeryOvens,
    bakeryQa,
    logDamperVent,
    setBakeryBatchTemplate,
    updateBakeryBatchStage,
    verifyBakeryManifestItem,
    updateBakeryFinalCheck,
    pauseBakeryBatch,
    resumeBakeryBatch,
    cancelBakeryBatch,
    duplicateBakeryBatch,
    splitBakeryBatch,
    logBakeryScrapRework,
    updateBakeryBatchCostParams,
    unloadBatchToQa,
    startBakeryBatch,
    refreshAll,
    taskRefreshTick,
    navigate,
  } = useScace();
  const perms = resolveUserPermissions(user);
  const batch = bakeryBatches.find((b) => b.id === batchId) ?? bakeryBatches[0];
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);

  // Local draft states for modals & forms
  const [pauseOpen, setPauseOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitQty, setSplitQty] = useState(1);
  const [splitStation, setSplitStation] = useState("");
  const [stageDrafts, setStageDrafts] = useState<Record<number, string>>({});

  // Final check draft state
  const [fcCoreTemp, setFcCoreTemp] = useState("");
  const [fcAvgWeight, setFcAvgWeight] = useState("");
  const [fcHolding, setFcHolding] = useState<BakeryFinalCheck["holdingMode"]>("AMBIENT");
  const [fcPackCount, setFcPackCount] = useState("");
  const [fcBestBefore, setFcBestBefore] = useState("");
  const [fcNotes, setFcNotes] = useState("");

  useEffect(() => {
    if (!batch) return;
    setSplitQty(Math.max(1, Math.floor(batch.yieldTarget / 2)));
    setSplitStation(batch.station);
    setStageDrafts({});
    setFcCoreTemp(batch.finalCheck?.coreTempC !== undefined ? String(batch.finalCheck.coreTempC) : "");
    setFcAvgWeight(batch.finalCheck?.avgUnitWeightG !== undefined ? String(batch.finalCheck.avgUnitWeightG) : "");
    setFcHolding(batch.finalCheck?.holdingMode ?? "AMBIENT");
    setFcPackCount(batch.finalCheck?.packCount !== undefined ? String(batch.finalCheck.packCount) : "");
    setFcBestBefore(batch.finalCheck?.bestBefore ?? batch.bestBefore);
    setFcNotes(batch.finalCheck?.notes ?? "");
  }, [batch?.id]);

  if (!batch) return null;

  const isLocked = batch.status === "CANCELLED" || batch.status === "RELEASED";
  const costMetrics = computeBakeryBatchCosting(batch, bakeryRecipes, bakeryLots);
  const matchingQa = bakeryQa.find((q) => q.batchId === batch.id);
  const recipe = bakeryRecipes.find((r) => r.id === batch.recipeId);
  const activeTemplate: BakeryProductTemplate = batch.productTemplate ?? inferProductTemplate(recipe);
  const templateDef = PRODUCT_TEMPLATES[activeTemplate];

  const doneStages = batch.stageLog.filter((s) => s.status === "DONE").length;
  const stagePct = Math.round((doneStages / Math.max(1, batch.stageLog.length)) * 100);
  const verifiedIngredients = batch.manifest.filter((m) => m.checked).length;

  const handleSaveFinalCheck = (e: React.FormEvent) => {
    e.preventDefault();
    updateBakeryFinalCheck(batch.id, {
      coreTempC: fcCoreTemp.trim() === "" ? undefined : Number(fcCoreTemp),
      avgUnitWeightG: fcAvgWeight.trim() === "" ? undefined : Number(fcAvgWeight),
      holdingMode: fcHolding,
      packCount: fcPackCount.trim() === "" ? undefined : Math.max(1, Math.floor(Number(fcPackCount))),
      bestBefore: fcBestBefore || batch.bestBefore,
      notes: fcNotes.trim() || undefined,
    });
  };

  const handleDuplicate = () => {
    const dup = duplicateBakeryBatch(batch.id);
    if (dup) navigate("b-batch-detail", dup.id);
  };

  const handleSplitConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const child = splitBakeryBatch(batch.id, splitQty, splitStation);
    if (child) {
      setSplitOpen(false);
      navigate("b-batch-detail", child.id);
    }
  };

  const handlePauseConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    pauseBakeryBatch(batch.id, pauseReason);
    setPauseOpen(false);
    setPauseReason("");
  };

  const handleCancelConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (cancelReason.trim().length < 3) return;
    cancelBakeryBatch(batch.id, cancelReason);
    setCancelOpen(false);
    setCancelReason("");
  };

  const openPrintSheet = () => {
    setPrintDoc({
      type: "batch-traveler",
      title: `${batch.product} — Production & Box Label Sheet`,
      docCode: batch.id,
      facilityLabel: "SCACE BAKERY · PRODUCTION RECORD",
      subtitle: `${batch.station} · Formula ${batch.recipeId} · Lead ${batch.baker} · ${templateDef.label}`,
      meta: [
        { label: "Yield Target", value: `${batch.yieldTarget} ${batch.unitLabel}` },
        { label: "Target Bake", value: `${batch.targetTempC} °C · ${batch.totalMinutes} min` },
        { label: "Primary Lot", value: batch.flourLot },
        { label: "Best Before", value: batch.finalCheck?.bestBefore ?? batch.bestBefore },
        { label: "Storage / Holding", value: batch.finalCheck?.holdingMode ?? templateDef.defaultHolding },
        {
          label: "Manual Final Check",
          value:
            batch.finalCheck?.coreTempC !== undefined || batch.finalCheck?.avgUnitWeightG !== undefined
              ? `${batch.finalCheck?.coreTempC !== undefined ? `${batch.finalCheck.coreTempC}°C core` : "—"}${batch.finalCheck?.avgUnitWeightG !== undefined ? ` · ${batch.finalCheck.avgUnitWeightG}g avg` : ""}`
              : "Pending entry",
        },
      ],
      allergens: batch.allergens,
      tableTitle: "Ingredient Lot Verification & Weights",
      columns: ["Ingredient", "Actual / Assigned Lot", "Target", "Actual Wt", "Checked"],
      rows: batch.manifest.map((m) => [
        m.name,
        m.actualLotId ?? m.lotRef,
        m.qty,
        m.actualQty !== undefined ? `${m.actualQty}` : "—",
        m.checked ? `Yes (${m.verifiedAt ?? "ok"})` : "No",
      ]),
      checklist: batch.stageLog.map((s) => ({
        label: s.stage,
        detail: `${s.window} · ${s.reading}${s.timestamp ? ` (${s.checkedBy ?? "staff"} @ ${s.timestamp})` : ""}`,
        status: s.status,
      })),
      barcodeValue: batch.id,
      signatures: ["Lead Baker", "QA / Packing Sign-Off"],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${batch.product} — Production Record`}
        subtitle={`${batch.id} · ${batch.station} · Formula ${batch.recipeId} · Lead ${batch.baker}${batch.splitFromBatchId ? ` · Split from ${batch.splitFromBatchId}` : ""}`}
        meta={
          <div className="flex items-center gap-1.5">
            <StatusBadge status={batch.status} />
            <Badge variant="secondary">{templateDef.shortLabel}</Badge>
          </div>
        }
        backLabel="Back to Batches & Bake Records"
        onBack={() => navigate("b-batches")}
        actions={
          <>
            <Button variant="outline" onClick={openPrintSheet}>
              <Printer className="h-3.5 w-3.5" />
              Print Sheet / Label
            </Button>
            <Button variant="outline" onClick={handleDuplicate}>
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>
            {!isLocked && batch.yieldTarget > 1 && (
              <Button variant="outline" onClick={() => setSplitOpen(true)}>
                <Scissors className="h-3.5 w-3.5" />
                Split
              </Button>
            )}
            {!isLocked && batch.status === "QUEUED" && (
              <Button variant="outline" onClick={() => startBakeryBatch(batch.id)}>
                <Play className="h-3.5 w-3.5" />
                Start Run
              </Button>
            )}
            {!isLocked && batch.status === "PAUSED" && (
              <Button variant="outline" onClick={() => resumeBakeryBatch(batch.id)}>
                <Play className="h-3.5 w-3.5" />
                Resume
              </Button>
            )}
            {!isLocked && batch.status !== "PAUSED" && batch.status !== "QA_HOLD" && (
              <Button variant="outline" onClick={() => setPauseOpen(true)}>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </Button>
            )}
            {!isLocked && (
              <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setCancelOpen(true)}>
                <Ban className="h-3.5 w-3.5" />
                Cancel
              </Button>
            )}
            {batch.status === "QA_HOLD" && matchingQa ? (
              <Button onClick={() => navigate("b-qa-detail", matchingQa.id)}>
                <ClipboardCheck className="h-3.5 w-3.5" />
                Inspect in QA Gate
              </Button>
            ) : (
              !isLocked && (
                <Button onClick={() => unloadBatchToQa(batch.id, fcBestBefore || undefined)}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Send to QA
                </Button>
              )
            )}
          </>
        }
      />

      {batch.status === "PAUSED" && (
        <div className="flex items-center justify-between gap-3 rounded-[4px] border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <Pause className="h-4 w-4 text-warning" />
            <span>
              Batch paused: <span className="font-semibold">{batch.pausedReason ?? "Line hold"}</span>
            </span>
          </div>
          <Button size="sm" variant="outline" onClick={() => resumeBakeryBatch(batch.id)}>
            <Play className="h-3 w-3" />
            Resume Run
          </Button>
        </div>
      )}

      {batch.status === "CANCELLED" && (
        <div className="flex items-center justify-between gap-3 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <Ban className="h-4 w-4 text-destructive" />
            <span>
              Batch cancelled (read-only audit record): <span className="font-semibold">{batch.cancelReason ?? "Cancelled by operator"}</span>
            </span>
          </div>
          <Button size="sm" variant="outline" onClick={handleDuplicate}>
            <Copy className="h-3 w-3" />
            Duplicate to Re-run
          </Button>
        </div>
      )}

      {/* Static Recipe Target Profile KPIs (No live oven temperature telemetry) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Recipe Target Bake"
          value={`${batch.targetTempC} °C`}
          statusTag={`${batch.totalMinutes} MIN`}
          statusTone="secondary"
          subtext={
            batch.steamPulseSec > 0
              ? `Steam pulse ${batch.steamPulseSec}s · ${batch.hydrationPct}% hydr.`
              : `Dry heat · ${batch.hydrationPct}% hydr.`
          }
        />
        <KpiCard
          label="Batch Yield & Weight"
          value={`${batch.yieldTarget} ${batch.unitLabel}`}
          statusTag={`${batch.doughWeightKg} kg`}
          statusTone="info"
          subtext={`${batch.yieldDone} completed · Wave ${batch.wave}`}
        />
        <KpiCard
          label="Checklist Progress"
          value={`${doneStages} / ${batch.stageLog.length}`}
          statusTag={`${stagePct}% DONE`}
          statusTone={doneStages === batch.stageLog.length ? "success" : "warning"}
          subtext={`${verifiedIngredients}/${batch.manifest.length} ingredient lots verified`}
        />
        <KpiCard
          label="Shelf-Life & Holding"
          value={batch.finalCheck?.bestBefore ?? batch.bestBefore}
          statusTag={batch.finalCheck?.holdingMode ?? templateDef.defaultHolding}
          statusTone="tertiary"
          subtext={`Primary lot ${batch.flourLot}`}
        />
      </div>

      {/* Product Template Selector */}
      <Card>
        <CardContent className="p-3.5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-xs font-semibold text-foreground">Production Checklist Template</div>
            <div className="text-[11px] text-muted-foreground">{templateDef.description}</div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRODUCT_TEMPLATE_LIST.map((tpl) => {
              const active = tpl.id === activeTemplate;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => setBakeryBatchTemplate(batch.id, tpl.id)}
                  className={`rounded-[4px] border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-muted"
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Left 2 Columns: Lot Verification + Manual Final Check + Event Audit */}
        <div className="xl:col-span-2 space-y-4">
          {/* Ingredient Lot Verification & Actual Weight Check-Off */}
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>Ingredient Lot Verification &amp; Actual Weights</CardTitle>
                <CardDescription>
                  Check off weighed ingredients, select actual physical lot, and flag weight variance &gt; ±2%.
                </CardDescription>
              </div>
              <Badge variant={verifiedIngredients === batch.manifest.length ? "success" : "secondary"}>
                {verifiedIngredients}/{batch.manifest.length} Verified
              </Badge>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">OK</TableHead>
                    <TableHead>Ingredient</TableHead>
                    <TableHead>Actual Physical Lot</TableHead>
                    <TableHead className="text-right">Target</TableHead>
                    <TableHead className="text-right w-28">Actual Wt</TableHead>
                    <TableHead className="text-right">Variance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batch.manifest.map((m, idx) => {
                    const parsed = parseQtyNumber(m.qty);
                    const variance = computeWeightVariance(parsed.value, m.actualQty);
                    return (
                      <TableRow key={`${m.name}-${idx}`} className={m.checked ? "bg-success/5" : ""}>
                        <TableCell>
                          <input
                            type="checkbox"
                            disabled={isLocked}
                            checked={Boolean(m.checked)}
                            onChange={(e) =>
                              verifyBakeryManifestItem(batch.id, idx, { checked: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-border accent-primary cursor-pointer disabled:cursor-not-allowed"
                            aria-label={`Verify ${m.name}`}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-xs text-foreground">{m.name}</div>
                          {m.verifiedAt && (
                            <div className="font-mono text-[10px] text-muted-foreground">
                              {m.verifiedBy ?? "staff"} @ {m.verifiedAt}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <select
                            disabled={isLocked}
                            value={m.actualLotId ?? (bakeryLots.some((l) => l.id === m.lotRef) ? m.lotRef : "")}
                            onChange={(e) =>
                              verifyBakeryManifestItem(batch.id, idx, {
                                actualLotId: e.target.value || undefined,
                              })
                            }
                            className="h-7 w-44 rounded-[4px] border border-border bg-card px-2 font-mono text-[10px] disabled:opacity-60"
                          >
                            <option value="">{m.lotRef}</option>
                            {bakeryLots.map((lot) => (
                              <option key={lot.id} value={lot.id}>
                                {lot.id} ({lot.status === "QUARANTINE" ? "QUAR" : `${lot.qtyOnHand}${lot.unit}`})
                              </option>
                            ))}
                          </select>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {m.qty}
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            step="0.01"
                            min={0}
                            disabled={isLocked}
                            placeholder={parsed.value ? String(parsed.value) : "0.00"}
                            value={m.actualQty !== undefined ? m.actualQty : ""}
                            onChange={(e) => {
                              const raw = e.target.value;
                              verifyBakeryManifestItem(batch.id, idx, {
                                actualQty: raw === "" ? undefined : Number(raw),
                              });
                            }}
                            className="h-7 w-24 ml-auto text-right font-mono text-xs tabular-nums"
                          />
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {variance ? (
                            <Badge variant={variance.outOfTolerance ? "destructive" : "success"}>
                              {variance.outOfTolerance && <AlertTriangle className="h-2.5 w-2.5 mr-1" />}
                              {variance.pct > 0 ? `+${variance.pct}%` : `${variance.pct}%`}
                            </Badge>
                          ) : (
                            <span className="font-mono text-[10px] text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Manual Final Checks & Shelf-Life Label Entry */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-1.5">
                    <Tag className="h-4 w-4 text-primary" />
                    Manual Final Checks &amp; Shelf-Life Label
                  </CardTitle>
                  <CardDescription>
                    Log handheld probe core temp, average baked unit weight, holding mode, and best-before date.
                  </CardDescription>
                </div>
                {batch.finalCheck?.checkedAt && (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    Saved {batch.finalCheck.checkedAt} · {batch.finalCheck.checkedBy}
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveFinalCheck} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>Core Temp (°C, manual probe)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    disabled={isLocked}
                    placeholder="e.g. 94.5"
                    className="font-mono tabular-nums"
                    value={fcCoreTemp}
                    onChange={(e) => setFcCoreTemp(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Avg Unit Weight (g)</Label>
                  <Input
                    type="number"
                    step="1"
                    disabled={isLocked}
                    placeholder={recipe ? String(recipe.bakedWeightG) : "e.g. 420"}
                    className="font-mono tabular-nums"
                    value={fcAvgWeight}
                    onChange={(e) => setFcAvgWeight(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Holding / Storage Mode</Label>
                  <select
                    disabled={isLocked}
                    value={fcHolding}
                    onChange={(e) => setFcHolding(e.target.value as BakeryFinalCheck["holdingMode"])}
                    className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs disabled:opacity-60"
                  >
                    <option value="AMBIENT">Ambient (room temp)</option>
                    <option value="CHILLED">Chilled (0–4 °C)</option>
                    <option value="FROZEN">Frozen (−18 °C)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Pack / Box Count</Label>
                  <Input
                    type="number"
                    min={1}
                    disabled={isLocked}
                    placeholder="e.g. 12"
                    className="font-mono tabular-nums"
                    value={fcPackCount}
                    onChange={(e) => setFcPackCount(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Best-Before Label Date</Label>
                  <Input
                    type="date"
                    disabled={isLocked}
                    className="font-mono"
                    value={fcBestBefore}
                    onChange={(e) => setFcBestBefore(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Allergens</Label>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {batch.allergens.length > 0 ? (
                      batch.allergens.map((a) => (
                        <Badge key={a} variant="tertiary" className="text-[10px]">
                          {a}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">None declared</span>
                    )}
                  </div>
                </div>
                <div className="sm:col-span-3 space-y-1.5">
                  <Label>Packing / Label Notes</Label>
                  <Input
                    disabled={isLocked}
                    placeholder="e.g. Crust golden, allergen sticker verified on outer crates"
                    value={fcNotes}
                    onChange={(e) => setFcNotes(e.target.value)}
                  />
                </div>
                {!isLocked && (
                  <div className="sm:col-span-3 flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={openPrintSheet}>
                      <Printer className="h-3.5 w-3.5" />
                      Preview Label / Sheet
                    </Button>
                    <Button type="submit">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Save Final Checks
                    </Button>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Batch Event Log */}
          <Card>
            <CardHeader>
              <CardTitle>Batch Audit Trail</CardTitle>
              <CardDescription>Timestamped production, verification, and lifecycle events</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 max-h-60 overflow-y-auto">
              {batch.events.map((ev, i) => (
                <div
                  key={`${ev.time}-${i}`}
                  className="flex items-start gap-2.5 rounded-[4px] border border-border bg-background px-2.5 py-2 text-xs"
                >
                  <span className="font-mono text-[10px] font-semibold text-primary whitespace-nowrap pt-0.5">
                    {ev.time}
                  </span>
                  <span className="text-foreground">{ev.text}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Interactive Stage Checklist */}
        <Card className="h-fit">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Stage Checklist</CardTitle>
              <span className="font-mono text-[11px] font-semibold text-primary tabular-nums">{stagePct}%</span>
            </div>
            <CardDescription>
              {templateDef.label} · {batch.recipeId} · {batch.window}
            </CardDescription>
            <Progress value={stagePct} className="mt-1" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {batch.stageLog.map((s, idx) => {
              const draftReading = stageDrafts[idx] ?? s.reading;
              const isDone = s.status === "DONE";
              return (
                <div
                  key={`${s.stage}-${idx}`}
                  className={`rounded-[4px] border p-2.5 space-y-2 ${
                    isDone
                      ? "border-success/40 bg-success/5"
                      : s.status === "ACTIVE"
                        ? "border-primary/50 bg-primary/5"
                        : "border-border bg-background"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isLocked}
                        checked={isDone}
                        onChange={(e) =>
                          updateBakeryBatchStage(batch.id, idx, {
                            status: e.target.checked ? "DONE" : "ACTIVE",
                            reading: draftReading,
                          })
                        }
                        className="mt-0.5 h-4 w-4 rounded border-border accent-primary cursor-pointer disabled:cursor-not-allowed"
                      />
                      <div>
                        <div className={`text-xs font-semibold ${isDone ? "line-through text-muted-foreground" : "text-foreground"}`}>
                          {s.stage}
                        </div>
                        <div className="font-mono text-[10px] text-muted-foreground">{s.window}</div>
                      </div>
                    </label>
                    <StatusBadge status={s.status} />
                  </div>

                  <div className="flex gap-1.5">
                    <Input
                      disabled={isLocked}
                      value={draftReading}
                      placeholder={templateDef.readingHint}
                      onChange={(e) => setStageDrafts((prev) => ({ ...prev, [idx]: e.target.value }))}
                      onBlur={() => {
                        if (draftReading !== s.reading) {
                          updateBakeryBatchStage(batch.id, idx, { reading: draftReading });
                        }
                      }}
                      className="h-7 text-[11px]"
                    />
                    {!isLocked && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[10px] shrink-0"
                        onClick={() => updateBakeryBatchStage(batch.id, idx, { reading: draftReading })}
                      >
                        Log
                      </Button>
                    )}
                  </div>

                  {s.timestamp && (
                    <div className="font-mono text-[10px] text-muted-foreground">
                      Logged by {s.checkedBy ?? "staff"} @ {s.timestamp}
                    </div>
                  )}
                </div>
              );
            })}

            {!isLocked && batch.steamPulseSec > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                disabled={batch.damperVented}
                onClick={() => logDamperVent(batch.id)}
              >
                <Wind className="h-3.5 w-3.5" />
                {batch.damperVented ? "Damper Vent Logged" : "Log Manual Damper Vent"}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <BatchYieldCostPanel
        batchId={batch.id}
        unitLabel={batch.unitLabel}
        metrics={costMetrics}
        canEdit={!isLocked && (perms.executeStation || perms.launchBatch)}
        shortageOverride={batch.shortageOverride}
        onLogScrapRework={(entry) => logBakeryScrapRework(batch.id, entry)}
        onUpdateCostParams={(patch) => updateBakeryBatchCostParams(batch.id, patch)}
        onLotClick={() => navigate("b-inventory")}
      />

      <BatchConsumptionVarianceLoader batchId={batch.id} onConsumed={() => void refreshAll()} />

      <BatchTasksPanel
        batchId={batch.id}
        batchNumber={batch.id}
        refreshKey={taskRefreshTick}
      />

      {/* Pause Modal */}
      <Dialog open={pauseOpen} onOpenChange={setPauseOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pause Batch {batch.id}</DialogTitle>
            <DialogDescription>Temporarily hold this batch without losing any verified weights or readings.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePauseConfirm} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Pause Reason (optional)</Label>
              <Input
                placeholder="e.g. Waiting for deck oven turnover, chiller full"
                value={pauseReason}
                onChange={(e) => setPauseReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPauseOpen(false)}>Back</Button>
              <Button type="submit">
                <Pause className="h-3.5 w-3.5" />
                Pause Batch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Split Modal */}
      <Dialog open={splitOpen} onOpenChange={setSplitOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Split Batch {batch.id}</DialogTitle>
            <DialogDescription>
              Split part of this {batch.yieldTarget} {batch.unitLabel} run into a new batch ID (uses your Bakery Batch ID format).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSplitConfirm} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Child Batch Qty ({batch.unitLabel})</Label>
                <Input
                  type="number"
                  min={1}
                  max={Math.max(1, batch.yieldTarget - 1)}
                  className="font-mono"
                  value={splitQty}
                  onChange={(e) => setSplitQty(Math.max(1, Number(e.target.value) || 1))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Parent Remaining</Label>
                <div className="flex h-8 items-center rounded-[4px] border border-border bg-background px-2.5 font-mono text-xs font-semibold tabular-nums">
                  {Math.max(0, batch.yieldTarget - splitQty)} {batch.unitLabel}
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Assign Child Batch Station</Label>
              <select
                value={splitStation}
                onChange={(e) => setSplitStation(e.target.value)}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                {bakeryOvens.length === 0 ? (
                  <option value="">No ovens configured</option>
                ) : (
                  bakeryOvens.map((o) => (
                    <option key={o.id} value={o.equipment}>{o.equipment}</option>
                  ))
                )}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSplitOpen(false)}>Back</Button>
              <Button type="submit" disabled={splitQty < 1 || splitQty >= batch.yieldTarget}>
                <Scissors className="h-3.5 w-3.5" />
                Create Split Batch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cancel Modal */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Batch {batch.id}</DialogTitle>
            <DialogDescription>
              The batch record is preserved as read-only for traceability. Please enter a reason.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCancelConfirm} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Cancellation Reason (required)</Label>
              <Input
                required
                placeholder="e.g. Over-proofed batch, customer order cancelled"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>Keep Active</Button>
              <Button type="submit" variant="destructive" disabled={cancelReason.trim().length < 3}>
                <Ban className="h-3.5 w-3.5" />
                Confirm Cancel
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}

export function BakeryNewBatchPage() {
  const { user, bakeryRecipes, bakeryLots, bakeryOvens, formatBakeryBatchId, createBakeryBatch, navigate } = useScace();
  const [recipeId, setRecipeId] = useState(bakeryRecipes[0]?.id ?? "");
  const [productTemplate, setProductTemplate] = useState<BakeryProductTemplate>(() =>
    inferProductTemplate(bakeryRecipes[0]),
  );
  const [station, setStation] = useState(bakeryOvens[0]?.equipment ?? "");
  const [baker, setBaker] = useState(user.name !== "Signed Out" ? user.name : "");
  const [wave, setWave] = useState<BakeryBatch["wave"]>("Morning (07:30)");
  const [priority, setPriority] = useState<"STANDARD" | "RUSH">("STANDARD");
  const [yieldTarget, setYieldTarget] = useState(bakeryRecipes[0]?.defaultYield ?? 120);
  const [flourLot, setFlourLot] = useState(
    bakeryLots.find((l) => l.category === "FLOUR")?.id ?? bakeryLots[0]?.id ?? "",
  );
  const [taskAssignments, setTaskAssignments] = useState<BatchTaskAssignmentDraft[]>([]);

  const selectedRecipe = bakeryRecipes.find((r) => r.id === recipeId) ?? bakeryRecipes[0];
  const nextBatchId = formatBakeryBatchId(undefined, {
    recipe: selectedRecipe,
    wave,
  });
  const totalDoughKg = selectedRecipe
    ? ((Math.max(1, Number(yieldTarget) || 0) * selectedRecipe.unitWeightG) / 1000).toFixed(1)
    : "0.0";
  const bestBeforeEst = selectedRecipe
    ? addDaysFormatted(Math.max(1, Math.round(selectedRecipe.shelfLifeHours / 24)))
    : addDaysFormatted(2);

  const handleRecipeChange = (nextId: string) => {
    setRecipeId(nextId);
    const r = bakeryRecipes.find((x) => x.id === nextId);
    if (r) {
      setYieldTarget(r.defaultYield);
      setProductTemplate(inferProductTemplate(r));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createBakeryBatch({
      recipeId,
      station,
      baker: baker.trim() || (user.name !== "Signed Out" ? user.name : "Unassigned"),
      wave,
      yieldTarget: Math.max(1, Number(yieldTarget) || 60),
      flourLot,
      priority,
      productTemplate,
      taskAssignments,
    });
    navigate("b-batch-detail", created.id);
  };

  return (
    <div className="space-y-4">
      <BakeryBatchesPage />
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) navigate("b-batches");
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Bake Batch</DialogTitle>
            <DialogDescription>
              Launch a production run with your configurable Bakery Batch ID and product checklist template.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="flex items-center justify-between rounded-[4px] border border-primary/30 bg-primary/5 px-3 py-2">
              <span className="text-[11px] font-medium text-muted-foreground">Auto-Generated Batch ID</span>
              <span className="font-mono text-sm font-semibold text-primary">{nextBatchId}</span>
            </div>

            <div className="space-y-1.5">
              <Label>Recipe / Formula</Label>
              <select
                value={recipeId}
                onChange={(e) => handleRecipeChange(e.target.value)}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                {bakeryRecipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} · {r.name} (rev {r.revision})
                  </option>
                ))}
              </select>
              {selectedRecipe && (
                <div className="rounded-[4px] border border-border bg-background p-2.5 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <div className="text-[10px] text-muted-foreground uppercase">Total Weight</div>
                    <div className="font-mono font-semibold tabular-nums">{totalDoughKg} kg</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground uppercase">Best Before</div>
                    <div className="font-mono font-semibold">{bestBeforeEst}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground uppercase">Target Bake</div>
                    <div className="font-mono font-semibold">
                      {selectedRecipe.bakeTempC}°C · {selectedRecipe.bakeMinutes}m
                    </div>
                  </div>
                  <div className="col-span-3 flex flex-wrap items-center gap-1 pt-1 border-t border-border/60">
                    <span className="text-[10px] text-muted-foreground mr-1">Allergens:</span>
                    {selectedRecipe.allergens.map((a) => (
                      <Badge key={a} variant="tertiary" className="text-[9px]">
                        {a}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Product Checklist Template</Label>
              <select
                value={productTemplate}
                onChange={(e) => setProductTemplate(e.target.value as BakeryProductTemplate)}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                {PRODUCT_TEMPLATE_LIST.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.label} — {tpl.description.slice(0, 48)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Station / Oven Deck</Label>
                <select
                  value={station}
                  onChange={(e) => setStation(e.target.value)}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  {bakeryOvens.length === 0 ? (
                    <option value="">No ovens configured</option>
                  ) : (
                    bakeryOvens.map((o) => (
                      <option key={o.id} value={o.equipment}>
                        {o.equipment}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Bake Wave (Shift Code)</Label>
                <select
                  value={wave}
                  onChange={(e) => setWave(e.target.value as BakeryBatch["wave"])}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="Dawn (04:00)">Dawn (04:00) · D</option>
                  <option value="Morning (07:30)">Morning (07:30) · M</option>
                  <option value="Midday (11:00)">Midday (11:00) · A</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as "STANDARD" | "RUSH")}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="STANDARD">Standard</option>
                  <option value="RUSH">Rush Priority</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Lead Baker</Label>
                <Input value={baker} onChange={(e) => setBaker(e.target.value)} />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Target Yield ({selectedRecipe?.yieldUnit ?? "units"})</Label>
                <Input
                  type="number"
                  min={1}
                  className="font-mono"
                  value={yieldTarget}
                  onChange={(e) => setYieldTarget(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Primary Flour Lot</Label>
              <select
                value={flourLot}
                onChange={(e) => setFlourLot(e.target.value)}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs font-mono"
              >
                {bakeryLots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.id} · {l.ingredient} ({l.labSpec} · {l.qtyOnHand} {l.unit} on hand)
                  </option>
                ))}
              </select>
            </div>

            <BatchTaskAssignmentMatrix
              bomId={recipeId || null}
              onChange={setTaskAssignments}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => navigate("b-batches")}>
                Cancel
              </Button>
              <Button type="submit">
                <Flame className="h-3.5 w-3.5" />
                Launch {nextBatchId}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
