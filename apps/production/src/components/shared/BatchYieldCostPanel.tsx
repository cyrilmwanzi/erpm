import { useState } from "react";
import { DollarSign, Edit3, Plus, ShieldAlert, TrendingDown } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@scace/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { Textarea } from "@scace/ui/textarea";
import { formatCurrency, type BatchCostYieldMetrics } from "@/src/lib/productionMetrics";
import type { ScrapReworkEntry, ShortageOverrideLog } from "@/src/types/scace";

interface BatchYieldCostPanelProps {
  batchId: string;
  unitLabel: string;
  metrics: BatchCostYieldMetrics;
  canEdit: boolean;
  shortageOverride?: ShortageOverrideLog;
  onLogScrapRework: (entry: Omit<ScrapReworkEntry, "id" | "timestamp" | "loggedBy">) => void;
  onUpdateCostParams: (patch: { laborMinutes: number; laborRatePerHour: number; overheadCost: number }) => void;
  onLotClick?: (lotId: string) => void;
}

export function BatchYieldCostPanel({
  batchId,
  unitLabel,
  metrics,
  canEdit,
  shortageOverride,
  onLogScrapRework,
  onUpdateCostParams,
  onLotClick,
}: BatchYieldCostPanelProps) {
  const [logOpen, setLogOpen] = useState(false);
  const [editCostOpen, setEditCostOpen] = useState(false);

  const [entryType, setEntryType] = useState<"SCRAP" | "REWORK">("SCRAP");
  const [entryQty, setEntryQty] = useState("1");
  const [entryReason, setEntryReason] = useState("");
  const [entryCost, setEntryCost] = useState("");
  const [entryNotes, setEntryNotes] = useState("");

  const [laborMin, setLaborMin] = useState(String(metrics.laborMinutes));
  const [laborRate, setLaborRate] = useState(String(metrics.laborRatePerHour));
  const [overhead, setOverhead] = useState(String(metrics.overheadCost));

  const denom = Math.max(1, metrics.materialCost + metrics.laborCost + metrics.overheadCost + metrics.reworkCost);
  const matPct = Math.round((metrics.materialCost / denom) * 100);
  const labPct = Math.round((metrics.laborCost / denom) * 100);
  const ovhPct = Math.round((metrics.overheadCost / denom) * 100);
  const rwkPct = Math.max(0, 100 - matPct - labPct - ovhPct);

  const submitScrapRework = () => {
    const qty = Math.max(1, Math.round(Number(entryQty) || 0));
    const suggested =
      entryType === "SCRAP"
        ? Math.round(qty * metrics.unitMaterialCost * 100) / 100
        : Math.round(qty * metrics.unitMaterialCost * 0.35 * 100) / 100;
    const costImpact = entryCost.trim() !== "" ? Math.max(0, Number(entryCost) || 0) : suggested;
    if (!entryReason.trim()) return;
    onLogScrapRework({
      type: entryType,
      qty,
      reason: entryReason.trim(),
      costImpact,
      notes: entryNotes.trim() || undefined,
    });
    setEntryQty("1");
    setEntryReason("");
    setEntryCost("");
    setEntryNotes("");
    setLogOpen(false);
  };

  const openEditCosts = () => {
    setLaborMin(String(metrics.laborMinutes));
    setLaborRate(String(metrics.laborRatePerHour));
    setOverhead(String(metrics.overheadCost));
    setEditCostOpen(true);
  };

  const submitCostParams = () => {
    onUpdateCostParams({
      laborMinutes: Math.max(0, Number(laborMin) || 0),
      laborRatePerHour: Math.max(0, Number(laborRate) || 0),
      overheadCost: Math.max(0, Number(overhead) || 0),
    });
    setEditCostOpen(false);
  };

  return (
    <div className="space-y-4">
      {shortageOverride && (
        <div className="rounded-[6px] border border-warning/50 bg-warning-bg/70 px-3.5 py-2.5 flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 text-warning-fg shrink-0 mt-0.5" />
          <div className="text-xs text-warning-fg space-y-0.5">
            <div className="font-semibold">
              Launched Under Supervisor Shortage Override ({shortageOverride.overriddenBy} · {shortageOverride.timestamp})
            </div>
            <div>Reason: “{shortageOverride.reason}”</div>
            <div className="font-mono text-[10px]">
              Short materials: {shortageOverride.shortMaterials.join(" · ")}
            </div>
          </div>
        </div>
      )}

      {/* Yield & Cost KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">First-Pass Yield</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold tabular-nums">{metrics.yieldPct.toFixed(1)}%</span>
              <Badge variant={metrics.yieldPct >= 97 ? "success" : metrics.yieldPct >= 92 ? "warning" : "destructive"}>
                {metrics.goodUnits} / {metrics.plannedYield} {unitLabel}
              </Badge>
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-mono">
              {metrics.scrapUnits} scrap · {metrics.reworkUnits} rework
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">Total Batch Cost</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold tabular-nums">{formatCurrency(metrics.totalCost)}</span>
              <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-mono">
              Mat {formatCurrency(metrics.materialCost)} · Lab {formatCurrency(metrics.laborCost)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">Cost / Good Unit</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold tabular-nums">{formatCurrency(metrics.costPerGoodUnit)}</span>
              <span className="font-mono text-[10px] text-muted-foreground">/{unitLabel}</span>
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-mono">
              Mat {formatCurrency(metrics.unitMaterialCost)} · Ovh {formatCurrency(metrics.overheadCost)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">Scrap &amp; Rework Impact</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold tabular-nums text-destructive-fg">
                {formatCurrency(metrics.scrapCost + metrics.reworkCost)}
              </span>
              <TrendingDown className="h-3.5 w-3.5 text-destructive-fg" />
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-mono">
              Scrap {formatCurrency(metrics.scrapCost)} · Rwk {formatCurrency(metrics.reworkCost)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Stacked Cost Distribution Bar */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3">
          <div>
            <CardTitle className="text-sm">Batch Cost Breakdown</CardTitle>
            <CardDescription>
              Direct materials, labor ({metrics.laborMinutes} min @ {formatCurrency(metrics.laborRatePerHour)}/hr), overhead, and rework
            </CardDescription>
          </div>
          {canEdit && (
            <Button size="sm" variant="outline" onClick={openEditCosts}>
              <Edit3 className="h-3.5 w-3.5" />
              Edit Labor &amp; Overhead
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-container">
            <div className="bg-primary h-full" style={{ width: `${matPct}%` }} title={`Materials: ${matPct}%`} />
            <div className="bg-info h-full" style={{ width: `${labPct}%` }} title={`Labor: ${labPct}%`} />
            <div className="bg-warning h-full" style={{ width: `${ovhPct}%` }} title={`Overhead: ${ovhPct}%`} />
            <div className="bg-destructive h-full" style={{ width: `${rwkPct}%` }} title={`Rework: ${rwkPct}%`} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="flex items-center justify-between rounded-[4px] border border-border px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-primary" />
                Materials
              </span>
              <span className="font-mono font-semibold tabular-nums">{formatCurrency(metrics.materialCost)}</span>
            </div>
            <div className="flex items-center justify-between rounded-[4px] border border-border px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-info" />
                Labor
              </span>
              <span className="font-mono font-semibold tabular-nums">{formatCurrency(metrics.laborCost)}</span>
            </div>
            <div className="flex items-center justify-between rounded-[4px] border border-border px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-warning" />
                Overhead
              </span>
              <span className="font-mono font-semibold tabular-nums">{formatCurrency(metrics.overheadCost)}</span>
            </div>
            <div className="flex items-center justify-between rounded-[4px] border border-border px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-destructive" />
                Rework
              </span>
              <span className="font-mono font-semibold tabular-nums">{formatCurrency(metrics.reworkCost)}</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[4px] border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Material / Ingredient</TableHead>
                  <TableHead>Lot</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Unit Cost</TableHead>
                  <TableHead className="text-right">Line Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metrics.breakdown.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-4">
                      No costed material lines recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  metrics.breakdown.map((line) => (
                    <TableRow key={line.key}>
                      <TableCell className="text-xs font-medium">{line.name}</TableCell>
                      <TableCell>
                        {line.lotId && onLotClick ? (
                          <button
                            type="button"
                            onClick={() => onLotClick(line.lotId!)}
                            className="font-mono text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                          >
                            {line.lotId}
                          </button>
                        ) : (
                          <span className="font-mono text-[10px] text-muted-foreground">{line.lotId ?? "—"}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {line.qty} {line.unit}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(line.unitCost)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(line.totalCost)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Scrap & Rework Log */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3">
          <div>
            <CardTitle className="text-sm">Scrap &amp; Rework Log</CardTitle>
            <CardDescription>
              Track defective units, root-cause reasons, and cost variance on {batchId}
            </CardDescription>
          </div>
          {canEdit && (
            <Button size="sm" onClick={() => setLogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Log Scrap / Rework
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Logged By</TableHead>
                <TableHead className="text-right">Cost Impact</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.scrapReworkLog.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-6">
                    Zero scrap or rework logged — 100% clean run so far.
                  </TableCell>
                </TableRow>
              ) : (
                metrics.scrapReworkLog.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">{e.timestamp}</TableCell>
                    <TableCell>
                      <Badge variant={e.type === "SCRAP" ? "destructive" : "warning"}>{e.type}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {e.qty} {unitLabel}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium text-foreground">{e.reason}</div>
                      {e.notes && <div className="text-[10px] text-muted-foreground">{e.notes}</div>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{e.loggedBy}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-destructive-fg">
                      {formatCurrency(e.costImpact)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Log Scrap / Rework Modal */}
      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Log Scrap or Rework · {batchId}</DialogTitle>
            <DialogDescription>
              Recording scrap reduces good output count and updates batch yield and unit cost immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Event Type</Label>
                <Select value={entryType} onValueChange={(v) => setEntryType(v as "SCRAP" | "REWORK")}>
                  <SelectTrigger>
                    <SelectValue>
                      {entryType === "REWORK" ? "Rework (Recoverable)" : "Scrap (Discard)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SCRAP">Scrap (Discard)</SelectItem>
                    <SelectItem value="REWORK">Rework (Recoverable)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="sr-qty" className="text-xs">Qty ({unitLabel})</Label>
                <Input id="sr-qty" type="number" min={1} value={entryQty} onChange={(e) => setEntryQty(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="sr-reason" className="text-xs">Root-Cause Reason</Label>
              <Input
                id="sr-reason"
                value={entryReason}
                onChange={(e) => setEntryReason(e.target.value)}
                placeholder="e.g., Deck hot-spot char, bore overspec..."
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sr-cost" className="text-xs">
                Cost Impact (leave blank to auto-calc)
              </Label>
              <Input
                id="sr-cost"
                type="number"
                step="0.01"
                min={0}
                value={entryCost}
                onChange={(e) => setEntryCost(e.target.value)}
                placeholder={`Auto: ${formatCurrency(
                  (Math.max(1, Number(entryQty) || 1) * metrics.unitMaterialCost) * (entryType === "SCRAP" ? 1 : 0.35),
                )}`}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sr-notes" className="text-xs">Operator Notes (optional)</Label>
              <Textarea
                id="sr-notes"
                rows={2}
                value={entryNotes}
                onChange={(e) => setEntryNotes(e.target.value)}
                placeholder="Corrective action taken..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setLogOpen(false)}>Cancel</Button>
            <Button disabled={!entryReason.trim()} onClick={submitScrapRework}>
              Save Entry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Labor & Overhead Modal */}
      <Dialog open={editCostOpen} onOpenChange={setEditCostOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Labor &amp; Overhead</DialogTitle>
            <DialogDescription>Adjust direct labor minutes, hourly rate, and allocated overhead for {batchId}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="cost-min" className="text-xs">Labor Minutes</Label>
              <Input id="cost-min" type="number" min={0} value={laborMin} onChange={(e) => setLaborMin(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cost-rate" className="text-xs">Labor Rate ($/hr)</Label>
              <Input id="cost-rate" type="number" step="0.5" min={0} value={laborRate} onChange={(e) => setLaborRate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cost-ovh" className="text-xs">Overhead Allocation ($)</Label>
              <Input id="cost-ovh" type="number" step="1" min={0} value={overhead} onChange={(e) => setOverhead(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditCostOpen(false)}>Cancel</Button>
            <Button onClick={submitCostParams}>Update Costing</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
