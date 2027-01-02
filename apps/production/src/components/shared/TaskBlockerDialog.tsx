import { useEffect, useState } from "react";
import { CheckCircle2, Lock, ShieldAlert } from "lucide-react";
import { Button } from "@scace/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@scace/ui/dialog";
import { Input } from "@scace/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scace/ui/select";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { extractApiErrorMessage } from "@/src/lib/scaceApi";
import {
  canUserWaiveTasks,
  fetchOrgStaffOptions,
  type BatchTaskBlockingItem,
  type StaffOption,
} from "@/src/lib/productionTasksApi";

const UNASSIGNED = "__UNASSIGNED__";

interface TaskBlockerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  batchId: string;
  batchLabel: string;
  blockingTasks: BatchTaskBlockingItem[];
  onResolved: () => void;
  onRetryComplete?: () => void;
}

export function TaskBlockerDialog({
  open,
  onOpenChange,
  batchId,
  batchLabel,
  blockingTasks,
  onResolved,
  onRetryComplete,
}: TaskBlockerDialogProps) {
  const { api, user } = useScace();
  const [items, setItems] = useState<BatchTaskBlockingItem[]>(blockingTasks);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [waiveReasons, setWaiveReasons] = useState<Record<string, string>>({});
  const [waivingId, setWaivingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const allowWaive = canUserWaiveTasks(user);

  useEffect(() => {
    setItems(blockingTasks);
  }, [blockingTasks]);

  useEffect(() => {
    if (!open) return;
    void fetchOrgStaffOptions(api).then(setStaffOptions);
  }, [api, open]);

  const handleAssign = async (taskId: string, staffId: string) => {
    setBusyId(taskId);
    try {
      await api.productionTasks.updateBatchTask(batchId, taskId, {
        assignedStaffId: staffId === UNASSIGNED ? null : staffId,
      });
      const chosen = staffOptions.find((s) => s.id === staffId) ?? null;
      setItems((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, assignedStaff: chosen } : t)),
      );
      onResolved();
      toast.success("Task reassigned.");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to reassign task."));
    } finally {
      setBusyId(null);
    }
  };

  const handleSignOff = async (task: BatchTaskBlockingItem) => {
    setBusyId(task.id);
    try {
      await api.productionTasks.completeBatchTask(batchId, task.id, {});
      setItems((prev) => prev.filter((t) => t.id !== task.id));
      onResolved();
      toast.success(`Signed off: ${task.title}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to sign off task."));
    } finally {
      setBusyId(null);
    }
  };

  const handleWaive = async (task: BatchTaskBlockingItem) => {
    const reason = (waiveReasons[task.id] ?? "").trim();
    if (reason.length < 3) {
      toast.error("Enter a waiver reason (at least 3 characters).");
      return;
    }
    setBusyId(task.id);
    try {
      await api.productionTasks.waiveBatchTask(batchId, task.id, { reason });
      setItems((prev) => prev.filter((t) => t.id !== task.id));
      setWaivingId(null);
      onResolved();
      toast.success(`Waived: ${task.title}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to waive task."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl p-4 gap-3">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm text-destructive">
            <Lock className="h-4 w-4 shrink-0" />
            Batch Completion Blocked — Required Tasks Open
          </DialogTitle>
          <DialogDescription className="text-xs">
            <span className="font-medium text-foreground">{batchLabel}</span> cannot be closed until{" "}
            {items.length} required {items.length === 1 ? "task is" : "tasks are"} signed off or
            waived by a supervisor.
          </DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <div className="rounded-[4px] border border-emerald-500/30 bg-emerald-500/5 px-3 py-4 text-xs text-emerald-700 dark:text-emerald-300">
            All required tasks are now cleared. You can proceed with closing the batch.
          </div>
        ) : (
          <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-[4px] border border-border">
            {items.map((task) => (
              <div key={task.id} className="space-y-2 px-3 py-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-foreground">{task.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {task.parentTitle ? `Subtask of ${task.parentTitle} · ` : ""}
                      {task.assignedStaff ? task.assignedStaff.displayName : "Unassigned"}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Select
                      value={task.assignedStaff?.id ?? UNASSIGNED}
                      onValueChange={(val) => void handleAssign(task.id, val ?? UNASSIGNED)}
                      disabled={busyId === task.id}
                    >
                      <SelectTrigger className="h-7 w-36 text-[11px]">
                        <SelectValue placeholder="Reassign..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                        {staffOptions.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.displayName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyId === task.id}
                      onClick={() => void handleSignOff(task)}
                      className="h-7 px-2 text-xs whitespace-nowrap"
                    >
                      <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                      Sign off
                    </Button>
                    {allowWaive && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyId === task.id}
                        onClick={() =>
                          setWaivingId((prev) => (prev === task.id ? null : task.id))
                        }
                        className="h-7 px-2 text-xs whitespace-nowrap"
                      >
                        <ShieldAlert className="mr-1 h-3.5 w-3.5" />
                        Waive
                      </Button>
                    )}
                  </div>
                </div>
                {waivingId === task.id && (
                  <div className="flex items-center gap-2 pt-1">
                    <Input
                      value={waiveReasons[task.id] ?? ""}
                      onChange={(e) =>
                        setWaiveReasons((prev) => ({ ...prev, [task.id]: e.target.value }))
                      }
                      placeholder="Mandatory supervisor waiver reason..."
                      className="h-7 flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 px-2.5 text-xs whitespace-nowrap"
                      disabled={busyId === task.id}
                      onClick={() => void handleWaive(task)}
                    >
                      Confirm waive
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {items.length === 0 && onRetryComplete && (
            <Button
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onRetryComplete();
              }}
            >
              Complete batch now
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
