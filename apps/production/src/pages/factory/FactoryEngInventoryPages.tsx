import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Minus,
  PackagePlus,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { resolveUserPermissions } from "@/src/lib/permissions";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { LotRecallPanel } from "@/src/components/shared/LotRecallPanel";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@scace/ui/tabs";
import type { EngineeringSpec, InventoryLot } from "@/src/types/scace";

export function FactoryEngineeringPage() {
  const { user, specs, createSpec, navigate } = useScace();
  const perms = resolveUserPermissions(user);
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const [newId, setNewId] = useState("SPEC-PUMP-40");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Hydraulic Assembly");
  const [newOwner, setNewOwner] = useState("R. Patel");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return specs.filter((s) => `${s.id} ${s.name} ${s.category} ${s.owner}`.toLowerCase().includes(q));
  }, [specs, query]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      toast.error("Spec name is required");
      return;
    }
    const cleanId = newId.trim().toUpperCase() || `SPEC-${Date.now().toString().slice(-4)}`;
    createSpec({
      id: cleanId,
      name: newName.trim(),
      revision: "Rev 1.0",
      category: newCategory.trim() || "Assembly",
      status: "DRAFT",
      updatedAt: "Dec 21, 2026",
      owner: newOwner.trim() || user.name,
      tolerances: [
        { param: "Primary Torque", nominal: "42.0 N·m", tol: "±1.5 N·m", method: "Digital Wrench" },
      ],
      bom: [
        { sku: "CMP-1001", material: "Machined Housing Core", qtyPerUnit: "1 ea", lotClass: "CRITICAL" },
      ],
    });
    setCreateOpen(false);
    setNewName("");
    navigate("f-spec-detail", cleanId);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Engineering & BOMs"
        subtitle="Controlled product revisions, dimensional tolerance tables, and scalable Bills of Materials."
        actions={
          <Button
            disabled={!perms.editSpecs}
            title={!perms.editSpecs ? "Requires Supervisor or Planner role" : "Create a new engineering specification"}
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            New Spec Revision
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search spec ID, assembly, owner..."
            className="pl-8"
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Specifications</CardTitle>
          <CardDescription>{filtered.length} controlled engineering revisions</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Spec ID</TableHead>
                <TableHead>Assembly Name</TableHead>
                <TableHead>Revision</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => (
                <TableRow key={s.id} className="cursor-pointer" onClick={() => navigate("f-spec-detail", s.id)}>
                  <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{s.id}</TableCell>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="font-mono text-[11px]">{s.revision}</TableCell>
                  <TableCell className="text-muted-foreground">{s.category}</TableCell>
                  <TableCell>{s.owner}</TableCell>
                  <TableCell className="font-mono text-[11px] tabular-nums">{s.updatedAt}</TableCell>
                  <TableCell><StatusBadge status={s.status} /></TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm">Open <ArrowRight className="h-3 w-3" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Engineering Spec</DialogTitle>
            <DialogDescription>Author a new controlled BOM and tolerance revision (starts as DRAFT).</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Spec ID</Label>
              <Input className="font-mono" value={newId} onChange={(e) => setNewId(e.target.value.toUpperCase())} />
            </div>
            <div className="space-y-1.5">
              <Label>Assembly Name</Label>
              <Input placeholder="e.g. Hydraulic Manifold Valve v4" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Owner</Label>
                <Input value={newOwner} onChange={(e) => setNewOwner(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit">Create Spec</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function scaleQtyLabel(qtyPerUnit: string, scale: number): string {
  const match = qtyPerUnit.match(/^([\d.]+)\s*(.*)$/);
  if (!match) return `${qtyPerUnit} × ${scale}`;
  const num = parseFloat(match[1]);
  const unit = match[2] || "ea";
  if (Number.isNaN(num)) return qtyPerUnit;
  const scaled = num * scale;
  return `${Number.isInteger(scaled) ? scaled : scaled.toFixed(2)} ${unit}`;
}

export function FactorySpecDetailPage({ specId }: { specId?: string }) {
  const { user, specs, updateSpec, navigate } = useScace();
  const perms = resolveUserPermissions(user);
  const spec = specs.find((s) => s.id === specId) ?? specs[0];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EngineeringSpec>(spec);
  const [scaleUnits, setScaleUnits] = useState(50);

  useEffect(() => {
    if (spec) {
      setDraft(spec);
      setEditing(false);
    }
  }, [spec?.id]);

  if (!spec) return null;

  const active = editing ? draft : spec;

  const bumpRevLabel = (rev: string): string => {
    const m = rev.match(/(\d+)\.(\d+)/);
    if (!m) return `${rev}.1`;
    return `Rev ${m[1]}.${Number(m[2]) + 1}`;
  };

  const handleSave = () => {
    updateSpec({
      ...draft,
      revision: bumpRevLabel(spec.revision),
      updatedAt: "Dec 21, 2026",
    });
    setEditing(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Spec ${spec.id} · ${spec.name}`}
        subtitle={`${spec.revision} · ${spec.category} · Owner ${spec.owner} · Updated ${spec.updatedAt}`}
        meta={<StatusBadge status={spec.status} />}
        backLabel="Back to Engineering"
        onBack={() => navigate("f-engineering")}
        actions={
          editing ? (
            <>
              <Button variant="outline" onClick={() => { setDraft(spec); setEditing(false); }}>
                Discard
              </Button>
              <Button onClick={handleSave}>
                <Save className="h-3.5 w-3.5" />
                Save {bumpRevLabel(spec.revision)}
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              disabled={!perms.editSpecs}
              title={!perms.editSpecs ? "Requires Supervisor or Planner role" : "Edit tolerances and BOM"}
              onClick={() => { setDraft(spec); setEditing(true); }}
            >
              Edit Spec &amp; BOM
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>QA Tolerance Specifications</CardTitle>
            <CardDescription>Inspection criteria enforced across floor stations</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Parameter</TableHead>
                  <TableHead>Nominal</TableHead>
                  <TableHead>Tolerance</TableHead>
                  <TableHead>Method</TableHead>
                  {editing && <TableHead className="w-9" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {active.tolerances.map((t, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">
                      {editing ? (
                        <Input
                          className="h-7 text-xs"
                          value={t.param}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              tolerances: draft.tolerances.map((row, idx) =>
                                idx === i ? { ...row, param: e.target.value } : row,
                              ),
                            })
                          }
                        />
                      ) : (
                        t.param
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-[11px]">
                      {editing ? (
                        <Input
                          className="h-7 text-xs font-mono"
                          value={t.nominal}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              tolerances: draft.tolerances.map((row, idx) =>
                                idx === i ? { ...row, nominal: e.target.value } : row,
                              ),
                            })
                          }
                        />
                      ) : (
                        t.nominal
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-[11px]">
                      {editing ? (
                        <Input
                          className="h-7 text-xs font-mono"
                          value={t.tol}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              tolerances: draft.tolerances.map((row, idx) =>
                                idx === i ? { ...row, tol: e.target.value } : row,
                              ),
                            })
                          }
                        />
                      ) : (
                        t.tol
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{t.method}</TableCell>
                    {editing && (
                      <TableCell>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={draft.tolerances.length <= 1}
                          onClick={() =>
                            setDraft({ ...draft, tolerances: draft.tolerances.filter((_, idx) => idx !== i) })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {editing && (
              <div className="p-3 border-t border-border">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      tolerances: [
                        ...draft.tolerances,
                        { param: "New Dimension", nominal: "10.0 mm", tol: "±0.2 mm", method: "Caliper" },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Tolerance
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Bill of Materials &amp; Scaler</CardTitle>
              <CardDescription>Per-unit &amp; scaled batch build requirements</CardDescription>
            </div>
            <div className="flex items-center gap-1">
              {[10, 50, 100].map((qty) => (
                <Button
                  key={qty}
                  size="sm"
                  variant={scaleUnits === qty ? "default" : "outline"}
                  onClick={() => setScaleUnits(qty)}
                >
                  {qty}
                </Button>
              ))}
              <Input
                type="number"
                min={1}
                value={scaleUnits}
                onChange={(e) => setScaleUnits(Math.max(1, Number(e.target.value) || 1))}
                className="w-16 h-7 font-mono text-xs ml-1"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Material</TableHead>
                  <TableHead className="text-right">Qty / Unit</TableHead>
                  <TableHead className="text-right">For {scaleUnits} u</TableHead>
                  <TableHead>Class</TableHead>
                  {editing && <TableHead className="w-9" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {active.bom.map((b, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono text-[11px] text-primary font-semibold">
                      {editing ? (
                        <Input
                          className="h-7 w-24 text-[11px] font-mono"
                          value={b.sku}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              bom: draft.bom.map((row, idx) => (idx === i ? { ...row, sku: e.target.value } : row)),
                            })
                          }
                        />
                      ) : (
                        b.sku
                      )}
                    </TableCell>
                    <TableCell>
                      {editing ? (
                        <Input
                          className="h-7 text-xs"
                          value={b.material}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              bom: draft.bom.map((row, idx) => (idx === i ? { ...row, material: e.target.value } : row)),
                            })
                          }
                        />
                      ) : (
                        b.material
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {editing ? (
                        <Input
                          className="h-7 w-20 ml-auto text-right font-mono text-xs"
                          value={b.qtyPerUnit}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              bom: draft.bom.map((row, idx) => (idx === i ? { ...row, qtyPerUnit: e.target.value } : row)),
                            })
                          }
                        />
                      ) : (
                        b.qtyPerUnit
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-primary tabular-nums whitespace-nowrap">
                      {scaleQtyLabel(b.qtyPerUnit, scaleUnits)}
                    </TableCell>
                    <TableCell><StatusBadge status={b.lotClass} tone="secondary" /></TableCell>
                    {editing && (
                      <TableCell>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={draft.bom.length <= 1}
                          onClick={() => setDraft({ ...draft, bom: draft.bom.filter((_, idx) => idx !== i) })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {editing && (
              <div className="p-3 border-t border-border">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      bom: [
                        ...draft.bom,
                        { sku: "CMP-NEW", material: "New Component", qtyPerUnit: "1 ea", lotClass: "STANDARD" },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add BOM Component
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function FactoryInventoryPage() {
  const {
    user,
    lots,
    expiryPolicy,
    expiryLotBuckets,
    runExpiryScan,
    receiveFactoryLot,
    adjustFactoryLotQty,
    updateFactoryLotStatus,
    navigate,
  } = useScace();
  const perms = resolveUserPermissions(user);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [scanningExpiry, setScanningExpiry] = useState(false);

  const [newLotId, setNewLotId] = useState("LOT-9920");
  const [newMaterial, setNewMaterial] = useState("");
  const [newSku, setNewSku] = useState("RM-AL-6061");
  const [newSupplier, setNewSupplier] = useState("");
  const [newQty, setNewQty] = useState(400);
  const [newUnit, setNewUnit] = useState("pcs");
  const [newLocation, setNewLocation] = useState("Rack B-04 · Zone 2");
  const [newCoa, setNewCoa] = useState("COA-2026-9920");

  const totalOnHand = lots.reduce((s, l) => s + l.qtyOnHand, 0);
  const quarantineCount = lots.filter((l) => l.status === "QUARANTINE").length;
  const lowCount = lots.filter((l) => l.status === "LOW_STOCK" || l.status === "EXPIRING").length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lots.filter((l) => {
      const bucket = expiryLotBuckets[l.id]?.bucket;
      if (statusFilter === "EXPIRING") {
        if (bucket !== "EXPIRED" && bucket !== "CRITICAL" && bucket !== "WARNING" && l.status !== "EXPIRING") {
          return false;
        }
      } else if (statusFilter !== "ALL" && l.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return `${l.id} ${l.material} ${l.sku} ${l.supplier} ${l.location}`.toLowerCase().includes(q);
    });
  }, [lots, expiryLotBuckets, query, statusFilter]);

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMaterial.trim()) {
      toast.error("Material description is required");
      return;
    }
    receiveFactoryLot({
      id: newLotId.trim().toUpperCase() || `LOT-${Date.now().toString().slice(-4)}`,
      material: newMaterial.trim(),
      sku: newSku.trim().toUpperCase() || "RM-GEN-01",
      supplier: newSupplier.trim() || "Approved Supplier",
      qtyOnHand: Math.max(1, Number(newQty) || 1),
      qtyReserved: 0,
      unit: newUnit.trim() || "pcs",
      location: newLocation.trim() || "Receiving Bay",
      expiresIn: "180 days",
      receivedAt: "Dec 21, 2026",
      status: "AVAILABLE",
      allocations: [],
      coaRef: newCoa.trim() || "COA-PENDING",
    });
    setReceiveOpen(false);
    setNewMaterial("");
    setNewSupplier("");
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Raw Material Inventory & Lot Ledger"
        subtitle="Real-time on-hand balances, automated batch deduction ledger, FEFO windows, and recall controls."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              disabled={scanningExpiry}
              onClick={async () => {
                setScanningExpiry(true);
                await runExpiryScan();
                setScanningExpiry(false);
              }}
            >
              {scanningExpiry ? "Scanning..." : "Scan Expiry"}
            </Button>
            <Button
              disabled={!perms.manageInventory}
              title={!perms.manageInventory ? "Requires Supervisor, QA Manager, or Planner role" : "Receive new raw material lot"}
              onClick={() => setReceiveOpen(true)}
            >
              <PackagePlus className="h-3.5 w-3.5" />
              Receive New Lot
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-surface-container/40 px-3 py-2 text-xs">
        <span>
          Expired stock policy:{" "}
          <strong className="font-mono">
            {expiryPolicy.enforcementMode === "BLOCK_EXPIRED" ? "BLOCK EXPIRED" : "WARN ONLY"}
          </strong>{" "}
          (warn {expiryPolicy.warningDays}d · critical {expiryPolicy.criticalDays}d)
        </span>
        <span className="text-[11px] text-muted-foreground">
          {expiryPolicy.enforcementMode === "BLOCK_EXPIRED"
            ? "Expired lots are blocked from production allocation."
            : "Expired lots show warnings and require explicit override."}
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Tracked Material Lots"
          value={String(lots.length)}
          statusTag="LEDGER LIVE"
          statusTone="info"
          subtext="Click any lot for Recall Trace"
        />
        <KpiCard
          label="Total Units On-Hand"
          value={totalOnHand.toLocaleString()}
          statusTag="AUTO-DEDUCT"
          statusTone="success"
          subtext="Updated on batch launch"
        />
        <KpiCard
          label="Low / Expiring"
          value={String(lowCount)}
          statusTag={lowCount > 0 ? "REORDER" : "CLEAR"}
          statusTone={lowCount > 0 ? "warning" : "success"}
          subtext="FEFO priority watch"
        />
        <KpiCard
          label="Quarantined Lots"
          value={String(quarantineCount)}
          statusTag={quarantineCount > 0 ? "BLOCKED" : "NONE"}
          statusTone={quarantineCount > 0 ? "destructive" : "success"}
          subtext="Blocked from production"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lot, SKU, supplier..."
            className="pl-8"
          />
        </div>
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList>
            <TabsTrigger value="ALL">All</TabsTrigger>
            <TabsTrigger value="AVAILABLE">Available</TabsTrigger>
            <TabsTrigger value="LOW_STOCK">Low Stock</TabsTrigger>
            <TabsTrigger value="EXPIRING">Expiring</TabsTrigger>
            <TabsTrigger value="QUARANTINE">Quarantine</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lot ID</TableHead>
                <TableHead>Material &amp; SKU</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">On Hand</TableHead>
                <TableHead className="text-right">Reserved</TableHead>
                <TableHead>Expires In</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((l) => (
                <TableRow key={l.id} className="cursor-pointer" onClick={() => navigate("f-lot-detail", l.id)}>
                  <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{l.id}</TableCell>
                  <TableCell>
                    <div className="font-medium">{l.material}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{l.sku} · {l.supplier}</div>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">{l.location}</TableCell>
                  <TableCell
                    className="text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        size="icon-sm"
                        variant="outline"
                        className="h-6 w-6"
                        disabled={!perms.manageInventory}
                        onClick={() => adjustFactoryLotQty(l.id, -25)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="font-mono text-xs font-semibold tabular-nums min-w-16 text-right">
                        {l.qtyOnHand} {l.unit}
                      </span>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        className="h-6 w-6"
                        disabled={!perms.manageInventory}
                        onClick={() => adjustFactoryLotQty(l.id, 25)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums whitespace-nowrap">{l.qtyReserved} {l.unit}</TableCell>
                  <TableCell className="font-mono text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span>{l.expiresIn}</span>
                      {(() => {
                        const snap = expiryLotBuckets[l.id];
                        if (!snap || snap.bucket === "NO_EXPIRY" || snap.bucket === "HEALTHY") return null;
                        return (
                          <StatusBadge
                            status={snap.bucket}
                            tone={
                              snap.bucket === "EXPIRED"
                                ? "destructive"
                                : snap.bucket === "CRITICAL"
                                  ? "warning"
                                  : "info"
                            }
                          />
                        );
                      })()}
                    </div>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <select
                      value={l.status}
                      disabled={!perms.manageInventory}
                      onChange={(e) => updateFactoryLotStatus(l.id, e.target.value as InventoryLot["status"])}
                      className="h-7 rounded-[4px] border border-border bg-background px-1.5 font-mono text-[10px] font-semibold"
                    >
                      <option value="AVAILABLE">AVAILABLE</option>
                      <option value="LOW_STOCK">LOW_STOCK</option>
                      <option value="EXPIRING">EXPIRING</option>
                      <option value="QUARANTINE">QUARANTINE</option>
                    </select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Receive Raw Material Lot</DialogTitle>
            <DialogDescription>Record incoming inventory, bin location, and Certificate of Analysis ref.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReceive} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Lot ID</Label>
                <Input className="font-mono" value={newLotId} onChange={(e) => setNewLotId(e.target.value.toUpperCase())} />
              </div>
              <div className="space-y-1.5">
                <Label>SKU</Label>
                <Input className="font-mono" value={newSku} onChange={(e) => setNewSku(e.target.value.toUpperCase())} />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Material Description</Label>
                <Input placeholder="e.g. Anodized Aluminum Valve Body" value={newMaterial} onChange={(e) => setNewMaterial(e.target.value)} />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Supplier</Label>
                <Input placeholder="e.g. Apex Precision Metals" value={newSupplier} onChange={(e) => setNewSupplier(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Quantity</Label>
                <Input type="number" min={1} className="font-mono" value={newQty} onChange={(e) => setNewQty(Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label>Unit</Label>
                <Input value={newUnit} onChange={(e) => setNewUnit(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Warehouse Location</Label>
                <Input value={newLocation} onChange={(e) => setNewLocation(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>COA Ref</Label>
                <Input className="font-mono" value={newCoa} onChange={(e) => setNewCoa(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReceiveOpen(false)}>Cancel</Button>
              <Button type="submit">Receive Lot</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function FactoryLotDetailPage({ lotId }: { lotId?: string }) {
  const { lots, navigate } = useScace();
  const lot = lots.find((l) => l.id === lotId) ?? lots[0];
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);

  if (!lot) return null;

  const openPrintLabel = () => {
    setPrintDoc({
      type: "lot-label",
      title: lot.material,
      docCode: lot.id,
      facilityLabel: "SCACE PRODUCTION · NEWARK PLANT",
      subtitle: `${lot.sku} · ${lot.supplier}`,
      meta: [
        { label: "On Hand", value: `${lot.qtyOnHand} ${lot.unit}` },
        { label: "Location", value: lot.location },
        { label: "Received", value: lot.receivedAt },
        { label: "Expires", value: lot.expiresIn },
        { label: "COA Ref", value: lot.coaRef },
        { label: "Status", value: lot.status },
      ],
      notes: lot.notes,
      barcodeValue: lot.id,
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${lot.id} · ${lot.material}`}
        subtitle={`SKU ${lot.sku} · ${lot.supplier} · ${lot.location}`}
        meta={<StatusBadge status={lot.status} />}
        backLabel="Back to Inventory & Lots"
        onBack={() => navigate("f-inventory")}
        actions={
          <Button variant="outline" onClick={openPrintLabel}>
            <Printer className="h-3.5 w-3.5" />
            Print Lot Label
          </Button>
        }
      />

      {/* Reverse Lot Recall & Downstream Genealogy Explorer */}
      <LotRecallPanel
        facility="factory"
        lotId={lot.id}
        lotLabel={`${lot.material} (${lot.sku})`}
        currentStatus={lot.status}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Active Batch Allocations</CardTitle>
            <CardDescription>{lot.qtyReserved} / {lot.qtyOnHand + lot.qtyReserved} {lot.unit} issued / reserved</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lot.allocations.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="py-6 text-center text-muted-foreground">No active allocations.</TableCell></TableRow>
                ) : (
                  lot.allocations.map((a, idx) => (
                    <TableRow key={`${a.batchId}-${idx}`} className="cursor-pointer" onClick={() => navigate("f-batch-detail", a.batchId)}>
                      <TableCell className="font-mono font-semibold text-primary">{a.batchId}</TableCell>
                      <TableCell className="font-mono">{a.orderId}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{a.qty}</TableCell>
                      <TableCell><StatusBadge status={a.status} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Receiving &amp; QA Provenance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {[
              { label: "Received Date", value: lot.receivedAt },
              { label: "Certificate of Analysis", value: lot.coaRef },
              { label: "Expiry Window", value: lot.expiresIn },
              { label: "Warehouse Bin", value: lot.location },
              { label: "Supplier", value: lot.supplier },
            ].map((row) => (
              <div key={row.label} className="flex justify-between border-b border-border/60 pb-2 last:border-0">
                <span className="text-muted-foreground">{row.label}</span>
                <span className="font-mono font-medium text-foreground">{row.value}</span>
              </div>
            ))}
            {lot.notes && (
              <div className="rounded-[4px] border border-destructive/30 bg-destructive-bg/30 p-2.5 text-[11px] text-destructive-fg">
                {lot.notes}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}
