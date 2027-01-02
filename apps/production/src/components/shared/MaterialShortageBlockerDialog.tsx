import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, Package, Scale } from "lucide-react";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { extractApiErrorMessage } from "@/src/lib/scaceApi";
import {
  formatQtyNumber,
  getCompatibleUnitsForItem,
  resolveUnitConversionFactor,
} from "@/src/lib/unitMath";

export interface BackendMaterialShortageItem {
  itemId: string;
  sku: string;
  name: string;
  locationCode?: string;
  unitSymbol?: string;
  baseUnitSymbol: string;
  requiredQtyDecimal?: string;
  requiredBaseQtyDecimal: string;
  scrapAllowanceBaseQtyDecimal?: string;
  availableBaseQtyDecimal: string;
  shortageBaseQtyDecimal: string;
  shortageQtyDecimal?: string;
}

export function extractShortagesFromApiError(err: unknown): BackendMaterialShortageItem[] {
  if (!err || typeof err !== "object") return [];
  const rec = err as {
    details?: { shortages?: BackendMaterialShortageItem[] };
    response?: { data?: { shortages?: BackendMaterialShortageItem[] } };
    body?: { shortages?: BackendMaterialShortageItem[] };
  };
  const list =
    rec.details?.shortages ??
    rec.response?.data?.shortages ??
    rec.body?.shortages ??
    [];
  return Array.isArray(list) ? list : [];
}

