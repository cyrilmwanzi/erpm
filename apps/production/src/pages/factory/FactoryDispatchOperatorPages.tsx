import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, KeyRound, Pause, Play, Printer, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { getRolePermissions } from "@/src/lib/permissions";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { PrintDocumentModal, type PrintableDocument } from "@/src/components/shared/PrintDocumentModal";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Checkbox } from "@/src/components/ui/checkbox";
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
import { Progress } from "@/src/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/src/components/ui/table";
import { formatTime } from "@/src/lib/utils";
import type { FactoryBatch } from "@/src/types/scace";

export function FactoryDispatchPage() {
  const { user, factoryBatches, assignBatchOperator, navigate } = useScace();
  const perms = getRolePermissions(user.roleKey);
  const unassigned = factoryBatches.filter((b) => b.operator === "Unassigned" || b.status === "SCHEDULED");

  const [assignBatch, setAssignBatch] = useState<FactoryBatch | null>(null);
  const [pickedOperator, setPickedOperator] = useState("R. Chen");
  const [pickedStation, setPickedStation] = useState("Line A-04 · Cell 1");

  const operatorLoads = [
    { name: "J. Ortiz", line: "Line A-04", load: 86, status: "ACTIVE" },
    { name: "R. Chen", line: "Line A-02", load: 74, status: "ACTIVE" },
    { name: "E. Morales", line: "Line B-01", load: 96, status: "FULL" },
    { name: "A. Kim", line: "Pack Cell 03", load: 92, status: "FULL" },
  ];

  const handleConfirmAssign = () => {
    if (!assignBatch) return;
    assignBatchOperator(assignBatch.id, pickedOperator, pickedStation);
    setAssignBatch(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dispatch & Schedule"
        subtitle="Work-center capacity board, unassigned dispatch queue, and shift operator assignment."
        actions={
          <Button variant="outline" onClick={() => navigate("f-operator")}>
            Open Operator Station
          </Button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Capacity Load Board · Shift A</CardTitle>
            <CardDescription>Click any batch to open its Electronic Batch Record</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {factoryBatches.filter((b) => b.status !== "SCHEDULED").map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => navigate("f-batch-detail", b.id)}
                className="flex w-full flex-col gap-2 rounded-[6px] border border-border bg-background p-3 text-left hover:border-primary/50 cursor-pointer"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">{b.id}</span>
                    <span className="text-xs font-medium text-foreground">{b.product}</span>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{b.station} · {b.operator}</span>
                  <span className="font-mono tabular-nums">{b.window} · {b.progress}%</span>
                </div>
                <Progress value={b.progress} />
              </button>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Unassigned Dispatch Queue</CardTitle>
              <CardDescription>{unassigned.length} batches awaiting line assignment</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {unassigned.length === 0 ? (
                <p className="text-xs text-muted-foreground">All queued batches are assigned.</p>
              ) : (
                unassigned.map((b) => (
                  <div key={b.id} className="rounded-[4px] border border-border bg-background p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-primary">{b.id}</span>
                      <StatusBadge status={b.status} />
                    </div>
                    <div className="text-xs font-medium">{b.product}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {b.orderId} · Target {b.outputTarget} pcs
                    </div>
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={!perms.launchBatch}
                      title={!perms.launchBatch ? "Requires Supervisor or Planner role" : "Assign operator and station"}
                      onClick={() => {
                        setAssignBatch(b);
                        setPickedOperator("R. Chen");
                        setPickedStation(b.station || "Line A-04 · Cell 1");
                      }}
                    >
                      Assign Operator &amp; Station
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Operator Shift Load</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {operatorLoads.map((op) => (
                <div key={op.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      {op.name} <span className="text-muted-foreground font-normal">· {op.line}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums">{op.load}%</span>
                  </div>
                  <Progress value={op.load} indicatorClassName={op.load >= 90 ? "bg-destructive" : "bg-primary"} />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={Boolean(assignBatch)} onOpenChange={(o) => !o && setAssignBatch(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Dispatch Batch {assignBatch?.id}</DialogTitle>
            <DialogDescription>Select target work center and shift operator.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Operator</Label>
              <select
                value={pickedOperator}
                onChange={(e) => setPickedOperator(e.target.value)}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                <option>R. Chen</option>
                <option>J. Ortiz</option>
                <option>E. Morales</option>
                <option>A. Kim</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Station / Cell</Label>
              <select
                value={pickedStation}
                onChange={(e) => setPickedStation(e.target.value)}
                className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
              >
                <option>Line A-04 · Cell 1</option>
                <option>Line A-02 · Torque</option>
                <option>Line B-01 · Assembly</option>
                <option>Pack Cell 03</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignBatch(null)}>Cancel</Button>
            <Button onClick={handleConfirmAssign}>Confirm Assignment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function FactoryOperatorPage() {
  const { operatorTasks, user, signInUser, navigate } = useScace();
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [badge, setBadge] = useState(user.badgeId);
  const [pin, setPin] = useState("");

  const handleCheckIn = () => {
    if (pin.length < 4) {
      toast.error("Enter a 4–6 digit operator PIN");
      return;
    }
    signInUser({
      badgeId: badge || "BDG-4410",
      name: "J. Ortiz",
      role: "Line A-04 Operator",
      roleKey: "OPERATOR",
      terminalId: "TERM-LINE-A4",
    });
    setPinModalOpen(false);
    setPin("");
    toast.success("Operator checked in to Line A-04");
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Operator Station · Line A-04"
        subtitle={`Active terminal: ${user.terminalId} · Signed in as ${user.name} (${user.badgeId})`}
        actions={
          <Button variant="outline" onClick={() => setPinModalOpen(true)}>
            <KeyRound className="h-3.5 w-3.5" />
            Operator PIN Check-In
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Assigned Queue</CardTitle>
          <CardDescription>Select a task to open work instructions, live timer, readings, and printable traveler</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task ID</TableHead>
                <TableHead>Operation</TableHead>
                <TableHead>Batch / Spec</TableHead>
                <TableHead>Operator</TableHead>
                <TableHead className="text-right">Elapsed</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {operatorTasks.map((t) => (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => navigate("f-task-detail", t.id)}>
                  <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{t.id}</TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{t.title}</div>
                    <div className="text-[11px] text-muted-foreground">{t.station}</div>
                  </TableCell>
                  <TableCell className="font-mono text-[11px]">
                    <div>{t.batchId}</div>
                    <div className="text-muted-foreground">{t.specId}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{t.operator}</TableCell>
                  <TableCell className="text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                    {formatTime(t.elapsedSeconds)} / {t.estMinutes}m
                  </TableCell>
                  <TableCell><StatusBadge status={t.priority} /></TableCell>
                  <TableCell><StatusBadge status={t.status} /></TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm">
                      Open <ArrowRight className="h-3 w-3" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={pinModalOpen} onOpenChange={setPinModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Operator PIN Check-In</DialogTitle>
            <DialogDescription>Verify badge credentials to claim Line A-04 station tasks.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="op-badge">Badge ID</Label>
              <Input id="op-badge" className="font-mono" value={badge} onChange={(e) => setBadge(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="op-pin">Station PIN (4–6 digits)</Label>
              <Input
                id="op-pin"
                type="password"
                maxLength={6}
                placeholder="••••"
                className="font-mono tracking-widest"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPinModalOpen(false)}>Cancel</Button>
            <Button onClick={handleCheckIn}>
              <UserCheck className="h-3.5 w-3.5" />
              Check In
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function FactoryTaskDetailPage({ taskId }: { taskId?: string }) {
  const { user, operatorTasks, toggleTaskInstruction, updateTaskReading, updateTaskStatus, navigate } = useScace();
  const perms = getRolePermissions(user.roleKey);
  const task = operatorTasks.find((t) => t.id === taskId) ?? operatorTasks[0];
  const [seconds, setSeconds] = useState(task?.elapsedSeconds ?? 0);
  const [running, setRunning] = useState(task?.status === "IN_PROGRESS");
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);

  useEffect(() => {
    setSeconds(task?.elapsedSeconds ?? 0);
    setRunning(task?.status === "IN_PROGRESS");
  }, [task?.id]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  if (!task) return null;

  const doneSteps = task.instructions.filter((i) => i.checked).length;

  const openPrintTraveler = () => {
    setPrintDoc({
      type: "batch-traveler",
      title: `Work Traveler · ${task.id}`,
      docCode: task.batchId,
      facilityLabel: "SCACE PRODUCTION · NEWARK PLANT",
      subtitle: `${task.title} · ${task.station}`,
      meta: [
        { label: "Task ID", value: task.id },
        { label: "Spec ID", value: task.specId },
        { label: "Operator", value: task.operator },
        { label: "Elapsed", value: formatTime(seconds) },
      ],
      checklist: task.instructions.map((ins) => ({
        label: ins.text,
        detail: `${ins.target ? `Target: ${ins.target}` : ""}${ins.reading ? ` · Reading: ${ins.reading}` : ""}`,
        status: ins.checked ? "DONE" : "OPEN",
      })),
      barcodeValue: task.id,
      signatures: ["Operator Sign-Off", "QA Witness"],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Task ${task.id} · ${task.title}`}
        subtitle={`Batch ${task.batchId} · Spec ${task.specId} · ${task.station}`}
        meta={<StatusBadge status={task.status} />}
        backLabel="Back to Operator Station"
        onBack={() => navigate("f-operator")}
        actions={
          <>
            <Button variant="outline" onClick={openPrintTraveler}>
              <Printer className="h-3.5 w-3.5" />
              Print Traveler
            </Button>
            <Button
              variant="outline"
              disabled={!perms.executeStation}
              onClick={() => {
                setRunning((r) => !r);
                updateTaskStatus(task.id, running ? "PAUSED" : "IN_PROGRESS");
              }}
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? "Pause Timer" : "Resume Timer"}
            </Button>
            <Button disabled={!perms.executeStation} onClick={() => updateTaskStatus(task.id, "DONE")}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              Complete &amp; Sign EBR Step
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Work Instructions &amp; Build Proof</CardTitle>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {doneSteps} / {task.instructions.length} verified
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {task.instructions.map((ins) => (
              <div
                key={ins.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-border bg-background p-3"
              >
                <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-[200px]">
                  <Checkbox
                    className="mt-0.5"
                    disabled={!perms.executeStation}
                    checked={ins.checked}
                    onCheckedChange={() => toggleTaskInstruction(task.id, ins.id)}
                  />
                  <div>
                    <div className={ins.checked ? "text-xs line-through text-muted-foreground" : "text-xs font-medium text-foreground"}>
                      {ins.text}
                    </div>
                    {ins.target && (
                      <div className="font-mono text-[10px] text-muted-foreground mt-0.5">Target: {ins.target}</div>
                    )}
                  </div>
                </label>
                <Input
                  value={ins.reading ?? ""}
                  disabled={!perms.executeStation}
                  onChange={(e) => updateTaskReading(task.id, ins.id, e.target.value)}
                  placeholder="Enter reading..."
                  className="h-7 w-36 font-mono text-[11px]"
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Active Run Timer</CardTitle>
            <CardDescription>Estimated standard cycle: {task.estMinutes} min</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-[6px] border border-border bg-background p-4 text-center">
              <div className="font-mono text-3xl font-bold tabular-nums text-foreground">
                {formatTime(seconds)}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {running ? "Clock running live" : "Timer paused"}
              </div>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Batch Record</span>
                <button
                  type="button"
                  className="font-mono font-semibold text-primary hover:underline cursor-pointer"
                  onClick={() => navigate("f-batch-detail", task.batchId)}
                >
                  {task.batchId}
                </button>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Assigned Operator</span>
                <span className="font-medium">{task.operator}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Priority</span>
                <StatusBadge status={task.priority} />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}
