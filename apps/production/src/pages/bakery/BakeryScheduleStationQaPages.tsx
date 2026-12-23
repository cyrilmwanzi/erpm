import { useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flame,
  Play,
  ShieldAlert,
  Timer,
} from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Checkbox } from "@/src/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/src/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/src/components/ui/tabs";
import { Textarea } from "@/src/components/ui/textarea";

export function BakerySchedulePage() {
  const { bakeryOvens, bakeryBatches, navigate } = useScace();
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "STANDING" | "ORDER">("ALL");

  const filtered = bakeryBatches.filter((b) => {
    if (sourceFilter === "STANDING") return b.source === "STANDING";
    if (sourceFilter === "ORDER") return b.source !== "STANDING";
    return true;
  });

  const standingCount = bakeryBatches.filter((b) => b.source === "STANDING").length;
  const orderCount = bakeryBatches.filter((b) => b.source !== "STANDING").length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bake Schedule & Oven Decks"
        subtitle="Assign dough waves to deck ovens, rack ovens, and proofer chambers by departure window."
        actions={
          <Button onClick={() => navigate("b-station")}>
            <Play className="h-3.5 w-3.5" />
            Open Baker Queue
          </Button>
        }
      />

      {/* 4 Equipment Deck Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {bakeryOvens.map((ov) => (
          <Card
            key={ov.id}
            className="cursor-pointer hover:border-primary/50 transition-colors"
            onClick={() => ov.currentBatchId && navigate("b-batch-detail", ov.currentBatchId)}
          >
            <CardContent className="p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-foreground">{ov.equipment}</span>
                <StatusBadge status={ov.status} />
              </div>
              <div className="font-display text-xl font-bold tabular-nums text-foreground">
                {ov.humidityPct
                  ? `${ov.targetC} °C · ${ov.humidityPct}% RH`
                  : ov.id === "MIX-SPR-02"
                    ? "MIXING"
                    : `${ov.targetC} °C target`}
              </div>
              <div className="text-[11px] font-medium text-foreground">{ov.model}</div>
              <div className="text-[10px] text-muted-foreground font-mono">{ov.summaryText}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Equipment Schedule Table */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Equipment Schedule · Today</CardTitle>
            <CardDescription>04:00 – 16:00 EST · Click any wave row to open its production record</CardDescription>
          </div>
          <Tabs value={sourceFilter} onValueChange={(v) => setSourceFilter(v as typeof sourceFilter)}>
            <TabsList>
              <TabsTrigger value="ALL">All Waves ({bakeryBatches.length})</TabsTrigger>
              <TabsTrigger value="STANDING">Standing Daily ({standingCount})</TabsTrigger>
              <TabsTrigger value="ORDER">Order-Sourced ({orderCount})</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Equipment</TableHead>
                <TableHead>Wave Window</TableHead>
                <TableHead>Batch &amp; Recipe</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Target Profile</TableHead>
                <TableHead>Lead Baker</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((b) => (
                <TableRow key={b.id} className="cursor-pointer" onClick={() => navigate("b-batch-detail", b.id)}>
                  <TableCell className="font-mono text-[11px] font-semibold whitespace-nowrap">{b.station.split(" · ")[0]}</TableCell>
                  <TableCell className="font-mono text-[11px] tabular-nums whitespace-nowrap">{b.window}</TableCell>
                  <TableCell>
                    <div className="font-mono text-[11px] font-semibold text-primary">{b.id}</div>
                    <div className="text-xs font-medium text-foreground">{b.product}</div>
                  </TableCell>
                  <TableCell>
                    {b.source === "STANDING" ? (
                      <Badge variant="secondary">STANDING</Badge>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate("b-order-detail", b.orderId ?? b.source);
                        }}
                        className="font-mono text-[11px] font-semibold text-tertiary hover:underline cursor-pointer"
                      >
                        {b.source}
                      </button>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                    {b.targetTempC} °C{b.steamPulseSec > 0 ? ` · Steam ${b.steamPulseSec}s` : ""} · {b.totalMinutes}m
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{b.baker}</TableCell>
                  <TableCell><StatusBadge status={b.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function BakeryStationPage() {
  const {
    bakeryBatches,
    startBakeryBatch,
    startBulkFermentation,
    unloadBatchToQa,
    navigate,
  } = useScace();
  const [lastUnloaded, setLastUnloaded] = useState<string | null>(null);

  const active = bakeryBatches.filter((b) =>
    ["BAKING", "MIXING", "PROOFING", "IN_OVEN"].includes(b.status),
  );
  const queuedFromOrders = bakeryBatches.filter((b) => b.status === "QUEUED");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Baker & Mixing Station"
        subtitle="Touch-friendly kiosk queue for scaling ingredients, logging dough temperatures, and unloading ovens into QA Hold."
        actions={
          <Button
            onClick={() => {
              const target = bakeryBatches.find((b) => b.status === "BAKING");
              if (target) {
                unloadBatchToQa(target.id);
                setLastUnloaded(target.id);
              } else {
                navigate("b-qa");
              }
            }}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Send Unloaded Batches to QA
          </Button>
        }
      />

      {lastUnloaded && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-success/30 bg-success-bg/70 px-3.5 py-2.5 text-xs text-success-fg">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            Batch {lastUnloaded} unloaded and routed to Post-Bake QA Gate.
          </span>
          <Button size="sm" variant="outline" onClick={() => navigate("b-qa-detail", lastUnloaded)}>
            Open QA Inspection
          </Button>
        </div>
      )}

      {/* Active Dough & Oven Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {active.map((b) => (
          <Card key={b.id} className="flex flex-col">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-primary">{b.id}</span>
                  <StatusBadge status={b.status} />
                </div>
                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  {Math.max(1, b.totalMinutes - b.elapsedMinutes)}m LEFT
                </span>
              </div>
              <CardTitle className="mt-1 text-base">{b.product}</CardTitle>
              <CardDescription>
                {b.station} · {b.yieldTarget} {b.unitLabel}
                {b.allergens.includes("Sesame") || b.allergens.includes("Tree Nuts")
                  ? ` · Allergen: ${b.allergens.filter((a) => a !== "Wheat").join(", ")}`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 flex-1 flex flex-col justify-between">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-[4px] border border-border bg-background p-2.5">
                  <div className="text-[9px] font-mono uppercase text-muted-foreground">
                    {b.status === "MIXING" ? "TARGET DDT" : "TARGET BAKE"}
                  </div>
                  <div className="font-mono text-sm font-bold tabular-nums mt-0.5">{b.targetTempC} °C</div>
                </div>
                <div className="rounded-[4px] border border-border bg-background p-2.5">
                  <div className="text-[9px] font-mono uppercase text-muted-foreground">
                    {b.status === "MIXING" ? "TOTAL DOUGH" : "HYDRATION"}
                  </div>
                  <div className="font-mono text-sm font-bold tabular-nums mt-0.5">
                    {b.status === "MIXING" ? `${b.doughWeightKg} kg` : `${b.hydrationPct.toFixed(1)}%`}
                  </div>
                </div>
                <div className="rounded-[4px] border border-border bg-background p-2.5">
                  <div className="text-[9px] font-mono uppercase text-muted-foreground">
                    {b.status === "MIXING" ? "FLOUR LOT" : "STEAM PULSE"}
                  </div>
                  <div className="font-mono text-sm font-bold tabular-nums mt-0.5 truncate">
                    {b.status === "MIXING" ? b.flourLot : `${b.steamPulseSec} sec`}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="flex-1" onClick={() => navigate("b-batch-detail", b.id)}>
                  <Activity className="h-3.5 w-3.5" />
                  Open Batch Record
                </Button>
                {b.status === "MIXING" ? (
                  <Button className="flex-1" onClick={() => startBulkFermentation(b.id)}>
                    <Timer className="h-3.5 w-3.5" />
                    Start Bulk Fermentation
                  </Button>
                ) : (
                  <Button
                    className="flex-1"
                    onClick={() => {
                      unloadBatchToQa(b.id);
                      setLastUnloaded(b.id);
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Unload &amp; Route to QA
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Queued From Orders */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Queued From Orders ({queuedFromOrders.length})</CardTitle>
            <CardDescription>Cake &amp; pastry batches pushed from wholesale order production for the 14:00 drop window</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => navigate("b-order-detail", "BKO-4406")}>
            Open Order BKO-4406 <ArrowRight className="h-3 w-3" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {queuedFromOrders.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-dashed border-border p-4 text-xs text-muted-foreground">
              <span>No unstarted order-sourced batches in queue. Push line items from BKO-4406 to populate this queue.</span>
              <Button size="sm" variant="outline" onClick={() => navigate("b-order-detail", "BKO-4406")}>
                Go to BKO-4406
              </Button>
            </div>
          ) : (
            queuedFromOrders.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-border bg-background p-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary">{b.id}</span>
                    {b.orderId && <Badge variant="secondary">{b.orderId}</Badge>}
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="text-xs font-semibold text-foreground">
                    {b.product} · {b.yieldTarget} {b.unitLabel}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    {b.recipeId} · {b.station} · {b.targetTempC} °C
                    {b.allergens.includes("Tree Nuts") ? " · Allergen: Tree Nut" : ""}
                  </div>
                </div>
                <Button size="sm" onClick={() => startBakeryBatch(b.id)}>
                  <Play className="h-3 w-3" />
                  Start Batch
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function BakeryQaPage() {
  const { bakeryQa, navigate } = useScace();
  const awaitingCount = bakeryQa.filter((q) => q.status === "QA_HOLD").length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Post-Bake QA & Food Safety Gate"
        subtitle="Every baked batch must pass internal core-temperature, weight, allergen, and metal-detection checks before packing."
        meta={<Badge variant="warning">HACCP · CCP-2 BAKING &amp; COOLING</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle>Batches Awaiting Manager Release ({awaitingCount})</CardTitle>
          <CardDescription>{bakeryQa.length} total inspection records in queue</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch ID</TableHead>
                <TableHead>Baked Item</TableHead>
                <TableHead>Core Temp</TableHead>
                <TableHead>Avg Unit Weight</TableHead>
                <TableHead>Allergen / Swab</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Gate Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bakeryQa.map((q) => (
                <TableRow key={q.id} className="cursor-pointer" onClick={() => navigate("b-qa-detail", q.batchId)}>
                  <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{q.batchId}</TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{q.product}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {q.yieldLabel} · Unloaded {q.coolingMinutes}m ago
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] tabular-nums whitespace-nowrap">
                    {q.coreTempC.toFixed(1)} °C <span className="text-muted-foreground">(Target &lt;{q.targetCoreTempC} °C)</span>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] tabular-nums whitespace-nowrap">{q.avgWeightLabel}</TableCell>
                  <TableCell>
                    <Badge variant={q.allergenBadge.includes("SWAB") ? "destructive" : q.allergenBadge.includes("CLEAR") ? "success" : "tertiary"}>
                      {q.allergenBadge}
                    </Badge>
                  </TableCell>
                  <TableCell><StatusBadge status={q.status} /></TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button size="sm" variant={q.status === "QA_HOLD" ? "default" : "outline"}>
                      {q.allergenBadge.includes("SWAB") ? "Inspect Hold" : q.status === "RELEASED" ? "View Record" : "Inspect & Release"}
                      <ArrowRight className="h-3 w-3" />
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

export function BakeryQaDetailPage({ batchId }: { batchId?: string }) {
  const { bakeryQa, toggleBakeryQaCheck, setBakeryQaDisposition, navigate } = useScace();
  const qa = bakeryQa.find((q) => q.batchId === batchId || q.id === batchId) ?? bakeryQa[0];
  const [notes, setNotes] = useState(qa?.notes ?? "");
  const [inspector, setInspector] = useState(qa?.inspector ?? "S. Chen (QA Manager)");
  const [releasedBanner, setReleasedBanner] = useState(false);

  if (!qa) return null;

  const loggedCount = qa.checks.filter((c) => c.passed !== null).length;
  const allPassed = qa.checks.length > 0 && qa.checks.every((c) => c.passed === true);

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${qa.product} — Batch QA Inspection`}
        subtitle={`${qa.batchId} · CCP-2 Baking & Cooling · Unloaded ${qa.unloadedAt}`}
        meta={
          <>
            <StatusBadge status={qa.status} />
            <Badge variant="secondary">CCP-2 BAKING &amp; COOLING</Badge>
          </>
        }
        backLabel="Back to QA Gate Queue"
        onBack={() => navigate("b-qa")}
        actions={
          <Button variant="outline" onClick={() => navigate("b-recipe-detail", qa.recipeId)}>
            <BookOpen className="h-3.5 w-3.5" />
            Inspect Formula ({qa.recipeId})
          </Button>
        }
      />

      {releasedBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-success/30 bg-success-bg/70 px-3.5 py-2.5 text-xs text-success-fg">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            Batch {qa.batchId} approved and released for packing &amp; wholesale route loading.
          </span>
          <Button size="sm" variant="outline" onClick={() => navigate("b-qa")}>
            Return to QA Queue
          </Button>
        </div>
      )}

      {/* 4 Summary Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Recipe & Batch Yield" value={qa.yieldLabel} subtext={`${qa.recipeId} · Controlled`} />
        <KpiCard label="Flour & Butter Lots" value={qa.flourLot} subtext={qa.butterLot ? `Butter: ${qa.butterLot}` : "Single mill lot"} />
        <KpiCard label="Oven & Cooling Time" value={qa.station} subtext={`Unloaded ${qa.unloadedAt} · Best Before ${qa.bestBefore}`} />
        <KpiCard label="Baker Lead" value={qa.baker} subtext="Shift AM-01 · TERM-OVEN-01" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Post-Bake QA Verification Checklist</CardTitle>
              <CardDescription>Verify all critical control points before releasing batch to packing &amp; fulfillment</CardDescription>
            </div>
            <Badge variant={allPassed ? "success" : "warning"}>
              {loggedCount} / {qa.checks.length} CHECKS LOGGED
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {qa.checks.map((c) => (
              <label
                key={c.id}
                className="flex items-start justify-between gap-3 rounded-[4px] border border-border bg-background p-3 cursor-pointer hover:bg-surface-container"
              >
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    className="mt-0.5"
                    checked={c.passed === true}
                    onCheckedChange={() => toggleBakeryQaCheck(qa.id, c.id)}
                  />
                  <div>
                    <div className="text-xs font-semibold text-foreground">{c.title}</div>
                    <div className="text-[11px] text-muted-foreground">{c.detail}</div>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <div className="font-mono text-[11px] font-semibold text-foreground">
                    {c.measured} <span className="text-muted-foreground font-normal">({c.spec})</span>
                  </div>
                  <StatusBadge
                    status={c.passed === true ? "PASS" : c.passed === false ? "FAIL" : "PENDING"}
                    tone={c.passed === true ? "success" : c.passed === false ? "destructive" : "warning"}
                  />
                </div>
              </label>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Manager Sign-Off</CardTitle>
              <CardDescription>Signing off releases {qa.batchId} to Fulfillment &amp; Packing</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">QA Inspector</span>
                <select
                  value={inspector}
                  onChange={(e) => setInspector(e.target.value)}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option>S. Chen (QA Manager)</option>
                  <option>L. Moretti (Head Baker)</option>
                  <option>M. Dubois (Pastry Lead)</option>
                </select>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Inspection Notes</span>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  className="w-full"
                  onClick={() => {
                    setBakeryQaDisposition(qa.id, "RELEASED", notes, inspector);
                    setReleasedBanner(true);
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve &amp; Release Batch
                </Button>
                <Button
                  variant="outline"
                  className="w-full text-destructive"
                  onClick={() => {
                    setBakeryQaDisposition(qa.id, "REJECTED", notes, inspector);
                    setReleasedBanner(false);
                  }}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Escalate QA Hold
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Batch QA Timeline</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {qa.timeline.map((ev, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-xs border-b border-border/60 pb-2 last:border-0 last:pb-0">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <Clock className="h-3 w-3 text-outline shrink-0" />
                    {ev.label}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground tabular-nums shrink-0">{ev.time}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground px-1">
            <Flame className="h-3.5 w-3.5 text-tertiary shrink-0" />
            Releasing {qa.batchId} automatically clears dependent wholesale route holds.
          </div>
        </div>
      </div>
    </div>
  );
}