export function MaterialShortageBlockerDialog({
  open,
  onOpenChange,
  targetLabel,
  shortages,
  onOpenInventory,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetLabel: string;
  shortages: BackendMaterialShortageItem[];
  onOpenInventory?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl p-4 gap-3">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive-fg text-sm">
            <Lock className="h-4 w-4 shrink-0" />
            Batch Launch Blocked — Raw Material Shortage
          </DialogTitle>
          <DialogDescription className="text-xs">
            Cannot launch <span className="font-medium text-foreground">{targetLabel}</span> because{" "}
            {shortages.length} tracked material{shortages.length === 1 ? "" : "s"} lack sufficient
            unreserved stock. Replenish inventory and retry.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-64 overflow-y-auto rounded-[4px] border border-destructive/30">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-8 text-[10px]">Material</TableHead>
                <TableHead className="h-8 text-[10px] text-right">Required</TableHead>
                <TableHead className="h-8 text-[10px] text-right">Available</TableHead>
                <TableHead className="h-8 text-[10px] text-right">Shortage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shortages.map((s, idx) => (
                <TableRow key={`${s.itemId}-${idx}`}>
                  <TableCell className="py-1.5 text-xs">
                    <div className="font-medium text-foreground">{s.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{s.sku}</div>
                  </TableCell>
                  <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    {s.requiredBaseQtyDecimal} {s.baseUnitSymbol}
                  </TableCell>
                  <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    {s.availableBaseQtyDecimal} {s.baseUnitSymbol}
                  </TableCell>
                  <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums whitespace-nowrap text-destructive-fg font-semibold">
                    -{s.shortageBaseQtyDecimal} {s.baseUnitSymbol}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="gap-2 pt-1">
          {onOpenInventory && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onOpenInventory();
              }}
            >
              <Package className="h-3.5 w-3.5" />
              Open Inventory
            </Button>
          )}
          <Button size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface BatchReservationSummary {
  id: string;
  itemId: string;
  sku: string;
  name: string;
  baseUnit: string;
  requiredBaseQtyDecimal: string;
  reservedBaseQtyDecimal: string;
  issuedBaseQtyDecimal: string;
}

export function FloorConsumptionVariancePanel({
  batchId,
  reservations,
  onConsumed,
}: {
  batchId: string;
  reservations: BatchReservationSummary[];
  onConsumed?: () => void;
}) {
  const { api, catalogItems, units, unitConversions, connection } = useScace();
  const [selectedItemId, setSelectedItemId] = useState(reservations[0]?.itemId ?? "");
  const [unitId, setUnitId] = useState("__base__");
  const [quantity, setQuantity] = useState("");
  const [varianceReason, setVarianceReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedReservation = reservations.find((r) => r.itemId === selectedItemId);
  const selectedItem = catalogItems.find((i) => i.id === selectedItemId);
  const compatibleUnits = getCompatibleUnitsForItem(selectedItem, units, unitConversions);
  const conv = selectedItem
    ? resolveUnitConversionFactor(
        unitId === "__base__" ? null : unitId,
        selectedItem.unitOfMeasure,
        units,
        unitConversions,
      )
    : { factor: 1, compatible: true, toUnit: null };

  const qtyNum = Number.parseFloat(quantity) || 0;
  const convertedBase = qtyNum * conv.factor;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId || qtyNum <= 0) {
      toast.error("Select a raw material and enter a positive decimal quantity.");
      return;
    }
    if (!conv.compatible) {
      toast.error("Selected unit is incompatible with this material's base unit.");
      return;
    }
    setSubmitting(true);
    try {
      await api.production.consumeMaterials(batchId, {
        lines: [
          {
            itemId: selectedItemId,
            locationId: connection.branchId || undefined,
            unitId: unitId === "__base__" ? null : unitId,
            quantityDecimal: quantity.trim(),
            varianceReason: varianceReason.trim() || undefined,
            reservationId: selectedReservation?.id ?? null,
          },
        ],
      });
      toast.success(
        `Recorded ${quantity.trim()} ${
          unitId === "__base__"
            ? selectedItem?.unitOfMeasure ?? ""
            : compatibleUnits.find((u) => u.id === unitId)?.symbol ?? ""
        } consumption.`,
      );
      setQuantity("");
      setVarianceReason("");
      onConsumed?.();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Failed to record raw material consumption."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Scale className="h-4 w-4 text-primary" />
          Raw Material Consumption &amp; Variance
        </CardTitle>
        <CardDescription className="text-xs">
          Log exact decimal measurements in any compatible unit and track planned vs. actual variance.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {reservations.length > 0 && (
          <div className="overflow-x-auto rounded-[4px] border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-8 text-[10px]">Material</TableHead>
                  <TableHead className="h-8 text-[10px] text-right">Planned</TableHead>
                  <TableHead className="h-8 text-[10px] text-right">Reserved</TableHead>
                  <TableHead className="h-8 text-[10px] text-right">Actual Issued</TableHead>
                  <TableHead className="h-8 text-[10px] text-right">Variance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reservations.map((res) => {
                  const planned = Number.parseFloat(res.requiredBaseQtyDecimal) || 0;
                  const issued = Number.parseFloat(res.issuedBaseQtyDecimal) || 0;
                  const variance = issued - planned;
                  const pct = planned > 0 ? (variance / planned) * 100 : 0;
                  return (
                    <TableRow key={res.id}>
                      <TableCell className="py-1.5 text-xs">
                        <div className="font-medium text-foreground">{res.name}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">{res.sku}</div>
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums">
                        {formatQtyNumber(planned)} {res.baseUnit}
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums">
                        {res.reservedBaseQtyDecimal} {res.baseUnit}
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums font-medium">
                        {formatQtyNumber(issued)} {res.baseUnit}
                      </TableCell>
                      <TableCell className="py-1.5 text-right whitespace-nowrap">
                        {issued === 0 ? (
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            Pending
                          </Badge>
                        ) : Math.abs(variance) < 0.0001 ? (
                          <Badge variant="success" className="font-mono text-[10px]">
                            <CheckCircle2 className="h-3 w-3 mr-0.5" />
                            On Target
                          </Badge>
                        ) : (
                          <Badge
                            variant={variance > 0 ? "warning" : "secondary"}
                            className="font-mono text-[10px]"
                          >
                            {variance > 0 ? (
                              <AlertTriangle className="h-3 w-3 mr-0.5" />
                            ) : null}
                            {variance > 0 ? "+" : ""}
                            {formatQtyNumber(variance)} ({pct > 0 ? "+" : ""}
                            {pct.toFixed(1)}%)
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-1 border-t border-border">
          <div className="sm:col-span-4 space-y-1">
            <Label className="text-[11px]">Material</Label>
            <Select
              value={selectedItemId}
              onValueChange={(v) => {
                if (v) {
                  setSelectedItemId(v);
                  setUnitId("__base__");
                }
              }}
            >
              <SelectTrigger className="h-8 text-xs w-full">
                <SelectValue placeholder="Select material...">
                  {selectedItem
                    ? `${selectedItem.name} (${selectedItem.sku})`
                    : selectedReservation?.name}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(reservations.length > 0
                  ? reservations.map((r) => ({ id: r.itemId, label: `${r.name} · ${r.sku}` }))
                  : catalogItems
                      .filter((i) => i.type !== "SERVICE")
                      .map((i) => ({ id: i.id, label: `${i.name} · ${i.sku}` }))
                ).map((opt) => (
                  <SelectItem key={opt.id} value={opt.id}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label className="text-[11px]">Decimal Qty</Label>
            <Input
              type="number"
              step="any"
              min="0.000001"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0.25"
              className="h-8 text-xs font-mono"
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label className="text-[11px]">Unit</Label>
            <Select value={unitId} onValueChange={(v) => v && setUnitId(v)}>
              <SelectTrigger className="h-8 text-xs w-full">
                <SelectValue>
                  {unitId === "__base__"
                    ? selectedItem?.unitOfMeasure ?? "Base"
                    : compatibleUnits.find((u) => u.id === unitId)?.symbol ?? "Unit"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__base__">
                  {selectedItem?.unitOfMeasure ?? "Base unit"}
                </SelectItem>
                {compatibleUnits.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.symbol} · {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label className="text-[11px]">Variance Note</Label>
            <Input
              value={varianceReason}
              onChange={(e) => setVarianceReason(e.target.value)}
              placeholder="Optional"
              className="h-8 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" className="w-full h-8 text-xs" disabled={submitting}>
              {submitting ? "Saving..." : "Log Issue"}
            </Button>
          </div>
          {qtyNum > 0 && selectedItem && (
            <div className="sm:col-span-12 text-[11px] font-mono text-muted-foreground">
              Deducts <span className="text-foreground font-semibold">{formatQtyNumber(convertedBase)} {selectedItem.unitOfMeasure}</span> from FEFO/FIFO inventory lot
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

interface RawBatchReservation {
  id: string;
  itemId: string;
  requiredQty?: number;
  reservedQty?: number;
  issuedQty?: number;
  requiredBaseQtyDecimal?: string | number | null;
  reservedBaseQtyDecimal?: string | number | null;
  issuedBaseQtyDecimal?: string | number | null;
  item?: { sku?: string; name?: string; unitOfMeasure?: string } | null;
  unit?: { symbol?: string } | null;
}

export function BatchConsumptionVarianceLoader({
  batchId,
  onConsumed,
}: {
  batchId: string;
  onConsumed?: () => void;
}) {
  const { api } = useScace();
  const [reservations, setReservations] = useState<BatchReservationSummary[]>([]);

  const loadReservations = useCallback(async () => {
    if (!batchId) return;
    try {
      const detail = (await api.production.getBatch(batchId)) as {
        reservations?: RawBatchReservation[];
      };
      const rows = Array.isArray(detail?.reservations) ? detail.reservations : [];
      setReservations(
        rows.map((r) => ({
          id: r.id,
          itemId: r.itemId,
          sku: r.item?.sku ?? r.itemId,
          name: r.item?.name ?? r.itemId,
          baseUnit: r.item?.unitOfMeasure ?? r.unit?.symbol ?? "unit",
          requiredBaseQtyDecimal: String(r.requiredBaseQtyDecimal ?? r.requiredQty ?? 0),
          reservedBaseQtyDecimal: String(r.reservedBaseQtyDecimal ?? r.reservedQty ?? 0),
          issuedBaseQtyDecimal: String(r.issuedBaseQtyDecimal ?? r.issuedQty ?? 0),
        })),
      );
    } catch {
      // Non-blocking: operator can still log ad-hoc decimal consumption against any catalog item
    }
  }, [api, batchId]);

  useEffect(() => {
    void loadReservations();
  }, [loadReservations]);

  return (
    <FloorConsumptionVariancePanel
      batchId={batchId}
      reservations={reservations}
      onConsumed={() => {
        void loadReservations();
        onConsumed?.();
      }}
    />
  );
}

