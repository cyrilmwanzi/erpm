import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Package, ShieldAlert } from "lucide-react";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/src/components/ui/table";
import type { ItemMaterialCheckResult, MaterialRequirement } from "@/src/lib/materialCheck";

export function MaterialStatusBadge({ status }: { status: MaterialRequirement["status"] }) {
  switch (status) {
    case "SUFFICIENT":
      return <Badge variant="success">IN STOCK</Badge>;
    case "LOW_STOCK":
      return <Badge variant="warning">LOW AFTER RUN</Badge>;
    case "SHORTFALL":
      return <Badge variant="destructive">SHORTFALL</Badge>;
    case "QUARANTINE_ONLY":
      return <Badge variant="destructive">QUARANTINED</Badge>;
    case "MISSING_LOT":
      return <Badge variant="destructive">NO LOT</Badge>;
    case "UTILITY":
      return <Badge variant="secondary">UTILITY</Badge>;
  }
}

export function MaterialSummaryChip({
  result,
  onClick,
  expanded,
}: {
  result: ItemMaterialCheckResult;
  onClick?: () => void;
  expanded?: boolean;
}) {
  if (result.overallStatus === "MISSING_FORMULA") {
    return (
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1 cursor-pointer">
        <Badge variant="warning">NO FORMULA</Badge>
      </button>
    );
  }
  const hasShort = result.shortfallCount > 0;
  const isLow = !hasShort && result.lowStockCount > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-[4px] border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium hover:bg-surface-container cursor-pointer transition-colors"
      title="View scaled raw material requirements"
    >
      {expanded ? (
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      ) : (
        <ChevronRight className="h-3 w-3 text-muted-foreground" />
      )}
      {hasShort ? (
        <span className="flex items-center gap-1 text-destructive-fg font-semibold">
          <AlertTriangle className="h-3 w-3" />
          {result.shortfallCount} Short
        </span>
      ) : isLow ? (
        <span className="flex items-center gap-1 text-warning-fg font-semibold">
          <AlertTriangle className="h-3 w-3" />
          {result.lowStockCount} Low
        </span>
      ) : (
        <span className="flex items-center gap-1 text-success-fg font-semibold">
          <CheckCircle2 className="h-3 w-3" />
          Materials OK
        </span>
      )}
    </button>
  );
}

