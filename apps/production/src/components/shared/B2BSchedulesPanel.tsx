import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scace/ui/select";
import { Switch } from "@scace/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { extractApiErrorMessage } from "@/src/lib/scaceApi";
import { getCompatibleUnitsForItem } from "@/src/lib/unitMath";
import type { BackendMaterialShortageItem } from "./MaterialShortageBlockerDialog";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

interface CustomerOption {
  id: string;
  name: string;
  companyName?: string | null;
}

interface ScheduleRecord {
  id: string;
  code: string;
  name: string;
  status: "ACTIVE" | "PAUSED" | "ENDED";
  daysOfWeek: number[];
  cutoffTime: string;
  targetReadyTime: string;
  autoCreateBatches: boolean;
  autoRetryOnRestock: boolean;
  nextRunDate?: string | null;
  lastGeneratedAt?: string | null;
  customer?: { id: string; name: string; companyName?: string | null };
  location?: { id: string; code: string; name: string };
  lines?: Array<{
    id: string;
    quantityDecimal: string | number;
    baseQuantityDecimal: string | number;
    item?: { id: string; sku: string; name: string; unitOfMeasure: string };
    unit?: { symbol: string } | null;
    bom?: { id: string; code: string; name: string } | null;
  }>;
}

interface ScheduleRunRecord {
  id: string;
  scheduleId: string;
  scheduledForDate: string;
  status: "GENERATED" | "BLOCKED_SHORTAGE" | "SKIPPED" | "COMPLETED" | "FAILED";
  attemptCount: number;
  errorMessage?: string | null;
  shortageSnapshot?: BackendMaterialShortageItem[] | null;
  schedule?: { code: string; name: string; customer?: { name: string } };
  order?: { orderNumber: string; status: string } | null;
  productionBatch?: { batchNumber: string; status: string } | null;
}

interface DraftScheduleLine {
  itemId: string;
  bomId: string;
  unitId: string;
  quantityDecimal: string;
}

