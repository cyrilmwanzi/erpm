import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Printer,
  RotateCcw,
  Save,
  Truck,
  XCircle,
} from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { resolveUserPermissions } from "@/src/lib/permissions";
import { EmptyState } from "@/src/components/shared/EmptyState";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { PrintDocumentModal, type PrintableDocument } from "@/src/components/shared/PrintDocumentModal";
import { Button } from "@scace/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@scace/ui/card";
import { Checkbox } from "@scace/ui/checkbox";
import { Input } from "@scace/ui/input";
import { Label } from "@scace/ui/label";
import { Switch } from "@scace/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { DEFAULT_FACTORY_SETTINGS } from "@/src/lib/defaults";
import type { FactorySettingsState } from "@/src/types/scace";

export function FactoryFulfillmentPage() {
  const { fulfillments, navigate } = useScace();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Fulfillment & Shipment Readiness"
        subtitle="Dock staging queues, QA hold enforcement, CoA packet verification, and outbound carrier manifests."
      />
      <Card>
        <CardHeader>
          <CardTitle>Fulfillment Queue</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Product / Qty</TableHead>
                <TableHead>Carrier &amp; Dock</TableHead>
                <TableHead>ETA</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fulfillments.map((f) => (
                <TableRow key={f.id} className="cursor-pointer" onClick={() => navigate("f-fulfillment-detail", f.id)}>
                  <TableCell className="font-mono font-semibold text-primary">{f.id}</TableCell>
                  <TableCell className="font-medium">{f.customer}</TableCell>
                  <TableCell>
                    <div>{f.product}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{f.qty}</div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{f.carrier} · {f.dock}</TableCell>
                  <TableCell className="font-mono text-[11px]">{f.eta}</TableCell>
                  <TableCell><StatusBadge status={f.status} /></TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm">Open <ArrowRight className="h-3 w-3" /></Button>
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

export function FactoryFulfillmentDetailPage({ orderId }: { orderId?: string }) {
  const { user, fulfillments, toggleFulfillmentCheck, updateFulfillmentStatus, navigate } = useScace();
  const perms = resolveUserPermissions(user);
  const item = fulfillments.find((f) => f.id === orderId) ?? fulfillments[0];
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);

  if (!item) {
    return (
      <Card>
        <EmptyState
          title="No fulfillment record selected"
          description="No shipment records are currently loaded from the API for this organization."
          actionLabel="Back to Fulfillment"
          onAction={() => navigate("f-fulfillment")}
        />
      </Card>
    );
  }

  const isHold = item.status === "HOLD";

  const openPrintManifest = () => {
    setPrintDoc({
      type: "manifest",
      title: `Carrier Manifest · ${item.id}`,
      docCode: item.id,
      facilityLabel: "SCACE PRODUCTION · SHIPPING DOCK",
      subtitle: `${item.customer} · ${item.carrier} · ${item.dock}`,
      meta: [
        { label: "Customer", value: item.customer },
        { label: "Carrier", value: item.carrier },
        { label: "Dock / ETA", value: `${item.dock} · ${item.eta}` },
        { label: "Status", value: item.status },
      ],
      tableTitle: "Packed Pallet Manifest",
      columns: ["Pallet ID", "Boxes", "Weight (kg)", "Lot Reference"],
      rows: item.pallets.map((p) => [p.id, String(p.boxes), `${p.weightKg} kg`, p.lotRef]),
      checklist: item.checklist.map((c) => ({ label: c.label, status: c.checked ? "OK" : "OPEN" })),
      barcodeValue: item.id,
      signatures: ["Shipping Dock Lead", "Carrier Driver"],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${item.id} · ${item.product} — ${item.customer}`}
        subtitle={`${item.carrier} · ${item.dock} · ETA ${item.eta}`}
        meta={<StatusBadge status={item.status} />}
        backLabel="Back to Fulfillment"
        onBack={() => navigate("f-fulfillment")}
        actions={
          <>
            <Button variant="outline" onClick={openPrintManifest}>
              <Printer className="h-3.5 w-3.5" />
              Print Manifest
            </Button>
            <Button
              disabled={!perms.dispatch || isHold || item.status === "PICKED_UP"}
              title={
                isHold
                  ? "Blocked by QA / Recall Hold"
                  : !perms.dispatch
                    ? "Requires Supervisor or Planner role"
                    : "Release shipment to carrier"
              }
              onClick={() => updateFulfillmentStatus(item.id, "PICKED_UP")}
            >
              <Truck className="h-3.5 w-3.5" />
              {item.status === "PICKED_UP" ? "Released to Carrier" : "Release to Carrier"}
            </Button>
          </>
        }
      />

      {isHold && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-warning/60 bg-warning-bg/50 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-warning-fg">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <span>
              Shipment blocked by QA / Recall Hold{item.blockingBatchId ? ` on batch ${item.blockingBatchId}` : ""}.
            </span>
          </div>
          {item.blockingBatchId && (
            <Button size="sm" variant="outline" className="bg-card" onClick={() => navigate("f-qa-detail", item.blockingBatchId)}>
              <ClipboardCheck className="h-3.5 w-3.5" />
              Inspect {item.blockingBatchId} in QA Gate
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Release Readiness Checklist</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {item.checklist.map((c, idx) => (
              <label key={c.label} className="flex items-center gap-2.5 rounded-[4px] border border-border bg-background p-2.5 cursor-pointer">
                <Checkbox checked={c.checked} onCheckedChange={() => toggleFulfillmentCheck(item.id, idx)} />
                <span className={c.checked ? "text-xs line-through text-muted-foreground" : "text-xs font-medium"}>{c.label}</span>
              </label>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Packed Pallet Manifest</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pallet ID</TableHead>
                  <TableHead className="text-right">Boxes</TableHead>
                  <TableHead className="text-right">Weight</TableHead>
                  <TableHead>Lot Ref</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {item.pallets.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="py-6 text-center text-muted-foreground">No pallets staged yet.</TableCell></TableRow>
                ) : (
                  item.pallets.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono font-semibold text-primary">{p.id}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{p.boxes}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{p.weightKg} kg</TableCell>
                      <TableCell
                        className="font-mono text-[11px] text-primary hover:underline cursor-pointer"
                        onClick={() => navigate("f-lot-detail", p.lotRef)}
                      >
                        {p.lotRef}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}

export function FactoryApprovalsPage() {
  const { approvals, connection, navigate } = useScace();
  const detailRoute = connection.facilityMode === "bakery" ? "b-approval-detail" : "f-approval-detail";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pending Approvals & Sign-Offs"
        subtitle="Cross-facility governance queue for BOM changes, QA deviations, lot waivers, and recipe updates."
      />
      <Card>
        <CardHeader>
          <CardTitle>Approval Queue</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Request</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Ref</TableHead>
                <TableHead>Requested By</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {approvals.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                    No pending approvals returned by the API.
                  </TableCell>
                </TableRow>
              ) : approvals.map((a) => (
                <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(detailRoute, a.id)}>
                  <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{a.id}</TableCell>
                  <TableCell>
                    <div className="font-medium">{a.title}</div>
                    <div className="text-[11px] text-muted-foreground">{a.impact}</div>
                  </TableCell>
                  <TableCell><StatusBadge status={a.type} tone="secondary" /></TableCell>
                  <TableCell className="font-mono text-[11px]">{a.refId}</TableCell>
                  <TableCell className="whitespace-nowrap">{a.requestedBy} · {a.submittedAt}</TableCell>
                  <TableCell><StatusBadge status={a.status} /></TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm">Review <ArrowRight className="h-3 w-3" /></Button>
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

export function FactoryApprovalDetailPage({ approvalId }: { approvalId?: string }) {
  const { user, approvals, connection, decideApproval, navigate } = useScace();
  const perms = resolveUserPermissions(user);
  const listRoute = connection.facilityMode === "bakery" ? "b-approvals" : "f-approvals";
  const item = approvals.find((a) => a.id === approvalId) ?? approvals[0];
  if (!item) {
    return (
      <Card>
        <EmptyState
          title="No approval request selected"
          description="No approval records are currently loaded from the API."
          actionLabel="Back to Approvals"
          onAction={() => navigate(listRoute)}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${item.id} · ${item.title}`}
        subtitle={`Requested by ${item.requestedBy} (${item.submittedAt}) · Ref ${item.refId}`}
        meta={<StatusBadge status={item.status} />}
        backLabel="Back to Approvals"
        onBack={() => navigate(listRoute)}
        actions={
          item.status === "PENDING" ? (
            <>
              <Button
                variant="outline"
                disabled={!perms.approveGovernance}
                title={!perms.approveGovernance ? "Requires Supervisor or QA Manager role" : "Reject request"}
                onClick={() => decideApproval(item.id, "REJECTED")}
              >
                <XCircle className="h-3.5 w-3.5 text-destructive" />
                Reject
              </Button>
              <Button
                disabled={!perms.approveGovernance}
                title={!perms.approveGovernance ? "Requires Supervisor or QA Manager role" : "Approve and record signature"}
                onClick={() => decideApproval(item.id, "APPROVED")}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve &amp; Sign
              </Button>
            </>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Specification Change &amp; Impact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <p className="text-foreground">{item.summary}</p>
            <div className="rounded-[4px] border border-destructive/25 bg-destructive-bg/40 p-2.5 font-mono text-[11px] text-destructive-fg">
              − {item.diffBefore}
            </div>
            <div className="rounded-[4px] border border-success/25 bg-success-bg/40 p-2.5 font-mono text-[11px] text-success-fg">
              + {item.diffAfter}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Electronic Signature &amp; Audit Note</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Scope / Facility</span>
              <span className="font-mono uppercase">{item.facility}</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Downstream Impact</span>
              <span className="font-medium">{item.impact}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Current Status</span>
              <StatusBadge status={item.status} />
            </div>
            {!perms.approveGovernance && item.status === "PENDING" && (
              <div className="mt-2 rounded-[4px] border border-warning/40 bg-warning-bg/40 p-2.5 text-[11px] text-warning-fg">
                Your server-assigned role does not include governance approval permissions.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function FactoryWorkflowsPage() {
  const { user, workflows, connection, toggleWorkflow, navigate } = useScace();
  const perms = resolveUserPermissions(user);
  const detailRoute = connection.facilityMode === "bakery" ? "b-workflow-detail" : "f-workflow-detail";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Workflow Automation & Routing Rules"
        subtitle="Self-hosted event triggers automating QA holds, FEFO alerts, and CoA packet assembly."
      />
      <Card>
        <CardHeader>
          <CardTitle>Automation Rules</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Rule Name &amp; Trigger</TableHead>
                <TableHead className="text-right">24h Runs</TableHead>
                <TableHead className="text-right">Success</TableHead>
                <TableHead>Last Run</TableHead>
                <TableHead>Enabled</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workflows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No automation workflows returned by the API.
                  </TableCell>
                </TableRow>
              ) : workflows.map((w) => (
                <TableRow key={w.id} className="cursor-pointer" onClick={() => navigate(detailRoute, w.id)}>
                  <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{w.id}</TableCell>
                  <TableCell>
                    <div className="font-medium">{w.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">{w.trigger}</div>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{w.runs24h}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{w.successRate}</TableCell>
                  <TableCell className="text-[11px] text-muted-foreground whitespace-nowrap">{w.lastRun}</TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Switch
                      disabled={!perms.editSettings}
                      checked={w.enabled}
                      onCheckedChange={() => toggleWorkflow(w.id)}
                    />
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

export function FactoryWorkflowDetailPage({ workflowId }: { workflowId?: string }) {
  const { user, workflows, connection, toggleWorkflow, navigate } = useScace();
  const perms = resolveUserPermissions(user);
  const listRoute = connection.facilityMode === "bakery" ? "b-workflows" : "f-workflows";
  const wf = workflows.find((w) => w.id === workflowId) ?? workflows[0];
  if (!wf) {
    return (
      <Card>
        <EmptyState
          title="No workflow selected"
          description="No workflow automation rules are currently loaded from the API."
          actionLabel="Back to Workflows"
          onAction={() => navigate(listRoute)}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${wf.id} · ${wf.name}`}
        subtitle={`Trigger: ${wf.trigger} · Action: ${wf.action}`}
        meta={<StatusBadge status={wf.enabled ? "RUNNING" : "PAUSED"} tone={wf.enabled ? "success" : "warning"} />}
        backLabel="Back to Workflows"
        onBack={() => navigate(listRoute)}
        actions={
          <div className="flex items-center gap-2 rounded-[4px] border border-border bg-card px-3 h-8">
            <span className="text-xs font-medium">Rule Active</span>
            <Switch disabled={!perms.editSettings} checked={wf.enabled} onCheckedChange={() => toggleWorkflow(wf.id)} />
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle>Execution Pipeline</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {wf.steps.map((s) => (
              <div key={s.stage} className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2">
                <div>
                  <div className="text-xs font-semibold">{s.stage}</div>
                  <div className="text-[11px] text-muted-foreground">{s.detail}</div>
                </div>
                <StatusBadge status={s.status} tone={s.status === "OK" ? "success" : "warning"} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent Execution Log</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {wf.logs.map((l, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="font-mono text-[11px]">{l.ts}</TableCell>
                    <TableCell className="font-mono text-primary font-semibold">{l.batchId}</TableCell>
                    <TableCell className="text-xs">{l.outcome}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{l.durationMs} ms</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function FactorySettingsPage() {
  const {
    user,
    factorySettings,
    saveFactorySettings,
    formatFactoryBatchPreview,
    fulfillmentPolicy,
    saveFulfillmentPolicy,
    refreshAll,
    navigate,
  } = useScace();
  const perms = resolveUserPermissions(user);
  const [draft, setDraft] = useState<FactorySettingsState>(factorySettings);

  const previewBatch = formatFactoryBatchPreview(draft);
  const previewLot = `${draft.lotPrefix || "LOT"}${draft.separator}2612${draft.separator}8853`;
  const previewQa = `${draft.qaPrefix || "QA"}${draft.separator}${previewBatch}`;
  const previewEbr = `${draft.ebrPrefix || "EBR"}${draft.separator}${String(draft.nextSeq || 1).padStart(draft.seqPadding, "0")}`;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Production Settings & Numbering"
        subtitle="Configure plant-wide defaults, batch & lot numbering formats, EBR compliance rules, and shift thresholds."
        actions={
          <>
            <Button variant="outline" disabled={!perms.editSettings} onClick={() => setDraft(DEFAULT_FACTORY_SETTINGS)}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </Button>
            <Button
              disabled={!perms.editSettings}
              title={!perms.editSettings ? "Requires settings permission" : "Save plant settings"}
              onClick={() => saveFactorySettings(draft)}
            >
              <Save className="h-3.5 w-3.5" />
              Save Settings
            </Button>
          </>
        }
      />

      {!perms.editSettings && (
        <div className="rounded-[4px] border border-warning/40 bg-warning-bg/40 px-3.5 py-2 text-xs text-warning-fg">
          Read-only view for your current server-assigned permissions.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Batch &amp; Lot Number Customization</CardTitle>
            <CardDescription>Live token pattern used when generating new production records</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Batch Prefix</Label>
              <Input disabled={!perms.editSettings} className="font-mono" value={draft.batchPrefix} onChange={(e) => setDraft({ ...draft, batchPrefix: e.target.value.toUpperCase() })} />
            </div>
            <div className="space-y-1.5">
              <Label>Separator Character</Label>
              <select
                disabled={!perms.editSettings}
                value={draft.separator}
                onChange={(e) => setDraft({ ...draft, separator: e.target.value as FactorySettingsState["separator"] })}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                <option value="-">Hyphen (-)</option>
                <option value="_">Underscore (_)</option>
                <option value="">None</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Plant / Branch Segment</Label>
              <select
                disabled={!perms.editSettings}
                value={draft.plantSegment}
                onChange={(e) => setDraft({ ...draft, plantSegment: e.target.value as FactorySettingsState["plantSegment"] })}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                <option value="NYC01">Include Plant Code (NYC01)</option>
                <option value="L04">Include Line Code (L04)</option>
                <option value="NONE">Omit Plant Segment</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Date Stamp Token</Label>
              <select
                disabled={!perms.editSettings}
                value={draft.dateToken}
                onChange={(e) => setDraft({ ...draft, dateToken: e.target.value as FactorySettingsState["dateToken"] })}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                <option value="YYMM">YYMM (2612)</option>
                <option value="YYYYMMDD">YYYYMMDD (20261221)</option>
                <option value="YYWww">YYWww (26W51)</option>
                <option value="NONE">No Date Token</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Sequence Padding</Label>
              <select
                disabled={!perms.editSettings}
                value={draft.seqPadding}
                onChange={(e) => setDraft({ ...draft, seqPadding: Number(e.target.value) as 4 | 5 | 6 })}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                <option value={4}>4 Digits (0001)</option>
                <option value={5}>5 Digits (00001)</option>
                <option value={6}>6 Digits (000001)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Next Sequence Number</Label>
              <Input
                disabled={!perms.editSettings}
                type="number"
                className="font-mono tabular-nums"
                value={draft.nextSeq}
                onChange={(e) => setDraft({ ...draft, nextSeq: Math.max(1, Number(e.target.value)) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Material Lot Prefix</Label>
              <Input disabled={!perms.editSettings} className="font-mono" value={draft.lotPrefix} onChange={(e) => setDraft({ ...draft, lotPrefix: e.target.value.toUpperCase() })} />
            </div>
            <div className="space-y-1.5">
              <Label>QA Inspection Prefix</Label>
              <Input disabled={!perms.editSettings} className="font-mono" value={draft.qaPrefix} onChange={(e) => setDraft({ ...draft, qaPrefix: e.target.value.toUpperCase() })} />
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-border space-y-2.5">
              <div className="text-xs font-semibold">Shop-Floor &amp; EBR Execution Policies</div>
              {[
                { key: "enforceDualSignOff" as const, title: "Enforce Dual Electronic Sign-Off", desc: "Require supervisor witness signature on critical torque ops." },
                { key: "requirePhotoProof" as const, title: "Require Operator Photo Build Proof", desc: "Block step completion until photo evidence is attached." },
                { key: "autoHoldOnFail" as const, title: "Auto-Hold on 2 Consecutive QA Fails", desc: "Triggers WF-01 automatic escalation." },
              ].map((row) => (
                <div key={row.key} className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2">
                  <div>
                    <div className="text-xs font-medium">{row.title}</div>
                    <div className="text-[11px] text-muted-foreground">{row.desc}</div>
                  </div>
                  <Switch disabled={!perms.editSettings} checked={draft[row.key]} onCheckedChange={(v) => setDraft({ ...draft, [row.key]: v })} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Live Format Preview</CardTitle>
              <CardDescription>Updates immediately as you adjust tokens</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {[
                { label: "Next Batch ID", val: previewBatch },
                { label: "Next Material Lot", val: previewLot },
                { label: "Next QA Record", val: previewQa },
                { label: "Next EBR Packet", val: previewEbr },
              ].map((p) => (
                <div key={p.label} className="rounded-[4px] border border-border bg-background px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{p.label}</div>
                  <div className="font-mono text-xs font-semibold text-primary mt-0.5">{p.val}</div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Instance &amp; Sync Controls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button variant="outline" className="w-full" onClick={() => navigate("setup")}>
                Open API &amp; Facility Setup
              </Button>
              <Button variant="outline" className="w-full" onClick={() => void refreshAll()}>
                Reload Live Data
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Preorder &amp; Pickup Policy</CardTitle>
          <CardDescription>
            Organization-wide rules shared across POS and Production for custom orders and preorders.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="factory-preorder-routing">When should preorders enter Production?</Label>
            <select
              id="factory-preorder-routing"
              disabled={!perms.editSettings}
              value={fulfillmentPolicy.preorderProductionRouting}
              onChange={(e) =>
                void saveFulfillmentPolicy({
                  preorderProductionRouting: e.target.value as
                    | "AUTO_ON_SUBMIT"
                    | "AUTO_AFTER_DEPOSIT"
                    | "MANUAL_PUSH",
                })
              }
              className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
            >
              <option value="AUTO_ON_SUBMIT">Automatically on submit</option>
              <option value="AUTO_AFTER_DEPOSIT">Automatically after deposit is paid</option>
              <option value="MANUAL_PUSH">Manual push to Production</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-[4px] border border-border px-3 py-2">
            <div>
              <div className="text-xs font-medium">Require Full Payment Before Pickup</div>
              <div className="text-[11px] text-muted-foreground">
                Block POS pickup handoff until remaining balance reaches zero.
              </div>
            </div>
            <Switch
              disabled={!perms.editSettings}
              checked={fulfillmentPolicy.requireFullPaymentForPickup}
              onCheckedChange={(v) =>
                void saveFulfillmentPolicy({ requireFullPaymentForPickup: v })
              }
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
