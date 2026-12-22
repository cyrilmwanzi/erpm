import { useState } from "react";
import { AlertTriangle, ArrowRight, GitFork, ShieldAlert, Truck } from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { getRolePermissions } from "@/src/lib/permissions";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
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
import { Label } from "@/src/components/ui/label";
import { Textarea } from "@/src/components/ui/textarea";

export function LotRecallPanel({
  facility,
  lotId,
  lotLabel,
  currentStatus,
  onNavigateAway,
}: {
  facility: "factory" | "bakery";
  lotId: string;
  lotLabel: string;
  currentStatus: string;
  onNavigateAway?: () => void;
}) {
  const {
    user,
    factoryBatches,
    factoryOrders,
    qaInspections,
    fulfillments,
    bakeryBatches,
    bakeryOrders,
    bakeryQa,
    bakeryRoutes,
    quarantineLotCascade,
    navigate,
  } = useScace();

  const [quarantineOpen, setQuarantineOpen] = useState(false);
  const [reason, setReason] = useState("Supplier quality notification / preventive lot recall hold.");
  const perms = getRolePermissions(user.roleKey);

  // Reverse genealogy graph computation
  const isFactory = facility === "factory";

  const touchedBatches = isFactory
    ? factoryBatches
        .filter((b) => b.lotsConsumed.some((lc) => lc.lotId === lotId))
        .map((b) => ({ id: b.id, title: b.product, status: b.status, orderId: b.orderId }))
    : bakeryBatches
        .filter(
          (b) =>
            b.flourLot === lotId ||
            b.butterLot === lotId ||
            b.manifest.some((m) => m.lotRef.includes(lotId)),
        )
        .map((b) => ({ id: b.id, title: b.product, status: b.status, orderId: b.orderId }));

  const batchIdSet = new Set(touchedBatches.map((b) => b.id));

  const touchedQa = isFactory
    ? qaInspections
        .filter((q) => batchIdSet.has(q.batchId))
        .map((q) => ({ id: q.id, batchId: q.batchId, status: q.status, target: q.inspector }))
    : bakeryQa
        .filter((q) => q.flourLot === lotId || q.butterLot === lotId || batchIdSet.has(q.batchId))
        .map((q) => ({ id: q.id, batchId: q.batchId, status: q.status, target: q.inspector }));

  const orderIdsFromBatches = new Set(
    touchedBatches.map((b) => b.orderId).filter((id): id is string => Boolean(id)),
  );

  const touchedOrders = isFactory
    ? factoryOrders
        .filter((o) => orderIdsFromBatches.has(o.id) || o.reservedLots.some((rl) => rl.lotId === lotId))
        .map((o) => ({ id: o.id, customer: o.customer, status: o.status }))
    : bakeryOrders
        .filter(
          (o) =>
            orderIdsFromBatches.has(o.id) ||
            o.lineItems.some((li) => li.batchId && batchIdSet.has(li.batchId)),
        )
        .map((o) => ({ id: o.id, customer: o.customer, status: o.status }));

  const orderIdSet = new Set(touchedOrders.map((o) => o.id));

  const touchedFulfillment = isFactory
    ? fulfillments
        .filter((f) => orderIdSet.has(f.id) || f.pallets.some((p) => p.lotRef.includes(lotId)))
        .map((f) => ({ id: f.id, label: `${f.customer} (${f.carrier})`, status: f.status }))
    : bakeryRoutes
        .filter(
          (r) =>
            (r.blockingBatchId && batchIdSet.has(r.blockingBatchId)) ||
            r.orders.some((o) => orderIdSet.has(o.orderId) || (o.qaBatchId && batchIdSet.has(o.qaBatchId))),
        )
        .map((r) => ({ id: r.id, label: `${r.name} · ${r.van}`, status: r.status }));

  const totalImpacted =
    touchedBatches.length + touchedQa.length + touchedOrders.length + touchedFulfillment.length;

  const handleQuarantine = () => {
    quarantineLotCascade(facility, lotId, reason.trim() || "Preventive recall hold");
    setQuarantineOpen(false);
  };

  return (
    <Card className={currentStatus === "QUARANTINE" ? "border-destructive/50 bg-destructive-bg/15" : ""}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <GitFork className="h-4 w-4 text-primary" />
            Reverse Lot Recall &amp; Batch Genealogy
          </CardTitle>
          <CardDescription>
            Full downstream blast radius from <span className="font-mono font-semibold text-foreground">{lotId}</span>{" "}
            ({lotLabel}) — {totalImpacted} linked records found.
          </CardDescription>
        </div>
        <Button
          size="sm"
          variant={currentStatus === "QUARANTINE" ? "outline" : "destructive"}
          disabled={!perms.quarantineLot || currentStatus === "QUARANTINE"}
          title={
            !perms.quarantineLot
              ? "Requires QA Manager or Production Supervisor role"
              : currentStatus === "QUARANTINE"
                ? "Lot is already quarantined"
                : "Quarantine lot and flag downstream active batches & shipments"
          }
          onClick={() => setQuarantineOpen(true)}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          {currentStatus === "QUARANTINE" ? "Quarantined" : "Quarantine & Cascade Hold"}
        </Button>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {/* Batches */}
          <div className="rounded-[4px] border border-border bg-background p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                1. Batches ({touchedBatches.length})
              </span>
            </div>
            {touchedBatches.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No batches consumed this lot yet.</p>
            ) : (
              touchedBatches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    navigate(isFactory ? "f-batch-detail" : "b-batch-detail", b.id);
                    onNavigateAway?.();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[4px] border border-border bg-card px-2 py-1.5 text-left hover:border-primary/60 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-primary truncate">{b.id}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{b.title}</div>
                  </div>
                  <StatusBadge status={b.status} />
                </button>
              ))
            )}
          </div>

          {/* QA Checks */}
          <div className="rounded-[4px] border border-border bg-background p-2.5 space-y-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              2. QA Records ({touchedQa.length})
            </span>
            {touchedQa.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No QA inspections linked.</p>
            ) : (
              touchedQa.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    navigate(isFactory ? "f-qa-detail" : "b-qa-detail", isFactory ? q.batchId : q.id);
                    onNavigateAway?.();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[4px] border border-border bg-card px-2 py-1.5 text-left hover:border-primary/60 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-primary truncate">{q.id}</div>
                    <div className="text-[10px] text-muted-foreground truncate">Batch {q.batchId}</div>
                  </div>
                  <StatusBadge status={q.status} />
                </button>
              ))
            )}
          </div>

          {/* Orders */}
          <div className="rounded-[4px] border border-border bg-background p-2.5 space-y-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              3. Customer Orders ({touchedOrders.length})
            </span>
            {touchedOrders.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No customer orders impacted.</p>
            ) : (
              touchedOrders.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    navigate(isFactory ? "f-order-detail" : "b-order-detail", o.id);
                    onNavigateAway?.();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[4px] border border-border bg-card px-2 py-1.5 text-left hover:border-primary/60 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-primary truncate">{o.id}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{o.customer}</div>
                  </div>
                  <StatusBadge status={o.status} />
                </button>
              ))
            )}
          </div>

          {/* Shipments / Routes */}
          <div className="rounded-[4px] border border-border bg-background p-2.5 space-y-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              4. {isFactory ? "Shipments" : "Delivery Routes"} ({touchedFulfillment.length})
            </span>
            {touchedFulfillment.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">No outbound loads affected.</p>
            ) : (
              touchedFulfillment.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    navigate(isFactory ? "f-fulfillment-detail" : "b-fulfillment", isFactory ? f.id : undefined);
                    onNavigateAway?.();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[4px] border border-border bg-card px-2 py-1.5 text-left hover:border-primary/60 cursor-pointer"
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    <Truck className="h-3 w-3 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-primary truncate">{f.id}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{f.label}</div>
                    </div>
                  </div>
                  <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>

        {!perms.quarantineLot && (
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <AlertTriangle className="h-3.5 w-3.5 text-warning" />
            Switch role to <strong className="text-foreground">QA Manager</strong> or{" "}
            <strong className="text-foreground">Supervisor</strong> to execute a quarantine cascade.
          </div>
        )}
      </CardContent>

      <Dialog open={quarantineOpen} onOpenChange={setQuarantineOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-4 w-4" />
              Quarantine Lot {lotId} &amp; Cascade Holds
            </DialogTitle>
            <DialogDescription>
              This locks the lot from new batches and automatically flags{" "}
              <strong>{touchedBatches.length}</strong> batch(es) and{" "}
              <strong>{touchedFulfillment.length}</strong> outbound load(s) for hold review.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="recall-reason">Recall / Quarantine Rationale</Label>
            <Textarea
              id="recall-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setQuarantineOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleQuarantine}>
              Confirm Quarantine Cascade
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
