import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { Button } from "@scace/ui/button";
import { Input } from "@scace/ui/input";
import { Switch } from "@scace/ui/switch";
import { Textarea } from "@scace/ui/textarea";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { extractApiErrorMessage } from "@/src/lib/scaceApi";
import { makeLocalTaskId, type TaskTemplateNode } from "@/src/lib/productionTasksApi";

interface TaskTemplateBuilderProps {
  ownerType: "BOM" | "ROUTING_OPERATION";
  bomId?: string;
  routingId?: string;
  operationId?: string;
  title?: string;
  subtitle?: string;
  readOnly?: boolean;
  onSaved?: (count: number) => void;
}

interface RawTemplateItem {
  id: string;
  sequence: number;
  title: string;
  instructions?: string | null;
  estimatedMinutes?: number;
  isRequired?: boolean;
  defaultRoleHint?: string | null;
  subtasks?: RawTemplateItem[];
}

function fromApiTemplates(items: RawTemplateItem[]): TaskTemplateNode[] {
  return items.map((t, idx) => ({
    id: t.id,
    localId: t.id || makeLocalTaskId(),
    sequence: t.sequence ?? idx + 1,
    title: t.title ?? "",
    instructions: t.instructions ?? "",
    estimatedMinutes: Number(t.estimatedMinutes ?? 0),
    isRequired: t.isRequired !== false,
    defaultRoleHint: t.defaultRoleHint ?? "",
    subtasks: fromApiTemplates(t.subtasks ?? []),
  }));
}

function toApiTemplates(nodes: TaskTemplateNode[]) {
  return nodes
    .filter((n) => n.title.trim().length > 0)
    .map((n, idx) => ({
      ...(n.id ? { id: n.id } : {}),
      sequence: idx + 1,
      title: n.title.trim(),
      instructions: n.instructions.trim() || null,
      estimatedMinutes: Math.max(0, Math.floor(Number(n.estimatedMinutes) || 0)),
      isRequired: n.isRequired,
      defaultRoleHint: n.defaultRoleHint.trim() || null,
      subtasks: n.subtasks
        .filter((s) => s.title.trim().length > 0)
        .map((s, j) => ({
          ...(s.id ? { id: s.id } : {}),
          sequence: j + 1,
          title: s.title.trim(),
          instructions: s.instructions.trim() || null,
          estimatedMinutes: Math.max(0, Math.floor(Number(s.estimatedMinutes) || 0)),
          isRequired: s.isRequired,
          defaultRoleHint: s.defaultRoleHint.trim() || null,
        })),
    }));
}

