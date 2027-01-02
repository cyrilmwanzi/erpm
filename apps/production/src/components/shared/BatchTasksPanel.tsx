import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CornerDownRight,
  History,
  Plus,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@scace/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scace/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@scace/ui/sheet";
import { Switch } from "@scace/ui/switch";
import { Textarea } from "@scace/ui/textarea";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { extractApiErrorMessage } from "@/src/lib/scaceApi";
import {
  canUserWaiveTasks,
  fetchOrgStaffOptions,
  formatShortTimestamp,
  formatTaskEventLabel,
  formatTaskStatusLabel,
  type BatchTaskEventRecord,
  type BatchTaskRecord,
  type BatchTaskSummary,
  type StaffOption,
} from "@/src/lib/productionTasksApi";

type TaskFilter = "ALL" | "MINE" | "REQUIRED" | "OPEN" | "UNASSIGNED" | "DONE";

const UNASSIGNED = "__UNASSIGNED__";

interface BatchTasksPanelProps {
  batchId: string;
  batchNumber?: string;
  refreshKey?: number;
  onSummaryChange?: (summary: BatchTaskSummary) => void;
}

export function BatchTasksPanel({
  batchId,
  batchNumber,
  refreshKey = 0,
  onSummaryChange,
}: BatchTasksPanelProps) {
  const { api, connection, isAuthenticated, user } = useScace();
  const isLive = Boolean(isAuthenticated && connection.orgId);
  const [tasks, setTasks] = useState<BatchTaskRecord[]>([]);
  const [summary, setSummary] = useState<BatchTaskSummary | null>(null);
  const [events, setEvents] = useState<BatchTaskEventRecord[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [filter, setFilter] = useState<TaskFilter>("ALL");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [activeTask, setActiveTask] = useState<BatchTaskRecord | null>(null);
  const [activeSubtasksOwnerTitle, setActiveSubtasksOwnerTitle] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  // Add ad-hoc task dialog
  const [addOpen, setAddOpen] = useState(false);
  const [addParentId, setAddParentId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newInstructions, setNewInstructions] = useState("");
  const [newMinutes, setNewMinutes] = useState("10");
  const [newRequired, setNewRequired] = useState(true);
  const [newStaffId, setNewStaffId] = useState(UNASSIGNED);

  // Drawer action notes / waiver
  const [completionNote, setCompletionNote] = useState("");
  const [waiveReason, setWaiveReason] = useState("");

  const allowWaive = canUserWaiveTasks(user);

  const loadData = useCallback(async () => {
    if (!isLive || !batchId) return;
    setLoading(true);
    try {
      const [tasksRes, eventsRes, staff] = await Promise.all([
        api.productionTasks.getBatchTasks(batchId),
        api.productionTasks.listBatchTaskEvents(batchId),
        fetchOrgStaffOptions(api),
      ]);
      const tPayload = tasksRes as unknown as {
        items?: BatchTaskRecord[];
        summary?: BatchTaskSummary;
      };
      const ePayload = eventsRes as unknown as { items?: BatchTaskEventRecord[] };
      const nextTasks = tPayload.items ?? [];
      setTasks(nextTasks);
      setSummary(tPayload.summary ?? null);
      if (tPayload.summary) onSummaryChange?.(tPayload.summary);
      setEvents(ePayload.items ?? []);
      setStaffOptions(staff);
      setExpanded((prev) => {
        const next = { ...prev };
        for (const t of nextTasks) {
          if (next[t.id] === undefined) next[t.id] = true;
        }
        return next;
      });
      if (activeTask) {
        let refreshed: BatchTaskRecord | null = null;
        for (const root of nextTasks) {
          if (root.id === activeTask.id) {
            refreshed = root;
            break;
          }
          const sub = root.subtasks.find((s) => s.id === activeTask.id);
          if (sub) {
            refreshed = sub;
            break;
          }
        }
        setActiveTask(refreshed);
      }
    } catch {
      // Quietly handle non-UUID local/mock batch IDs
    } finally {
      setLoading(false);
    }
  }, [activeTask?.id, api, batchId, isLive, onSummaryChange]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  const currentUserNameLower = (user?.name ?? "").trim().toLowerCase();

  const matchesFilter = useCallback(
    (t: BatchTaskRecord): boolean => {
      switch (filter) {
        case "MINE":
          return Boolean(
            currentUserNameLower &&
              t.assignedStaff?.displayName?.toLowerCase() === currentUserNameLower,
          );
        case "REQUIRED":
          return t.isRequired;
        case "OPEN":
          return t.status === "TODO" || t.status === "IN_PROGRESS";
        case "UNASSIGNED":
          return !t.assignedStaffId && t.status !== "CANCELLED";
        case "DONE":
          return t.status === "DONE" || t.status === "WAIVED";
        case "ALL":
        default:
          return true;
      }
    },
    [currentUserNameLower, filter],
  );

  const visibleTasks = useMemo(() => {
    if (filter === "ALL") return tasks;
    return tasks
      .map((root) => {
        const matchingSubtasks = root.subtasks.filter(matchesFilter);
        if (matchesFilter(root) || matchingSubtasks.length > 0) {
          return {
            ...root,
            subtasks: matchesFilter(root) ? root.subtasks : matchingSubtasks,
          };
        }
        return null;
      })
      .filter((x): x is BatchTaskRecord => x !== null);
  }, [filter, matchesFilter, tasks]);

  const handleAssign = async (task: BatchTaskRecord, staffId: string, cascade = false) => {
    setBusyTaskId(task.id);
    try {
      await api.productionTasks.updateBatchTask(batchId, task.id, {
        assignedStaffId: staffId === UNASSIGNED ? null : staffId,
        applyToSubtasks: cascade,
      });
      toast.success(staffId === UNASSIGNED ? "Task unassigned." : "Assignee updated.");
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to update assignee."));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleToggleDone = async (task: BatchTaskRecord, checked: boolean) => {
    setBusyTaskId(task.id);
    try {
      if (checked) {
        await api.productionTasks.completeBatchTask(batchId, task.id, {
          completionNotes: completionNote.trim() || null,
        });
        toast.success(`Signed off: ${task.title}`);
      } else {
        await api.productionTasks.reopenBatchTask(batchId, task.id, {});
        toast.success(`Reopened: ${task.title}`);
      }
      setCompletionNote("");
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to update task status."));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleStart = async (task: BatchTaskRecord) => {
    setBusyTaskId(task.id);
    try {
      await api.productionTasks.startBatchTask(batchId, task.id, {});
      toast.success("Task started.");
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to start task."));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleWaive = async (task: BatchTaskRecord) => {
    if (waiveReason.trim().length < 3) {
      toast.error("Provide a reason (at least 3 characters) to waive this required task.");
      return;
    }
    setBusyTaskId(task.id);
    try {
      await api.productionTasks.waiveBatchTask(batchId, task.id, {
        reason: waiveReason.trim(),
      });
      toast.success("Required task waived.");
      setWaiveReason("");
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to waive task."));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleCreateTask = async () => {
    if (!newTitle.trim()) {
      toast.error("Task title is required.");
      return;
    }
    try {
      await api.productionTasks.createBatchTask(batchId, {
        parentTaskId: addParentId,
        title: newTitle.trim(),
        instructions: newInstructions.trim() || null,
        estimatedMinutes: Math.max(0, Number(newMinutes) || 0),
        isRequired: newRequired,
        assignedStaffId: newStaffId === UNASSIGNED ? null : newStaffId,
      });
      toast.success(addParentId ? "Subtask added." : "Batch task added.");
      setAddOpen(false);
      setAddParentId(null);
      setNewTitle("");
      setNewInstructions("");
      setNewMinutes("10");
      setNewRequired(true);
      setNewStaffId(UNASSIGNED);
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Unable to add task."));
    }
  };

  const openTaskDrawer = (task: BatchTaskRecord, parentTitle: string | null) => {
    setActiveTask(task);
    setActiveSubtasksOwnerTitle(parentTitle);
    setCompletionNote(task.completionNotes ?? "");
    setWaiveReason(task.waivedReason ?? "");
  };

  if (!isLive) return null;

  const pct =
    summary && summary.requiredTotal > 0
      ? Math.round((summary.requiredDone / summary.requiredTotal) * 100)
      : summary && summary.totalTasks > 0
        ? Math.round(((summary.doneCount + summary.waivedCount) / summary.totalTasks) * 100)
        : 100;

  return (
    <div className="rounded-[4px] border border-border bg-background">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-foreground">
              Tasks &amp; Responsibility
            </h3>
            {summary && (
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {summary.requiredDone}/{summary.requiredTotal} required signed off ·{" "}
                {summary.unassignedCount} unassigned
              </span>
            )}
          </div>
          <div className="mt-1.5 h-1.5 w-48 max-w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant={showLog ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowLog((v) => !v)}
            className="h-7 px-2 text-xs whitespace-nowrap"
          >
            <History className="mr-1 h-3.5 w-3.5" />
            Log ({events.length})
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setAddParentId(null);
              setAddOpen(true);
            }}
            className="h-7 px-2 text-xs whitespace-nowrap"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add task
          </Button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/20 px-3 py-1.5">
        {(
          [
            ["ALL", "All"],
            ["MINE", "My Tasks"],
            ["REQUIRED", "Required"],
            ["OPEN", "Open"],
            ["UNASSIGNED", "Unassigned"],
            ["DONE", "Done / Waived"],
          ] as Array<[TaskFilter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-[3px] px-2 py-1 text-[11px] whitespace-nowrap transition-colors ${
              filter === key
                ? "bg-background font-medium text-foreground border border-border"
                : "text-muted-foreground hover:text-foreground border border-transparent"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Task ledger */}
      {loading && tasks.length === 0 ? (
        <div className="px-3 py-6 text-center text-xs text-muted-foreground">
          Loading batch tasks...
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="px-3 py-6 text-center text-xs text-muted-foreground">
          {tasks.length === 0
            ? "No tasks attached to this batch yet. Add one above or configure templates on the recipe/routing."
            : "No tasks match the selected filter."}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {visibleTasks.map((task) => {
            const isDone = task.status === "DONE" || task.status === "WAIVED";
            const isOpen = expanded[task.id] ?? true;
            const subDone = task.subtasks.filter(
              (s) => s.status === "DONE" || s.status === "WAIVED",
            ).length;

            return (
              <div key={task.id}>
                <div className="flex flex-wrap items-center gap-2 px-3 py-2 hover:bg-muted/20">
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [task.id]: !isOpen }))
                    }
                    className={`text-muted-foreground hover:text-foreground shrink-0 ${
                      task.subtasks.length === 0 ? "invisible" : ""
                    }`}
                    aria-label="Toggle subtasks"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <Checkbox
                    checked={isDone}
                    disabled={busyTaskId === task.id}
                    onCheckedChange={(checked) =>
                      void handleToggleDone(task, Boolean(checked))
                    }
                    aria-label={`Sign off ${task.title}`}
                  />

                  <button
                    type="button"
                    onClick={() => openTaskDrawer(task, null)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-foreground">
                      <span className={isDone ? "line-through text-muted-foreground" : ""}>
                        {task.title}
                      </span>
                      {task.isRequired && (
                        <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                          · Required
                        </span>
                      )}
                      <span className="text-[11px] font-normal text-muted-foreground">
                        · {formatTaskStatusLabel(task.status)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground font-mono tabular-nums">
                      <span>
                        {task.productionOperation
                          ? task.productionOperation.operationCode
                          : task.sourceType === "RECIPE"
                            ? "Recipe"
                            : "Ad-hoc"}
                      </span>
                      {task.subtasks.length > 0 && (
                        <span>
                          · {subDone}/{task.subtasks.length} subtasks
                        </span>
                      )}
                      {task.workItem && <span>· ERP {task.workItem.itemNumber}</span>}
                      {task.completedAt && (
                        <span>
                          · Done {formatShortTimestamp(task.completedAt)}
                          {task.completedByStaff
                            ? ` by ${task.completedByStaff.displayName}`
                            : ""}
                        </span>
                      )}
                      {task.status === "WAIVED" && task.waivedAt && (
                        <span>· Waived {formatShortTimestamp(task.waivedAt)}</span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Select
                      value={task.assignedStaffId ?? UNASSIGNED}
                      onValueChange={(val) => void handleAssign(task, val ?? UNASSIGNED, false)}
                      disabled={busyTaskId === task.id}
                    >
                      <SelectTrigger className="h-7 w-40 text-xs">
                        <SelectValue placeholder="Unassigned" />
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
                      variant="ghost"
                      size="sm"
                      title="Add subtask"
                      onClick={() => {
                        setAddParentId(task.id);
                        setAddOpen(true);
                      }}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {isOpen && task.subtasks.length > 0 && (
                  <div className="divide-y divide-border/50 border-t border-border/50 bg-muted/10">
                    {task.subtasks.map((sub) => {
                      const subIsDone = sub.status === "DONE" || sub.status === "WAIVED";
                      return (
                        <div
                          key={sub.id}
                          className="flex flex-wrap items-center gap-2 py-1.5 pl-10 pr-3 hover:bg-muted/20"
                        >
                          <CornerDownRight className="h-3 w-3 text-muted-foreground shrink-0" />
                          <Checkbox
                            checked={subIsDone}
                            disabled={busyTaskId === sub.id}
                            onCheckedChange={(checked) =>
                              void handleToggleDone(sub, Boolean(checked))
                            }
                            aria-label={`Sign off ${sub.title}`}
                          />
                          <button
                            type="button"
                            onClick={() => openTaskDrawer(sub, task.title)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex flex-wrap items-center gap-1 text-xs text-foreground">
                              <span
                                className={
                                  subIsDone ? "line-through text-muted-foreground" : ""
                                }
                              >
                                {sub.title}
                              </span>
                              {sub.isRequired && (
                                <span className="text-[10px] text-amber-600 dark:text-amber-400">
                                  · Req
                                </span>
                              )}
                            </div>
                            {(sub.completedAt || sub.status === "WAIVED") && (
                              <div className="font-mono text-[10px] tabular-nums text-muted-foreground">
                                {sub.status === "WAIVED"
                                  ? `Waived ${formatShortTimestamp(sub.waivedAt)}`
                                  : `Signed off ${formatShortTimestamp(sub.completedAt)}${
                                      sub.completedByStaff
                                        ? ` by ${sub.completedByStaff.displayName}`
                                        : ""
                                    }`}
                              </div>
                            )}
                          </button>
                          <Select
                            value={sub.assignedStaffId ?? UNASSIGNED}
                            onValueChange={(val) => void handleAssign(sub, val ?? UNASSIGNED, false)}
                            disabled={busyTaskId === sub.id}
                          >
                            <SelectTrigger className="h-6 w-36 text-[11px] shrink-0">
                              <SelectValue placeholder="Unassigned" />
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
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Responsibility Timeline */}
      {showLog && (
        <div className="border-t border-border bg-muted/15 px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Responsibility Timeline {batchNumber ? `· ${batchNumber}` : ""}
            </h4>
          </div>
          {events.length === 0 ? (
            <div className="text-xs text-muted-foreground">No task activity logged yet.</div>
          ) : (
            <div className="max-h-56 divide-y divide-border/60 overflow-y-auto">
              {events.map((ev) => (
                <div key={ev.id} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5 text-[11px]">
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-foreground">
                      {formatTaskEventLabel(ev.eventType)}
                    </span>{" "}
                    <span className="text-muted-foreground">· {ev.batchTask.title}</span>
                    {ev.toStaff && (
                      <span className="text-foreground">
                        {" "}
                        → {ev.toStaff.displayName}
                        {ev.fromStaff ? ` (was ${ev.fromStaff.displayName})` : ""}
                      </span>
                    )}
                    {ev.note && (
                      <span className="text-muted-foreground"> — {ev.note}</span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] tabular-nums text-muted-foreground shrink-0">
                    {ev.actorStaff ? `${ev.actorStaff.displayName} · ` : ""}
                    {formatShortTimestamp(ev.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Task Detail Drawer */}
      <Sheet open={Boolean(activeTask)} onOpenChange={(o) => !o && setActiveTask(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          {activeTask && (
            <>
              <SheetHeader>
                <SheetTitle className="text-sm">{activeTask.title}</SheetTitle>
                <SheetDescription className="text-xs font-mono tabular-nums">
                  {activeSubtasksOwnerTitle ? `Subtask of ${activeSubtasksOwnerTitle} · ` : ""}
                  {formatTaskStatusLabel(activeTask.status)}
                  {activeTask.isRequired ? " · Required" : " · Optional"}
                  {activeTask.workItem ? ` · ERP ${activeTask.workItem.itemNumber}` : ""}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-4 space-y-4 text-xs">
                {activeTask.instructions && (
                  <div className="rounded-[4px] border border-border bg-muted/20 p-2.5 text-foreground whitespace-pre-wrap">
                    {activeTask.instructions}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">Assigned Owner</Label>
                  <Select
                    value={activeTask.assignedStaffId ?? UNASSIGNED}
                    onValueChange={(val) => void handleAssign(activeTask, val ?? UNASSIGNED, false)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Unassigned" />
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
                  {activeTask.subtasks.length > 0 && activeTask.assignedStaffId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1.5 text-[11px] text-muted-foreground"
                      onClick={() =>
                        void handleAssign(activeTask, activeTask.assignedStaffId!, true)
                      }
                    >
                      Apply owner to all subtasks
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-[4px] border border-border p-2.5 font-mono text-[11px] tabular-nums">
                  <div>
                    <div className="text-[10px] text-muted-foreground">Started</div>
                    <div>{formatShortTimestamp(activeTask.startedAt)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground">Signed off</div>
                    <div>{formatShortTimestamp(activeTask.completedAt)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground">Completed by</div>
                    <div className="font-sans">
                      {activeTask.completedByStaff?.displayName ?? "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground">Due</div>
                    <div>{formatShortTimestamp(activeTask.dueAt)}</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Sign-off Notes</Label>
                  <Textarea
                    value={completionNote}
                    onChange={(e) => setCompletionNote(e.target.value)}
                    placeholder="Reading, temperature, lot check, or handoff note..."
                    rows={3}
                    className="text-xs"
                  />
                  <div className="flex flex-wrap gap-2 pt-1">
                    {activeTask.status === "TODO" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => void handleStart(activeTask)}
                      >
                        <Clock className="mr-1 h-3.5 w-3.5" />
                        Start
                      </Button>
                    )}
                    {activeTask.status !== "DONE" ? (
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => void handleToggleDone(activeTask, true)}
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                        Sign off complete
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => void handleToggleDone(activeTask, false)}
                      >
                        <RotateCcw className="mr-1 h-3.5 w-3.5" />
                        Reopen
                      </Button>
                    )}
                  </div>
                </div>

                {allowWaive &&
                  activeTask.isRequired &&
                  activeTask.status !== "DONE" &&
                  activeTask.status !== "WAIVED" && (
                    <div className="space-y-1.5 border-t border-border pt-3">
                      <Label className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Supervisor Waiver (Bypass Requirement)
                      </Label>
                      <Textarea
                        value={waiveReason}
                        onChange={(e) => setWaiveReason(e.target.value)}
                        placeholder="Mandatory reason for waiving this required step..."
                        rows={2}
                        className="text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => void handleWaive(activeTask)}
                      >
                        Waive with reason
                      </Button>
                    </div>
                  )}

                {activeTask.status === "WAIVED" && activeTask.waivedReason && (
                  <div className="rounded-[4px] border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs">
                    <div className="font-medium text-amber-700 dark:text-amber-300">
                      Waiver reason
                    </div>
                    <div className="mt-0.5 text-foreground">{activeTask.waivedReason}</div>
                  </div>
                )}

                <div className="border-t border-border pt-3">
                  <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                    Task Audit Trail
                  </div>
                  <div className="space-y-1.5">
                    {events
                      .filter((ev) => ev.batchTaskId === activeTask.id)
                      .map((ev) => (
                        <div key={ev.id} className="text-[11px] text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {formatTaskEventLabel(ev.eventType)}
                          </span>
                          {ev.toStaff ? ` → ${ev.toStaff.displayName}` : ""}
                          {ev.note ? ` · ${ev.note}` : ""} ·{" "}
                          <span className="font-mono text-[10px] tabular-nums">
                            {formatShortTimestamp(ev.createdAt)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Add ad-hoc task/subtask dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md p-4 gap-3">
          <DialogHeader>
            <DialogTitle className="text-sm">
              {addParentId ? "Add Subtask" : "Add Batch Task"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Add an extra traceable step directly to this batch.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Double-check glaze viscosity before dipping"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Instructions (optional)</Label>
              <Textarea
                value={newInstructions}
                onChange={(e) => setNewInstructions(e.target.value)}
                rows={2}
                className="text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Assign to</Label>
                <Select value={newStaffId} onValueChange={(val) => setNewStaffId(val ?? UNASSIGNED)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Unassigned" />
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
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Est. minutes</Label>
                <Input
                  type="number"
                  min={0}
                  value={newMinutes}
                  onChange={(e) => setNewMinutes(e.target.value)}
                  className="h-8 text-xs font-mono tabular-nums"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <Switch checked={newRequired} onCheckedChange={setNewRequired} />
              Required before batch completion
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void handleCreateTask()}>
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