export function MaterialRequirementsTable({
  requirements,
  onLotClick,
  compact = false,
}: {
  requirements: MaterialRequirement[];
  onLotClick?: (lotId: string) => void;
  compact?: boolean;
}) {
  if (requirements.length === 0) {
    return (
      <div className="px-3 py-2 text-[11px] text-muted-foreground">
        No linked raw material lines found for this formula.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-[4px] border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className={compact ? "h-8 text-[10px]" : undefined}>Raw Material / Ingredient</TableHead>
            <TableHead className={compact ? "h-8 text-[10px]" : undefined}>Lot Ref</TableHead>
            <TableHead className={`text-right ${compact ? "h-8 text-[10px]" : ""}`}>Required</TableHead>
            <TableHead className={`text-right ${compact ? "h-8 text-[10px]" : ""}`}>Available</TableHead>
            <TableHead className={`text-right ${compact ? "h-8 text-[10px]" : ""}`}>Balance / Deficit</TableHead>
            <TableHead className={`text-right ${compact ? "h-8 text-[10px]" : ""}`}>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requirements.map((req) => (
            <TableRow key={req.key}>
              <TableCell className={compact ? "py-1.5 text-[11px]" : "text-xs"}>
                <div className="font-medium text-foreground">{req.name}</div>
                {req.usedByItems && req.usedByItems.length > 0 && (
                  <div className="text-[10px] text-muted-foreground truncate max-w-[260px]">
                    For: {req.usedByItems.join(", ")}
                  </div>
                )}
              </TableCell>
              <TableCell className={compact ? "py-1.5 text-[11px]" : "text-xs"}>
                {req.matchedLotId ? (
                  onLotClick ? (
                    <button
                      type="button"
                      onClick={() => onLotClick(req.matchedLotId!)}
                      className="font-mono text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      {req.matchedLotId}
                    </button>
                  ) : (
                    <span className="font-mono text-[10px] font-semibold text-foreground">{req.matchedLotId}</span>
                  )
                ) : req.status === "UTILITY" ? (
                  <span className="font-mono text-[10px] text-muted-foreground">House Supply</span>
                ) : (
                  <span className="font-mono text-[10px] text-destructive-fg">Unmatched</span>
                )}
                {req.quarantinedLotIds.length > 0 && (
                  <div className="font-mono text-[9px] text-destructive-fg">
                    Quarantined: {req.quarantinedLotIds.join(", ")}
                  </div>
                )}
              </TableCell>
              <TableCell className={`text-right font-mono tabular-nums whitespace-nowrap ${compact ? "py-1.5 text-[11px]" : "text-xs"}`}>
                {req.status === "UTILITY" ? `${req.requiredQty} ${req.unit}` : `${req.requiredQty} ${req.unit}`}
              </TableCell>
              <TableCell className={`text-right font-mono tabular-nums whitespace-nowrap ${compact ? "py-1.5 text-[11px]" : "text-xs"}`}>
                {req.status === "UTILITY" ? "∞" : `${req.availableQty} ${req.unit}`}
              </TableCell>
              <TableCell className={`text-right font-mono tabular-nums whitespace-nowrap ${compact ? "py-1.5 text-[11px]" : "text-xs"}`}>
                {req.status === "UTILITY" ? (
                  <span className="text-muted-foreground">Ready</span>
                ) : req.deficitQty > 0 ? (
                  <span className="font-semibold text-destructive-fg">-{req.deficitQty} {req.unit}</span>
                ) : (
                  <span className="text-muted-foreground">+{req.remainingQty} {req.unit}</span>
                )}
              </TableCell>
              <TableCell className={`text-right whitespace-nowrap ${compact ? "py-1.5" : ""}`}>
                <MaterialStatusBadge status={req.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function MaterialReadinessBanner({
  result,
  unqueuedCount,
  onOpenInventory,
  onLotClick,
  inventoryLabel = "Open Inventory & Lots",
}: {
  result: ItemMaterialCheckResult;
  unqueuedCount: number;
  onOpenInventory: () => void;
  onLotClick?: (lotId: string) => void;
  inventoryLabel?: string;
}) {
  const [showTable, setShowTable] = useState(result.shortfallCount > 0);

  if (unqueuedCount === 0) return null;

  const shortages = result.requirements.filter(
    (r) => r.status === "SHORTFALL" || r.status === "QUARANTINE_ONLY" || r.status === "MISSING_LOT",
  );
  const lowItems = result.requirements.filter((r) => r.status === "LOW_STOCK");

  if (shortages.length > 0) {
    return (
      <div className="rounded-[6px] border border-destructive/40 bg-destructive-bg/50 px-3.5 py-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5 text-xs text-destructive-fg">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">
                Raw Material Shortfall Alert — {shortages.length} material(s) insufficient for {unqueuedCount} unqueued work item(s):
              </span>{" "}
              <span className="font-mono text-[11px]">
                {shortages
                  .slice(0, 4)
                  .map((s) => `${s.name} (need ${s.requiredQty} ${s.unit}, short ${s.deficitQty} ${s.unit})`)
                  .join(" · ")}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button size="sm" variant="outline" onClick={() => setShowTable((p) => !p)}>
              {showTable ? "Hide Breakdown" : "View Breakdown"}
            </Button>
            <Button size="sm" variant="outline" onClick={onOpenInventory}>
              <Package className="h-3.5 w-3.5" />
              {inventoryLabel}
            </Button>
          </div>
        </div>
        {showTable && (
          <MaterialRequirementsTable
            requirements={result.requirements}
            onLotClick={onLotClick}
            compact
          />
        )}
      </div>
    );
  }

  if (lowItems.length > 0) {
    return (
      <div className="rounded-[6px] border border-warning/40 bg-warning-bg/60 px-3.5 py-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-warning-fg">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-medium">
              All required raw materials are available, but {lowItems.length} lot(s) will drop low after queueing ({lowItems.map((l) => l.name).join(", ")}).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button size="sm" variant="outline" onClick={() => setShowTable((p) => !p)}>
              {showTable ? "Hide Breakdown" : "View Breakdown"}
            </Button>
            <Button size="sm" variant="outline" onClick={onOpenInventory}>
              {inventoryLabel}
            </Button>
          </div>
        </div>
        {showTable && (
          <MaterialRequirementsTable
            requirements={result.requirements}
            onLotClick={onLotClick}
            compact
          />
        )}
      </div>
    );
  }

  return (
    <div className="rounded-[6px] border border-success/30 bg-success-bg/60 px-3.5 py-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-success-fg">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="font-medium">
            Raw materials ready — all {result.requirements.length} required material(s) in stock for {unqueuedCount} unqueued work item(s).
          </span>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setShowTable((p) => !p)}>
          {showTable ? "Hide Requirements" : "View Requirements"}
        </Button>
      </div>
      {showTable && (
        <MaterialRequirementsTable
          requirements={result.requirements}
          onLotClick={onLotClick}
          compact
        />
      )}
    </div>
  );
}
