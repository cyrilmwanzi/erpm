import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, PackagePlus, Search } from "lucide-react";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { getRolePermissions } from "@/src/lib/permissions";
import {
  computeBakeryShortageBoard,
  computeFactoryShortageBoard,
  formatCurrency,
  type ConsolidatedShortageItem,
} from "@/src/lib/productionMetrics";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { MaterialStatusBadge } from "@/src/components/shared/MaterialReadinessBanner";
import { EmptyState } from "@/src/components/shared/EmptyState";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/src/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/src/components/ui/tabs";

export function ShortageBoardPage({ facility }: { facility: "factory" | "bakery" }) {
  const {
    user,
    factoryOrders,
    specs,
    lots,
    bakeryOrders,
    bakeryRecipes,
    bakeryLots,
    adjustFactoryLotQty,
    adjustBakeryLotQty,
    navigate,
  } = useScace();

  const perms = getRolePermissions(user.roleKey);
  const [filter, setFilter] = useState<"ALL" | "SHORTFALL" | "BLOCKED" | "LOW_STOCK">("ALL");
  const [query, setQuery] = useState("");
  const [receiveTarget, setReceiveTarget] = useState<ConsolidatedShortageItem | null>(null);
  const [receiveQty, setReceiveQty] = useState("");

  const items = useMemo(
    () =>
      facility === "bakery"
        ? computeBakeryShortageBoard(bakeryOrders, bakeryRecipes, bakeryLots)
        : computeFactoryShortageBoard(factoryOrders, specs, lots),
    [facility, factoryOrders, specs, lots, bakeryOrders, bakeryRecipes, bakeryLots],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "SHORTFALL" && item.status !== "SHORTFALL") return false;
      if (filter === "BLOCKED" && !(item.status === "QUARANTINE_ONLY" || item.status === "MISSING_LOT")) return false;
      if (filter === "LOW_STOCK" && item.status !== "LOW_STOCK") return false;
      if (!q) return true;
      const ordText = item.impactedOrders.map((o) => `${o.orderId} ${o.customer} ${o.itemName}`).join(" ");
      return `${item.name} ${item.sku ?? ""} ${item.matchedLotId ?? ""} ${ordText}`.toLowerCase().includes(q);
    });
  }, [items, filter, query]);

  const shortfallCount = items.filter((i) => i.status === "SHORTFALL").length;
  const blockedCount = items.filter((i) => i.status === "QUARANTINE_ONLY" || i.status === "MISSING_LOT").length;
  const impactedOrderSet = new Set(items.flatMap((i) => i.impactedOrders.map((o) => o.orderId)));
  const totalShortValue = items.reduce((s, i) => s + i.estimatedShortageCost, 0);

  const openReceive = (item: ConsolidatedShortageItem) => {
    setReceiveTarget(item);
    const suggested = item.deficitQty > 0 ? Math.ceil(item.deficitQty * 1.25) : 10;
    setReceiveQty(String(suggested));
  };

  const confirmReceive = () => {
    if (!receiveTarget?.matchedLotId) return;
    const qty = Math.max(0.1, Number(receiveQty) || 0);
    if (facility === "bakery") {
      adjustBakeryLotQty(receiveTarget.matchedLotId, qty);
    } else {
      adjustFactoryLotQty(receiveTarget.matchedLotId, qty);
    }
    toast.success(`Added ${qty} ${receiveTarget.unit} to ${receiveTarget.matchedLotId} (${receiveTarget.name}).`);
    setReceiveTarget(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Consolidated Shortage Board"
        subtitle={`Aggregated raw material demand across all open unqueued ${facility === "bakery" ? "bakery" : "factory"} orders. Receive stock directly to clear launch blocks.`}
        actions={
          <Button variant="outline" onClick={() => navigate(facility === "bakery" ? "b-inventory" : "f-inventory")}>
            Open Full Inventory
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Short Materials"
          value={String(shortfallCount)}
          statusTag={shortfallCount > 0 ? "BLOCKS LAUNCH" : "CLEAR"}
          statusTone={shortfallCount > 0 ? "destructive" : "success"}
          subtext="Demand exceeds usable stock"
        />
        <KpiCard
          label="Quarantined / Missing"
          value={String(blockedCount)}
          statusTag={blockedCount > 0 ? "HOLD" : "OK"}
          statusTone={blockedCount > 0 ? "warning" : "success"}
          subtext="No released lot available"
        />
        <KpiCard
          label="Impacted Orders"
          value={String(impactedOrderSet.size)}
          statusTag="OPEN DEMAND"
          statusTone={impactedOrderSet.size > 0 ? "info" : "neutral"}
          subtext="Orders awaiting stock"
        />
        <KpiCard
          label="Deficit Material Value"
          value={formatCurrency(totalShortValue)}
          statusTag="AT LOT COST"
          statusTone={totalShortValue > 0 ? "warning" : "success"}
          subtext="Estimated shortfall value"
        />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Cross-Order Material Requirements</CardTitle>
            <CardDescription>{filtered.length} material issue(s) across open work items</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter material, lot, order..."
                className="pl-8"
              />
            </div>
            <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
              <TabsList className="flex-wrap h-auto">
                <TabsTrigger value="ALL">All ({items.length})</TabsTrigger>
                <TabsTrigger value="SHORTFALL">Shortfalls ({shortfallCount})</TabsTrigger>
                <TabsTrigger value="BLOCKED">Quarantined / Missing ({blockedCount})</TabsTrigger>
                <TabsTrigger value="LOW_STOCK">Low After Run</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={items.length === 0 ? "All materials stocked" : "No matching shortages"}
                description={
                  items.length === 0
                    ? "Every unqueued work item across open orders has sufficient released stock."
                    : "Clear your search or filter tab to inspect all material issues."
                }
                icon={items.length === 0 ? CheckCircle2 : AlertTriangle}
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Material / Lot</TableHead>
                  <TableHead>Impacted Orders</TableHead>
                  <TableHead className="text-right">Combined Req</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead className="text-right">Deficit</TableHead>
                  <TableHead className="text-right">Est. Value</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.key}>
                    <TableCell>
                      <div className="font-medium text-xs text-foreground">{item.name}</div>
                      <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                        {item.matchedLotId ? (
                          <button
                            type="button"
                            onClick={() =>
                              facility === "bakery"
                                ? navigate("b-inventory")
                                : navigate("f-lot-detail", item.matchedLotId)
                            }
                            className="text-primary font-semibold hover:underline cursor-pointer"
                          >
                            {item.matchedLotId}
                          </button>
                        ) : (
                          <span className="text-destructive-fg">No active lot</span>
                        )}
                        {item.sku && <span>· {item.sku}</span>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1 max-w-[260px]">
                        {item.impactedOrders.map((ord, idx) => (
                          <button
                            key={`${ord.orderId}-${idx}`}
                            type="button"
                            onClick={() =>
                              navigate(facility === "bakery" ? "b-order-detail" : "f-order-detail", ord.orderId)
                            }
                            className="rounded-[3px] border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-primary hover:bg-surface-container cursor-pointer"
                            title={`${ord.customer} · ${ord.itemName} (${ord.qty} ${item.unit})`}
                          >
                            {ord.orderId}
                          </button>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {item.requiredQty} {item.unit}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {item.availableQty} {item.unit}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {item.deficitQty > 0 ? (
                        <span className="text-destructive-fg">-{item.deficitQty} {item.unit}</span>
                      ) : (
                        <span className="text-muted-foreground">+{item.remainingQty} {item.unit}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {item.estimatedShortageCost > 0 ? formatCurrency(item.estimatedShortageCost) : "—"}
                    </TableCell>
                    <TableCell>
                      <MaterialStatusBadge status={item.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      {item.matchedLotId && item.status !== "QUARANTINE_ONLY" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!perms.manageInventory}
                          title={!perms.manageInventory ? "Requires Inventory permission" : "Receive stock directly into this lot"}
                          onClick={() => openReceive(item)}
                        >
                          <PackagePlus className="h-3.5 w-3.5" />
                          Receive Stock
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(facility === "bakery" ? "b-inventory" : "f-inventory")}
                        >
                          Inspect Lot
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!receiveTarget} onOpenChange={(o) => !o && setReceiveTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Receive Stock · {receiveTarget?.matchedLotId}</DialogTitle>
            <DialogDescription>
              Log incoming quantity directly into {receiveTarget?.name} inventory to clear order launch blocks.
            </DialogDescription>
          </DialogHeader>
          {receiveTarget && (
            <div className="space-y-3">
              <div className="rounded-[4px] border border-border bg-surface-container/50 p-2.5 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Current usable stock:</span>
                  <span className="font-mono font-semibold">{receiveTarget.availableQty} {receiveTarget.unit}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Combined open demand:</span>
                  <span className="font-mono font-semibold">{receiveTarget.requiredQty} {receiveTarget.unit}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shortfall deficit:</span>
                  <span className="font-mono font-semibold text-destructive-fg">-{receiveTarget.deficitQty} {receiveTarget.unit}</span>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="recv-qty" className="text-xs">Quantity Received ({receiveTarget.unit})</Label>
                <Input
                  id="recv-qty"
                  type="number"
                  min={0.1}
                  step="0.1"
                  value={receiveQty}
                  onChange={(e) => setReceiveQty(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReceiveTarget(null)}>Cancel</Button>
            <Button onClick={confirmReceive}>Confirm Receipt</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