export function TaskTemplateBuilder({
  ownerType,
  bomId,
  routingId,
  operationId,
  title = "Task & Subtask Checklist",
  subtitle = "Standard steps copied into every new batch so ownership and sign-offs stay traceable.",
  readOnly = false,
  onSaved,
}: TaskTemplateBuilderProps) {
  const { api, connection, isAuthenticated } = useScace();
  const [tasks, setTasks] = useState<TaskTemplateNode[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canQuery =
    Boolean(isAuthenticated && connection.orgId) &&
    (ownerType === "BOM" ? Boolean(bomId) : Boolean(routingId && operationId));

  const loadTemplates = useCallback(async () => {
    if (!canQuery) return;
    setLoading(true);
    setError(null);
    try {
      const res =
        ownerType === "BOM" && bomId
          ? await api.productionTasks.listBomTemplates(bomId)
          : await api.productionTasks.listRoutingOpTemplates(routingId!, operationId!);
      const items = ((res as { items?: RawTemplateItem[] }).items ?? []);
      const mapped = fromApiTemplates(items);
      setTasks(mapped);
      const exp: Record<string, boolean> = {};
      for (const item of mapped) exp[item.localId] = true;
      setExpanded(exp);
      setDirty(false);
    } catch (err) {
      setError(extractApiErrorMessage(err, "Unable to load task templates."));
    } finally {
      setLoading(false);
    }
  }, [api, bomId, canQuery, operationId, ownerType, routingId]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const updateTask = (localId: string, patch: Partial<TaskTemplateNode>) => {
    setTasks((prev) => prev.map((t) => (t.localId === localId ? { ...t, ...patch } : t)));
    setDirty(true);
  };

  const addTask = () => {
    const newId = makeLocalTaskId();
    setTasks((prev) => [
      ...prev,
      {
        localId: newId,
        sequence: prev.length + 1,
        title: "",
        instructions: "",
        estimatedMinutes: 15,
        isRequired: true,
        defaultRoleHint: "",
        subtasks: [],
      },
    ]);
    setExpanded((prev) => ({ ...prev, [newId]: true }));
    setDirty(true);
  };

  const removeTask = (localId: string) => {
    setTasks((prev) => prev.filter((t) => t.localId !== localId));
    setDirty(true);
  };

  const moveTask = (index: number, delta: -1 | 1) => {
    setTasks((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setDirty(true);
  };

  const addSubtask = (parentLocalId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.localId === parentLocalId
          ? {
              ...t,
              subtasks: [
                ...t.subtasks,
                {
                  localId: makeLocalTaskId(),
                  sequence: t.subtasks.length + 1,
                  title: "",
                  instructions: "",
                  estimatedMinutes: 5,
                  isRequired: true,
                  defaultRoleHint: t.defaultRoleHint,
                  subtasks: [],
                },
              ],
            }
          : t,
      ),
    );
    setExpanded((prev) => ({ ...prev, [parentLocalId]: true }));
    setDirty(true);
  };

  const updateSubtask = (
    parentLocalId: string,
    subLocalId: string,
    patch: Partial<TaskTemplateNode>,
  ) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.localId === parentLocalId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) =>
                s.localId === subLocalId ? { ...s, ...patch } : s,
              ),
            }
          : t,
      ),
    );
    setDirty(true);
  };

  const removeSubtask = (parentLocalId: string, subLocalId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.localId === parentLocalId
          ? { ...t, subtasks: t.subtasks.filter((s) => s.localId !== subLocalId) }
          : t,
      ),
    );
    setDirty(true);
  };

  const handleSave = async () => {
    if (!canQuery) return;
    const cleaned = toApiTemplates(tasks);
    const hasEmptyTitledRow = tasks.some((t) => t.title.trim().length === 0);
    if (hasEmptyTitledRow) {
      toast.error("Give each task a title or remove blank rows before saving.");
      return;
    }
    setSaving(true);
    try {
      const res =
        ownerType === "BOM" && bomId
          ? await api.productionTasks.replaceBomTemplates(bomId, { templates: cleaned })
          : await api.productionTasks.replaceRoutingOpTemplates(routingId!, operationId!, {
              templates: cleaned,
            });
      const savedItems = ((res as { items?: RawTemplateItem[] }).items ?? []);
      setTasks(fromApiTemplates(savedItems));
      setDirty(false);
      toast.success("Task template checklist saved.");
      onSaved?.(savedItems.length);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Failed to save task templates."));
    } finally {
      setSaving(false);
    }
  };

  const totalSubtasks = tasks.reduce((sum, t) => sum + t.subtasks.length, 0);
  const totalMinutes = tasks.reduce(
    (sum, t) =>
      sum +
      (Number(t.estimatedMinutes) || 0) +
      t.subtasks.reduce((s, sub) => s + (Number(sub.estimatedMinutes) || 0), 0),
    0,
  );

  if (!canQuery) {
    return (
      <div className="rounded-[4px] border border-border bg-muted/20 px-3 py-4 text-xs text-muted-foreground">
        Save this {ownerType === "BOM" ? "recipe" : "routing operation"} to a live server first to
        configure reusable tasks and subtasks.
      </div>
    );
  }

  return (
    <div className="rounded-[4px] border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold text-foreground">{title}</h3>
            <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
              {tasks.length} {tasks.length === 1 ? "task" : "tasks"} · {totalSubtasks} subtasks ·{" "}
              {totalMinutes}m est.
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addTask}
              className="h-7 px-2 text-xs whitespace-nowrap"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add task
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSave()}
              disabled={saving || !dirty}
              className="h-7 px-2.5 text-xs whitespace-nowrap"
            >
              <Save className="mr-1 h-3.5 w-3.5" />
              {saving ? "Saving..." : dirty ? "Save checklist" : "Saved"}
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="border-b border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <div className="px-3 py-6 text-center text-xs text-muted-foreground">
          Loading task templates...
        </div>
      ) : tasks.length === 0 ? (
        <div className="px-3 py-6 text-center text-xs text-muted-foreground">
          No standard tasks defined yet. Add tasks and subtasks to track who executes each step on
          future batches.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {tasks.map((task, idx) => {
            const isOpen = expanded[task.localId] ?? true;
            return (
              <div key={task.localId} className="px-3 py-2.5">
                <div className="flex flex-wrap items-start gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [task.localId]: !isOpen }))
                    }
                    className="mt-1.5 text-muted-foreground hover:text-foreground shrink-0"
                    aria-label={isOpen ? "Collapse task" : "Expand task"}
                  >
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <span className="mt-1.5 w-5 text-center font-mono text-[11px] tabular-nums text-muted-foreground shrink-0">
                    {idx + 1}
                  </span>

                  <div className="flex-1 min-w-[220px] space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={task.title}
                        onChange={(e) => updateTask(task.localId, { title: e.target.value })}
                        placeholder="Task title (e.g., Weigh dry ingredients & verify allergen label)"
                        disabled={readOnly}
                        className="h-7 flex-1 min-w-[180px] text-xs"
                      />
                      <Input
                        value={task.defaultRoleHint}
                        onChange={(e) =>
                          updateTask(task.localId, { defaultRoleHint: e.target.value })
                        }
                        placeholder="Role hint (e.g., Baker)"
                        disabled={readOnly}
                        className="h-7 w-32 text-xs"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <Input
                          type="number"
                          min={0}
                          value={task.estimatedMinutes}
                          onChange={(e) =>
                            updateTask(task.localId, {
                              estimatedMinutes: Number(e.target.value) || 0,
                            })
                          }
                          disabled={readOnly}
                          className="h-7 w-16 text-xs font-mono tabular-nums text-right"
                        />
                        <span className="text-[11px] text-muted-foreground">min</span>
                      </div>
                      <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground shrink-0 cursor-pointer">
                        <Switch
                          checked={task.isRequired}
                          onCheckedChange={(checked) =>
                            updateTask(task.localId, { isRequired: checked })
                          }
                          disabled={readOnly}
                        />
                        Required
                      </label>
                    </div>

                    {isOpen && (
                      <div className="space-y-2 pt-0.5">
                        <Textarea
                          value={task.instructions}
                          onChange={(e) =>
                            updateTask(task.localId, { instructions: e.target.value })
                          }
                          placeholder="Optional SOP notes or target reading..."
                          disabled={readOnly}
                          rows={2}
                          className="min-h-[44px] text-xs resize-y"
                        />

                        {task.subtasks.length > 0 && (
                          <div className="divide-y divide-border/70 border-t border-border/70 pt-1">
                            {task.subtasks.map((sub, subIdx) => (
                              <div
                                key={sub.localId}
                                className="flex flex-wrap items-center gap-2 py-1.5 pl-4"
                              >
                                <CornerDownRight className="h-3 w-3 text-muted-foreground shrink-0" />
                                <span className="font-mono text-[10px] tabular-nums text-muted-foreground w-6 shrink-0">
                                  {idx + 1}.{subIdx + 1}
                                </span>
                                <Input
                                  value={sub.title}
                                  onChange={(e) =>
                                    updateSubtask(task.localId, sub.localId, {
                                      title: e.target.value,
                                    })
                                  }
                                  placeholder="Subtask step..."
                                  disabled={readOnly}
                                  className="h-7 flex-1 min-w-[160px] text-xs"
                                />
                                <Input
                                  type="number"
                                  min={0}
                                  value={sub.estimatedMinutes}
                                  onChange={(e) =>
                                    updateSubtask(task.localId, sub.localId, {
                                      estimatedMinutes: Number(e.target.value) || 0,
                                    })
                                  }
                                  disabled={readOnly}
                                  className="h-7 w-14 text-xs font-mono tabular-nums text-right"
                                />
                                <span className="text-[10px] text-muted-foreground">m</span>
                                <label className="flex items-center gap-1 text-[11px] text-muted-foreground shrink-0 cursor-pointer">
                                  <Switch
                                    checked={sub.isRequired}
                                    onCheckedChange={(checked) =>
                                      updateSubtask(task.localId, sub.localId, {
                                        isRequired: checked,
                                      })
                                    }
                                    disabled={readOnly}
                                  />
                                  Req
                                </label>
                                {!readOnly && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => removeSubtask(task.localId, sub.localId)}
                                    className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {!readOnly && (
                          <div className="pl-4">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => addSubtask(task.localId)}
                              className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                            >
                              <Plus className="mr-1 h-3 w-3" />
                              Add subtask
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => moveTask(idx, -1)}
                        disabled={idx === 0}
                        className="h-7 w-7 p-0"
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => moveTask(idx, 1)}
                        disabled={idx === tasks.length - 1}
                        className="h-7 w-7 p-0"
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeTask(task.localId)}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                        title="Remove task"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