export function B2BSchedulesPanel({
  onBatchGenerated,
}: {
  onBatchGenerated?: () => void;
}) {
  const { api, locations, catalogItems, units, unitConversions, connection, specs, bakeryRecipes } =
    useScace();

  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [runs, setRuns] = useState<ScheduleRunRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create form state
  const [name, setName] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [locationId, setLocationId] = useState(connection.branchId || "");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 3, 5]);
  const [cutoffTime, setCutoffTime] = useState("14:00");
  const [targetReadyTime, setTargetReadyTime] = useState("06:00");
  const [autoCreateBatches, setAutoCreateBatches] = useState(true);
  const [autoRetryOnRestock, setAutoRetryOnRestock] = useState(false);
  const [lines, setLines] = useState<DraftScheduleLine[]>([
    { itemId: "", bomId: "__default__", unitId: "__base__", quantityDecimal: "1" },
  ]);

  const bomOptions = [
    ...specs.map((s) => ({ id: s.id, itemId: s.itemId, label: `${s.code ?? s.id} · ${s.name}` })),
    ...bakeryRecipes.map((r) => ({ id: r.id, itemId: r.itemId, label: `${r.code ?? r.id} · ${r.name}` })),
  ];

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [schRes, runRes, custRes] = await Promise.all([
        api.b2BSchedules.listSchedules(),
        api.b2BSchedules.listRuns({ limit: "30" }),
        api.customers.listCustomers({ limit: 100 }).catch(() => ({ data: [] })),
      ]);
      const schList = Array.isArray(schRes) ? schRes : ((schRes as { data?: ScheduleRecord[] }).data ?? []);
      const runList = Array.isArray(runRes) ? runRes : ((runRes as { data?: ScheduleRunRecord[] }).data ?? []);
      const custRaw = Array.isArray(custRes)
        ? custRes
        : ((custRes as { items?: CustomerOption[]; data?: CustomerOption[] }).items ??
          (custRes as { data?: CustomerOption[] }).data ??
          []);
      setSchedules(schList as ScheduleRecord[]);
      setRuns(runList as ScheduleRunRecord[]);
      setCustomers(custRaw as CustomerOption[]);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to load B2B schedules."));
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!locationId && connection.branchId) {
      setLocationId(connection.branchId);
    }
  }, [connection.branchId, locationId]);

  const toggleDay = (day: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleGenerateDue = async () => {
    setGenerating(true);
    try {
      const res = (await api.b2BSchedules.generateDue({})) as {
        generated?: number;
        blockedShortage?: number;
        skipped?: number;
      };
      toast.success(
        `Processed due B2B runs: ${res.generated ?? 0} generated, ${res.blockedShortage ?? 0} blocked by shortage, ${res.skipped ?? 0} skipped.`,
      );
      await loadData();
      onBatchGenerated?.();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Failed to generate due B2B batches."));
    } finally {
      setGenerating(false);
    }
  };

  const handleRunNow = async (sch: ScheduleRecord) => {
    try {
      const res = (await api.b2BSchedules.runNow(sch.id, {})) as {
        blocked?: boolean;
        shortages?: BackendMaterialShortageItem[];
      };
      if (res.blocked) {
        toast.warning(
          `${sch.code} blocked due to ${res.shortages?.length ?? 0} raw material shortage(s). Check Run History.`,
        );
      } else {
        toast.success(`Generated order and batch for ${sch.code}.`);
        onBatchGenerated?.();
      }
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to run schedule."));
    }
  };

  const handleToggleStatus = async (sch: ScheduleRecord, next: "ACTIVE" | "PAUSED" | "ENDED") => {
    try {
      await api.b2BSchedules.setStatus(sch.id, { status: next });
      toast.success(`Schedule ${sch.code} marked ${next}.`);
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to update schedule status."));
    }
  };

  const handleRetryRun = async (runId: string) => {
    try {
      const res = (await api.b2BSchedules.retryRun(runId)) as {
        blocked?: boolean;
        shortages?: BackendMaterialShortageItem[];
      };
      if (res.blocked) {
        toast.warning(
          `Still blocked by ${res.shortages?.length ?? 0} shortage(s). Restock missing items first.`,
        );
      } else {
        toast.success("Run succeeded — order and batch generated with stock reserved.");
        onBatchGenerated?.();
      }
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Retry failed."));
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !customerId || !locationId || daysOfWeek.length === 0) {
      toast.error("Fill in schedule name, customer, location, and at least one day.");
      return;
    }
    const validLines = lines.filter((l) => l.itemId && (Number.parseFloat(l.quantityDecimal) || 0) > 0);
    if (validLines.length === 0) {
      toast.error("Add at least one product line with a positive decimal quantity.");
      return;
    }
    setSaving(true);
    try {
      await api.b2BSchedules.createSchedule({
        name: name.trim(),
        customerId,
        locationId,
        daysOfWeek,
        cutoffTime,
        targetReadyTime,
        autoCreateBatches,
        autoRetryOnRestock,
        lines: validLines.map((l) => ({
          itemId: l.itemId,
          bomId: l.bomId === "__default__" ? null : l.bomId,
          unitId: l.unitId === "__base__" ? null : l.unitId,
          quantityDecimal: l.quantityDecimal.trim(),
        })),
      });
      toast.success("Recurring B2B production schedule created.");
      setCreateOpen(false);
      setName("");
      setLines([{ itemId: "", bomId: "__default__", unitId: "__base__", quantityDecimal: "1" }]);
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Failed to create B2B schedule."));
    } finally {
      setSaving(false);
    }
  };

  const physicalItems = catalogItems.filter((i) => i.type !== "SERVICE");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <CalendarClock className="h-4 w-4 text-primary" />
              Recurring B2B Production Schedules
            </CardTitle>
            <CardDescription className="text-xs">
              Fixed customer production runs with automatic decimal inventory checks and batch creation.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void loadData()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button size="sm" variant="outline" onClick={() => void handleGenerateDue()} disabled={generating}>
              <Play className="h-3.5 w-3.5" />
              {generating ? "Running..." : "Generate Due Batches"}
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New B2B Schedule
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[11px]">Schedule</TableHead>
                <TableHead className="text-[11px]">Customer</TableHead>
                <TableHead className="text-[11px]">Days &amp; Window</TableHead>
                <TableHead className="text-[11px]">Items</TableHead>
                <TableHead className="text-[11px]">Next Run</TableHead>
                <TableHead className="text-[11px]">Status</TableHead>
                <TableHead className="text-[11px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedules.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-xs text-muted-foreground py-6">
                    No recurring B2B schedules configured yet.
                  </TableCell>
                </TableRow>
              ) : (
                schedules.map((sch) => (
                  <TableRow key={sch.id}>
                    <TableCell className="text-xs">
                      <div className="font-medium text-foreground">{sch.name}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">{sch.code}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {sch.customer?.companyName || sch.customer?.name || "—"}
                      <div className="text-[10px] text-muted-foreground">{sch.location?.code}</div>
                    </TableCell>
                    <TableCell className="text-xs font-mono">
                      <div>{sch.daysOfWeek.map((d) => DAY_LABELS[d]).join(", ")}</div>
                      <div className="text-[10px] text-muted-foreground">
                        Cut {sch.cutoffTime} · Ready {sch.targetReadyTime}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {(sch.lines ?? []).map((l) => (
                        <div key={l.id} className="font-mono text-[11px]">
                          {String(l.quantityDecimal)} {l.unit?.symbol ?? l.item?.unitOfMeasure}{" "}
                          <span className="font-sans text-muted-foreground">{l.item?.name}</span>
                        </div>
                      ))}
                    </TableCell>
                    <TableCell className="text-xs font-mono tabular-nums">
                      {sch.nextRunDate ? String(sch.nextRunDate).slice(0, 10) : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          sch.status === "ACTIVE"
                            ? "success"
                            : sch.status === "PAUSED"
                              ? "warning"
                              : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {sch.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap space-x-1">
                      {sch.status === "ACTIVE" && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => void handleRunNow(sch)}>
                            Run Now
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleToggleStatus(sch, "PAUSED")}
                            title="Pause schedule"
                          >
                            <Pause className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                      {sch.status === "PAUSED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleToggleStatus(sch, "ACTIVE")}
                        >
                          Resume
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Schedule Run History</CardTitle>
          <CardDescription className="text-xs">
            Tracks every generated B2B order/batch and highlights shortage-blocked runs ready for retry.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[11px]">Date</TableHead>
                <TableHead className="text-[11px]">Schedule</TableHead>
                <TableHead className="text-[11px]">Order / Batch</TableHead>
                <TableHead className="text-[11px]">Status / Shortages</TableHead>
                <TableHead className="text-[11px] text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-5">
                    No schedule runs recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                runs.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell className="font-mono text-xs tabular-nums">{run.scheduledForDate}</TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium">{run.schedule?.name ?? run.scheduleId}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {run.schedule?.code} · {run.schedule?.customer?.name}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-[11px]">
                      <div>{run.order?.orderNumber ?? "—"}</div>
                      <div className="text-muted-foreground">{run.productionBatch?.batchNumber ?? "—"}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge
                        variant={
                          run.status === "COMPLETED"
                            ? "success"
                            : run.status === "GENERATED"
                              ? "info"
                              : run.status === "BLOCKED_SHORTAGE" || run.status === "FAILED"
                                ? "destructive"
                                : "secondary"
                        }
                        className="text-[10px] mb-1"
                      >
                        {run.status === "BLOCKED_SHORTAGE" ? (
                          <AlertTriangle className="h-3 w-3 mr-1" />
                        ) : run.status === "COMPLETED" ? (
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                        ) : null}
                        {run.status}
                      </Badge>
                      {Array.isArray(run.shortageSnapshot) && run.shortageSnapshot.length > 0 && (
                        <div className="font-mono text-[10px] text-destructive-fg">
                          {run.shortageSnapshot
                            .slice(0, 3)
                            .map((s) => `${s.sku}: -${s.shortageBaseQtyDecimal} ${s.baseUnitSymbol}`)
                            .join(" · ")}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {(run.status === "BLOCKED_SHORTAGE" || run.status === "FAILED") && (
                        <Button size="sm" variant="outline" onClick={() => void handleRetryRun(run.id)}>
                          <RotateCcw className="h-3 w-3" />
                          Retry
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-xl p-4 gap-3">
          <DialogHeader>
            <DialogTitle className="text-sm">New Recurring B2B Schedule</DialogTitle>
            <DialogDescription className="text-xs">
              Define fixed recurring orders and link each product to a recipe/BOM for automatic batching.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateSchedule(e)} className="space-y-3 max-h-[68vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px]">Schedule Name *</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Morning Hotel Loaf Run"
                  className="h-8 text-xs"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">B2B Customer *</Label>
                <Select value={customerId} onValueChange={(v) => v && setCustomerId(v)}>
                  <SelectTrigger className="h-8 text-xs w-full">
                    <SelectValue placeholder="Select customer...">
                      {(() => {
                        const c = customers.find((x) => x.id === customerId);
                        return c ? c.companyName || c.name : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName || c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Production Location *</Label>
                <Select value={locationId} onValueChange={(v) => v && setLocationId(v)}>
                  <SelectTrigger className="h-8 text-xs w-full">
                    <SelectValue placeholder="Select location...">
                      {(() => {
                        const loc = locations.find((l) => l.id === locationId);
                        return loc ? `${loc.code} · ${loc.name}` : undefined;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.code} · {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Cut-off</Label>
                  <Input
                    type="time"
                    value={cutoffTime}
                    onChange={(e) => setCutoffTime(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Target Ready</Label>
                  <Input
                    type="time"
                    value={targetReadyTime}
                    onChange={(e) => setTargetReadyTime(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">Production Days *</Label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_LABELS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`rounded-[4px] border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      daysOfWeek.includes(idx)
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-2">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Scheduled Products
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      { itemId: "", bomId: "__default__", unitId: "__base__", quantityDecimal: "1" },
                    ])
                  }
                >
                  <Plus className="h-3 w-3" />
                  Add Line
                </Button>
              </div>
              {lines.map((line, idx) => {
                const picked = physicalItems.find((i) => i.id === line.itemId);
                const compatibleUnits = getCompatibleUnitsForItem(picked, units, unitConversions);
                const itemBoms = bomOptions.filter((b) => !picked || b.itemId === picked.id);
                return (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center rounded-[4px] border border-border p-2">
                    <div className="col-span-5">
                      <Select
                        value={line.itemId}
                        onValueChange={(v) =>
                          v &&
                          setLines((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, itemId: v, bomId: "__default__", unitId: "__base__" } : row,
                            ),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 text-xs w-full">
                          <SelectValue placeholder="Product...">
                            {picked ? `${picked.name} (${picked.sku})` : undefined}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {physicalItems.map((it) => (
                            <SelectItem key={it.id} value={it.id}>
                              {it.name} · {it.sku}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      <Input
                        type="number"
                        step="any"
                        min="0.000001"
                        value={line.quantityDecimal}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, quantityDecimal: e.target.value } : row,
                            ),
                          )
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <Select
                        value={line.unitId}
                        onValueChange={(v) =>
                          v &&
                          setLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, unitId: v } : row)),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 text-xs w-full">
                          <SelectValue>
                            {line.unitId === "__base__"
                              ? picked?.unitOfMeasure ?? "Base"
                              : compatibleUnits.find((u) => u.id === line.unitId)?.symbol ?? "Unit"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__base__">{picked?.unitOfMeasure ?? "Base"}</SelectItem>
                          {compatibleUnits.map((u) => (
                            <SelectItem key={u.id} value={u.id}>
                              {u.symbol}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      <Select
                        value={line.bomId}
                        onValueChange={(v) =>
                          v &&
                          setLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, bomId: v } : row)),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 text-xs w-full">
                          <SelectValue>
                            {line.bomId === "__default__"
                              ? "Auto BOM"
                              : itemBoms.find((b) => b.id === line.bomId)?.label ?? "BOM"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__default__">Auto BOM</SelectItem>
                          {itemBoms.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {b.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-1 text-right">
                      {lines.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 border-t border-border pt-2">
              <div className="flex items-center justify-between gap-2 rounded-[4px] border border-border px-2.5 py-2">
                <div>
                  <div className="text-xs font-medium">Auto-Create Batches</div>
                  <div className="text-[10px] text-muted-foreground">Reserve stock on run</div>
                </div>
                <Switch checked={autoCreateBatches} onCheckedChange={setAutoCreateBatches} />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-[4px] border border-border px-2.5 py-2">
                <div>
                  <div className="text-xs font-medium">Auto-Retry After Restock</div>
                  <div className="text-[10px] text-muted-foreground">Queue blocked runs</div>
                </div>
                <Switch checked={autoRetryOnRestock} onCheckedChange={setAutoRetryOnRestock} />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Creating..." : "Create Schedule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
