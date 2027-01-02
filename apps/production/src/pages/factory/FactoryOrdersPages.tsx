import { Fragment, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, FileText, Flame, Plus, Printer, Search, Trash2 } from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { resolveUserPermissions, ROLE_DEFINITIONS } from "@/src/lib/permissions";
import { checkFactoryItemMaterials, checkFactoryOrderAggregateMaterials } from "@/src/lib/materialCheck";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { EmptyState } from "@/src/components/shared/EmptyState";
import { ShortageOverrideModal } from "@/src/components/shared/ShortageOverrideModal";
import {
  MaterialReadinessBanner,
  MaterialRequirementsTable,
  MaterialSummaryChip,
} from "@/src/components/shared/MaterialReadinessBanner";
import { PrintDocumentModal, type PrintableDocument } from "@/src/components/shared/PrintDocumentModal";
import { B2BSchedulesPanel } from "@/src/components/shared/B2BSchedulesPanel";
import { Badge } from "@scace/ui/badge";
import { Button } from "@scace/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@scace/ui/card";
import { Checkbox } from "@scace/ui/checkbox";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@scace/ui/tabs";
import type { FactoryOrder, FactoryOrderLineItem } from "@/src/types/scace";

export function FactoryOrdersPage() {
  const { connection, factoryOrders, factoryBatches, refreshAll, navigate } = useScace();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const openOrders = useMemo(
    () => factoryOrders.filter((o) => o.status !== "DISPATCHED"),
    [factoryOrders],
  );
  const pendingCount = openOrders.filter((o) => o.status === "PENDING_REVIEW").length;
  const activeCount = openOrders.filter((o) => o.status === "IN_PRODUCTION").length;
  const holdCount = openOrders.filter((o) => o.status === "QC_HOLD").length;
  const totalUnits = openOrders.reduce((s, o) => s + o.qty, 0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return openOrders.filter((o) => {
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (!q) return true;
      return `${o.id} ${o.customer} ${o.product} ${o.specId}`.toLowerCase().includes(q);
    });
  }, [openOrders, query, statusFilter]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Orders & Preorders"
        subtitle="Customer production orders, engineering spec locks, direct order-to-batch queueing, and readiness gates."
        actions={
          <Button variant="outline" onClick={() => navigate("f-dispatch")}>
            Open Dispatch Queue
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Total Open Volume"
          value={`${totalUnits.toLocaleString()} u`}
          statusTag={`${openOrders.length} ORDERS`}
          statusTone="info"
          subtext={connection.branchName ? `Active location: ${connection.branchName}` : "Across active work centers"}
        />
        <KpiCard
          label="Pending Review"
          value={String(pendingCount)}
          statusTag={pendingCount > 0 ? "NEEDS ACTION" : "CLEAR"}
          statusTone={pendingCount > 0 ? "warning" : "success"}
          subtext="Awaiting readiness gate"
        />
        <KpiCard
          label="In Production"
          value={String(activeCount)}
          statusTag={`${factoryBatches.filter((b) => b.status === "IN_PRODUCTION").length} BATCHES`}
          statusTone="info"
          subtext="Live on assembly cells"
        />
        <KpiCard
          label="QC Holds"
          value={String(holdCount)}
          statusTag={holdCount > 0 ? "BLOCKED" : "OK"}
          statusTone={holdCount > 0 ? "destructive" : "success"}
          subtext="Pending QA disposition"
        />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Production Orders</CardTitle>
            <CardDescription>{filtered.length} orders displayed</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by order, customer..."
                className="pl-8"
              />
            </div>
            <Tabs value={statusFilter} onValueChange={setStatusFilter}>
              <TabsList className="flex-wrap h-auto">
                <TabsTrigger value="ALL">All</TabsTrigger>
                <TabsTrigger value="PENDING_REVIEW">Pending</TabsTrigger>
                <TabsTrigger value="IN_PRODUCTION">Active</TabsTrigger>
                <TabsTrigger value="QC_HOLD">QC Hold</TabsTrigger>
                <TabsTrigger value="READY_TO_SHIP">Ready</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {filtered.length === 0 ? (
            <EmptyState
              actionLabel="Reset filters"
              onAction={() => {
                setQuery("");
                setStatusFilter("ALL");
              }}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Product &amp; Spec</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((o) => (
                  <TableRow
                    key={o.id}
                    className="cursor-pointer"
                    onClick={() => navigate("f-order-detail", o.id)}
                  >
                    <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{o.id}</TableCell>
                    <TableCell className="font-medium whitespace-nowrap">{o.customer}</TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground">{o.product}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">{o.specId}</div>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums whitespace-nowrap">
                      {o.qty} {o.unit}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] tabular-nums whitespace-nowrap">{o.dueDate}</TableCell>
                    <TableCell><StatusBadge status={o.priority} /></TableCell>
                    <TableCell><StatusBadge status={o.status} /></TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm">
                        Open <ArrowRight className="h-3 w-3" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <B2BSchedulesPanel onBatchGenerated={() => void refreshAll()} />
    </div>
  );
}

export function FactoryOrderDetailPage({ orderId }: { orderId?: string }) {
  const {
    connection,
    user,
    factoryOrders,
    factoryBatches,
    specs,
    lots,
    factorySettings,
    formatFactoryBatchPreview,
    updateFactoryOrderStatus,
    toggleFactoryOrderGate,
    addFactoryOrderLineItem,
    updateFactoryOrderLineItem,
    removeFactoryOrderLineItem,
    createFactoryBatch,
    dispatchOrderToPickup,
    navigate,
  } = useScace();
  const openOrders = factoryOrders.filter((o) => o.status !== "DISPATCHED");
  const order = openOrders.find((o) => o.id === orderId) ?? openOrders[0];
  const perms = resolveUserPermissions(user);

  const [launchOpen, setLaunchOpen] = useState(false);
  const [launchItem, setLaunchItem] = useState<FactoryOrderLineItem | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [expandedItemIds, setExpandedItemIds] = useState<string[]>([]);
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);

  const [station, setStation] = useState("");
  const [operator, setOperator] = useState(user.name !== "Signed Out" ? user.name : "");
  const [shift, setShift] = useState<"Shift A" | "Shift B">("Shift A");
  const [priority, setPriority] = useState<"RUSH" | "HIGH" | "NORMAL">(order?.priority ?? "NORMAL");
  const [targetQty, setTargetQty] = useState(order?.qty ?? 100);
  const [selectedLotId, setSelectedLotId] = useState(order?.reservedLots[0]?.lotId ?? lots[0]?.id ?? "");

  const [newSpecId, setNewSpecId] = useState(specs[0]?.id ?? "");
  const [newName, setNewName] = useState(specs[0]?.name ?? "");
  const [newQty, setNewQty] = useState(25);
  const [newUnit, setNewUnit] = useState("pcs");
  const [newStation, setNewStation] = useState("");

  const lineItems: FactoryOrderLineItem[] = useMemo(() => {
    if (!order) return [];
    if (order.lineItems && order.lineItems.length > 0) return order.lineItems;
    return [
      {
        id: `fli-${order.id}`,
        specId: order.specId,
        name: order.product,
        subtitle: `Spec ${order.specId}`,
        qty: order.qty,
        unit: order.unit,
        targetStation: "Production",
        status: "NOT_QUEUED",
      },
    ];
  }, [order]);

  const aggregateCheck = useMemo(
    () => checkFactoryOrderAggregateMaterials(lineItems, specs, lots),
    [lineItems, specs, lots],
  );
  const itemChecks = useMemo(() => {
    const map = new Map<string, ReturnType<typeof checkFactoryItemMaterials>>();
    for (const li of lineItems) {
      map.set(li.id, checkFactoryItemMaterials(li, specs, lots));
    }
    return map;
  }, [lineItems, specs, lots]);

  const newSpec = specs.find((s) => s.id === newSpecId);
  const addPreviewCheck = useMemo(
    () =>
      checkFactoryItemMaterials(
        { specId: newSpecId, qty: Math.max(1, Number(newQty) || 1), name: newName || newSpec?.name || "Work Item" },
        specs,
        lots,
      ),
    [newSpecId, newQty, newName, newSpec, specs, lots],
  );

  const launchSpecId = launchItem?.specId ?? order?.specId ?? "";
  const launchProduct = launchItem?.name ?? order?.product ?? "";
  const launchBomPreview = useMemo(
    () =>
      checkFactoryItemMaterials(
        { specId: launchSpecId, qty: Math.max(1, Number(targetQty) || 1), name: launchProduct },
        specs,
        lots,
      ),
    [launchSpecId, targetQty, launchProduct, specs, lots],
  );

  if (!order) return null;

  const unqueuedCount = lineItems.filter((li) => li.status === "NOT_QUEUED" && !li.batchId).length;
  const linkedBatches = factoryBatches.filter(
    (b) => b.orderId === order.id || lineItems.some((li) => li.batchId === b.id),
  );
  const allGatesDone = order.gates.every((g) => g.done);
  const nextStatus: FactoryOrder["status"] =
    order.status === "PENDING_REVIEW"
      ? "SCHEDULED"
      : order.status === "SCHEDULED"
        ? "IN_PRODUCTION"
        : order.status === "IN_PRODUCTION"
          ? "READY_TO_SHIP"
          : "DISPATCHED";

  const previewBatchId = formatFactoryBatchPreview(factorySettings);

  const toggleExpand = (id: string) => {
    setExpandedItemIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openLaunchModal = (item?: FactoryOrderLineItem) => {
    setLaunchItem(item ?? null);
    setTargetQty(item?.qty ?? order.qty);
    setStation(item?.targetStation ?? "");
    setPriority(order.priority);
    setSelectedLotId(order.reservedLots[0]?.lotId ?? lots[0]?.id ?? "");
    setLaunchOpen(true);
  };

  const executeFactoryLaunch = (overrideReason?: string) => {
    const created = createFactoryBatch({
      orderId: order.id,
      lineItemId: launchItem?.id,
      specId: launchSpecId,
      product: launchProduct,
      station,
      operator,
      shift,
      outputTarget: Math.max(1, Number(targetQty) || order.qty),
      priority,
      lotId: selectedLotId || undefined,
      deductQty: Math.max(1, Number(targetQty) || order.qty),
      deductBom: true,
      overrideReason,
    });
    if (!created) return;
    setOverrideOpen(false);
    setLaunchOpen(false);
    navigate("f-batch-detail", created.id);
  };

  const handleLaunchBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (launchBomPreview.shortfallCount > 0) {
      setOverrideOpen(true);
      return;
    }
    executeFactoryLaunch();
  };

  const handleOpenAdd = () => {
    const def = specs[0];
    setNewSpecId(def?.id ?? "");
    setNewName(def?.name ?? "");
    setNewQty(25);
    setNewUnit("pcs");
    setNewStation("");
    setAddOpen(true);
  };

  const handleAddWorkItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpec) return;
    const created = addFactoryOrderLineItem(order.id, {
      specId: newSpec.id,
      name: newName.trim() || newSpec.name,
      subtitle: `${newSpec.revision} · ${newSpec.category}`,
      qty: Math.max(1, Number(newQty) || 1),
      unit: newUnit.trim() || "pcs",
      targetStation: newStation,
    });
    if (created) setExpandedItemIds((prev) => [...prev, created.id]);
    setAddOpen(false);
  };

  const openPrintOrder = () => {
    setPrintDoc({
      type: "batch-traveler",
      title: `Production Order ${order.id} — ${order.customer}`,
      docCode: order.id,
      facilityLabel: connection.branchName || connection.orgName || "SCACE PRODUCTION",
      subtitle: `${order.product} · Spec ${order.specId}`,
      meta: [
        { label: "Customer", value: order.customer },
        { label: "Target Qty", value: `${order.qty} ${order.unit}` },
        { label: "Due Date", value: order.dueDate },
        { label: "Status", value: order.status.replace(/_/g, " ") },
      ],
      tableTitle: "Work Items & Linked Specs",
      columns: ["Work Item", "Spec", "Qty", "Batch / Status"],
      rows: lineItems.map((li) => [li.name, li.specId, `${li.qty} ${li.unit}`, li.batchId ? `${li.batchId} (${li.status})` : li.status]),
      checklist: order.gates.map((g) => ({
        label: g.label,
        detail: `Owner: ${g.owner}`,
        status: g.done ? "VERIFIED" : "OPEN",
      })),
      notes: order.notes,
      barcodeValue: order.id,
      signatures: ["Planner Approval", "Floor Lead Sign-Off"],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Order ${order.id} · ${order.customer}`}
        subtitle={`${order.product} · Spec ${order.specId} · Due ${order.dueDate}`}
        meta={
          <>
            {aggregateCheck.shortfallCount > 0 && (
              <Badge variant="destructive">{aggregateCheck.shortfallCount} BOM SHORT</Badge>
            )}
            <StatusBadge status={order.priority} />
            <StatusBadge status={order.status} />
          </>
        }
        backLabel="Back to Orders & Preorders"
        onBack={() => navigate("f-orders")}
        actions={
          <>
            <Button variant="outline" onClick={handleOpenAdd} disabled={!perms.launchBatch}>
              <Plus className="h-3.5 w-3.5" />
              Add Work Item
            </Button>
            <Button variant="outline" onClick={openPrintOrder}>
              <Printer className="h-3.5 w-3.5" />
              Print Sheet
            </Button>
            <Button variant="outline" onClick={() => navigate("f-spec-detail", order.specId)}>
              <FileText className="h-3.5 w-3.5" />
              Spec {order.specId}
            </Button>
            <Button
              variant="outline"
              disabled={!perms.launchBatch}
              title={!perms.launchBatch ? "Requires Supervisor or Planner role" : "Launch a tracked batch and auto-deduct BOM stock"}
              onClick={() => openLaunchModal()}
            >
              <Flame className="h-3.5 w-3.5" />
              Launch Batch
            </Button>
            {(order.orderType === "PREORDER" || order.orderType === "CUSTOM") &&
              order.status !== "DISPATCHED" &&
              order.status !== "READY_TO_SHIP" && (
                <Button
                  variant="outline"
                  disabled={!perms.launchBatch}
                  onClick={() => void dispatchOrderToPickup(order.id)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Dispatch to Pickup
                </Button>
              )}
            {order.status !== "DISPATCHED" && (
              <Button
                disabled={!perms.launchBatch}
                onClick={() => updateFactoryOrderStatus(order.id, nextStatus)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Advance to {nextStatus.replace(/_/g, " ")}
              </Button>
            )}
          </>
        }
      />

      {/* Order-wide BOM Material Readiness Alert */}
      <MaterialReadinessBanner
        result={aggregateCheck}
        unqueuedCount={unqueuedCount}
        onOpenInventory={() => navigate("f-shortages")}
        onLotClick={(lotId) => navigate("f-lot-detail", lotId)}
        inventoryLabel="Open Shortage Board"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Work Items to Produce ({lineItems.length})</CardTitle>
                  <CardDescription>
                    Linked engineering specs, scaled BOM raw material availability, and production batches
                  </CardDescription>
                </div>
                <StatusBadge status={unqueuedCount === 0 ? "READY" : "PENDING"} />
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Work Item &amp; Spec</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead>BOM Materials</TableHead>
                    <TableHead>Status &amp; Batch</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lineItems.map((li) => {
                    const mat = itemChecks.get(li.id) ?? checkFactoryItemMaterials(li, specs, lots);
                    const expanded = expandedItemIds.includes(li.id);
                    const canEdit = li.status === "NOT_QUEUED" && !li.batchId && perms.launchBatch;
                    return (
                      <Fragment key={li.id}>
                        <TableRow>
                          <TableCell>
                            <div className="font-medium text-foreground">{li.name}</div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <button
                                type="button"
                                onClick={() => navigate("f-spec-detail", li.specId)}
                                className="font-mono text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                              >
                                {li.specId}
                              </button>
                              <span className="text-[10px] text-muted-foreground">· {li.targetStation}</span>
                              {li.variantName && (
                                <span className="text-[10px] text-muted-foreground">· {li.variantName}</span>
                              )}
                            </div>
                            {li.addons && li.addons.length > 0 && (
                              <div className="text-[10px] text-foreground/80 mt-1">
                                Add-ons:{" "}
                                {li.addons
                                  .map((a) =>
                                    a.groupName ? `${a.groupName}: ${a.optionName}` : a.optionName,
                                  )
                                  .join(" · ")}
                              </div>
                            )}
                            {li.customNotes && (
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                Specs: {li.customNotes}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {canEdit ? (
                              <div className="inline-flex items-center justify-end gap-1">
                                <Input
                                  type="number"
                                  min={1}
                                  value={li.qty}
                                  onChange={(e) =>
                                    updateFactoryOrderLineItem(order.id, li.id, {
                                      qty: Math.max(1, Number(e.target.value) || 1),
                                    })
                                  }
                                  className="h-7 w-16 px-1.5 text-right font-mono text-xs tabular-nums"
                                  aria-label={`Quantity for ${li.name}`}
                                />
                                <span className="text-[11px] text-muted-foreground">{li.unit}</span>
                              </div>
                            ) : (
                              <span className="font-mono tabular-nums">
                                {li.qty} {li.unit}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <MaterialSummaryChip
                              result={mat}
                              expanded={expanded}
                              onClick={() => toggleExpand(li.id)}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge status={li.status} />
                              {li.batchId && (
                                <button
                                  type="button"
                                  onClick={() => navigate("f-batch-detail", li.batchId)}
                                  className="font-mono text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                                >
                                  {li.batchId}
                                </button>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {!li.batchId ? (
                                <>
                                  <Button
                                    size="sm"
                                    disabled={!perms.launchBatch}
                                    variant={mat.shortfallCount > 0 ? "outline" : "default"}
                                    onClick={() => openLaunchModal(li)}
                                  >
                                    <Plus className="h-3 w-3" />
                                    {mat.shortfallCount > 0 ? "Launch (Short)" : "Launch Batch"}
                                  </Button>
                                  {canEdit && (
                                    <Button
                                      size="icon-sm"
                                      variant="ghost"
                                      title="Remove work item"
                                      onClick={() => removeFactoryOrderLineItem(order.id, li.id)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive-fg" />
                                    </Button>
                                  )}
                                </>
                              ) : (
                                <Button size="sm" variant="ghost" onClick={() => navigate("f-batch-detail", li.batchId)}>
                                  Batch <ArrowRight className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                        {expanded && (
                          <TableRow className="bg-surface-container/40 hover:bg-surface-container/40">
                            <TableCell colSpan={5} className="p-3 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <div className="font-semibold text-foreground">
                                  Scaled BOM Materials for {li.qty} {li.unit} of {li.name}{" "}
                                  <span className="font-mono text-muted-foreground">({li.specId})</span>
                                </div>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => navigate("f-spec-detail", li.specId)}
                                >
                                  Open Engineering Spec <ArrowRight className="h-3 w-3" />
                                </Button>
                              </div>
                              <MaterialRequirementsTable
                                requirements={mat.requirements}
                                onLotClick={(lotId) => navigate("f-lot-detail", lotId)}
                                compact
                              />
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Readiness Gates</CardTitle>
                <StatusBadge status={allGatesDone ? "READY" : "PENDING"} />
              </div>
              <CardDescription>Toggle pre-release verification items before floor dispatch</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {order.gates.map((gate, idx) => (
                <label
                  key={gate.label}
                  className="flex items-center justify-between gap-3 rounded-[4px] border border-border bg-background px-3 py-2.5 cursor-pointer hover:bg-surface-container"
                >
                  <div className="flex items-center gap-2.5">
                    <Checkbox checked={gate.done} onCheckedChange={() => toggleFactoryOrderGate(order.id, idx)} />
                    <span className={gate.done ? "text-xs line-through text-muted-foreground" : "text-xs font-medium text-foreground"}>
                      {gate.label}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-muted-foreground shrink-0">{gate.owner}</span>
                </label>
              ))}

              <div className="mt-4 rounded-[4px] border border-border bg-surface-container/50 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Order Notes</div>
                <p className="mt-1 text-xs text-foreground">{order.notes}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Linked Production Batches ({linkedBatches.length})</CardTitle>
              <CardDescription>All EBR batches launched against {order.id}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {linkedBatches.length === 0 ? (
                <div className="text-xs text-muted-foreground py-3">
                  No batches launched for this order yet. Click <strong>Launch Batch</strong> on any work item above to deduct BOM stock and start production.
                </div>
              ) : (
                linkedBatches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => navigate("f-batch-detail", b.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-[4px] border border-border bg-background px-3 py-2 hover:border-primary/50 cursor-pointer"
                  >
                    <div className="text-left">
                      <div className="font-mono text-xs font-semibold text-primary">{b.id}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {b.product} · {b.station} · {b.outputDone}/{b.outputTarget} pcs
                      </div>
                    </div>
                    <StatusBadge status={b.status} />
                  </button>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Reserved Material Lots</CardTitle>
            <CardDescription>{order.qty} {order.unit} total order allocation</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lot</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.reservedLots.map((lot) => (
                  <TableRow
                    key={lot.lotId}
                    className="cursor-pointer"
                    onClick={() => navigate("f-lot-detail", lot.lotId)}
                  >
                    <TableCell>
                      <div className="font-mono font-semibold text-primary">{lot.lotId}</div>
                      <div className="text-[10px] text-muted-foreground truncate max-w-[140px]">{lot.material}</div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-[11px] tabular-nums whitespace-nowrap">{lot.qty}</TableCell>
                    <TableCell><StatusBadge status={lot.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Add Work Item Modal with Live BOM Preview */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Add Work Item to {order.id}</DialogTitle>
            <DialogDescription>
              Link a producible item to an engineering spec and quantity to verify BOM raw material stock.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddWorkItem} className="space-y-3.5 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Engineering Spec / BOM</Label>
                <select
                  value={newSpecId}
                  onChange={(e) => {
                    const next = specs.find((s) => s.id === e.target.value);
                    setNewSpecId(e.target.value);
                    if (next) setNewName(next.name);
                  }}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  {specs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id} · {s.name} ({s.revision})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Work Item Name</Label>
                <Input value={newName} onChange={(e) => setNewName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label>Quantity</Label>
                  <Input
                    type="number"
                    min={1}
                    className="font-mono"
                    value={newQty}
                    onChange={(e) => setNewQty(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Unit</Label>
                  <Input value={newUnit} onChange={(e) => setNewUnit(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Target Station / Cell</Label>
                <Input
                  value={newStation}
                  onChange={(e) => setNewStation(e.target.value)}
                  placeholder="Enter target station or work center"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>Live Required BOM Materials Check</Label>
                <Badge
                  variant={
                    addPreviewCheck.shortfallCount > 0
                      ? "destructive"
                      : addPreviewCheck.lowStockCount > 0
                        ? "warning"
                        : "success"
                  }
                >
                  {addPreviewCheck.shortfallCount > 0
                    ? `${addPreviewCheck.shortfallCount} SHORTFALL`
                    : addPreviewCheck.lowStockCount > 0
                      ? `${addPreviewCheck.lowStockCount} LOW AFTER RUN`
                      : "ALL MATERIALS IN STOCK"}
                </Badge>
              </div>
              <MaterialRequirementsTable requirements={addPreviewCheck.requirements} compact />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                <Plus className="h-3.5 w-3.5" />
                Add Work Item to Order
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Launch Batch from Order / Work Item Dialog (with Full BOM Deduction Preview) */}
      <Dialog open={launchOpen} onOpenChange={setLaunchOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              Launch Batch for {launchItem ? launchItem.name : order.id}
            </DialogTitle>
            <DialogDescription>
              Creates an Electronic Batch Record linked to {launchSpecId}, dispatches an operator task, and automatically deducts all matched BOM lots.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleLaunchBatch} className="space-y-3.5 overflow-y-auto pr-1">
            <div className="flex items-center justify-between rounded-[4px] border border-primary/30 bg-primary/5 px-3 py-2">
              <span className="text-[11px] font-medium text-muted-foreground">Next Auto-Generated Batch ID</span>
              <span className="font-mono text-sm font-semibold text-primary">{previewBatchId}</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Station / Cell</Label>
                <Input
                  value={station}
                  onChange={(e) => setStation(e.target.value)}
                  placeholder="Enter target work center"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Assigned Operator</Label>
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
                  <option value="Shift A">Shift A (06:00 – 14:00)</option>
                  <option value="Shift B">Shift B (14:00 – 22:00)</option>
                </select>
              </div>
              <div className="space-y-1.5">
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
              <div className="space-y-1.5 col-span-2">
                <Label>Batch Output Target ({launchItem?.unit ?? order.unit})</Label>
                <Input
                  type="number"
                  min={1}
                  className="font-mono"
                  value={targetQty}
                  onChange={(e) => setTargetQty(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>Automated BOM Material Deduction Preview</Label>
                <Badge
                  variant={
                    launchBomPreview.shortfallCount > 0
                      ? "destructive"
                      : launchBomPreview.lowStockCount > 0
                        ? "warning"
                        : "success"
                  }
                >
                  {launchBomPreview.shortfallCount > 0
                    ? `${launchBomPreview.shortfallCount} SHORTFALL`
                    : "READY TO DEDUCT"}
                </Badge>
              </div>
              <MaterialRequirementsTable requirements={launchBomPreview.requirements} compact />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLaunchOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                <Flame className="h-3.5 w-3.5" />
                Launch {previewBatchId}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ShortageOverrideModal
        open={overrideOpen}
        onOpenChange={setOverrideOpen}
        title="BOM Material Shortfall Gate"
        targetLabel={`${Math.max(1, Number(targetQty) || order.qty)}× ${launchProduct}`}
        shortRequirements={launchBomPreview.requirements.filter(
          (r) => r.status === "SHORTFALL" || r.status === "MISSING_LOT" || r.status === "QUARANTINE_ONLY",
        )}
        canOverride={perms.overrideShortage}
        roleLabel={ROLE_DEFINITIONS[user.roleKey ?? "SUPERVISOR"].label}
        onOpenShortages={() => {
          setOverrideOpen(false);
          setLaunchOpen(false);
          navigate("f-shortages");
        }}
        onConfirmOverride={(reason) => executeFactoryLaunch(reason)}
      />

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}
