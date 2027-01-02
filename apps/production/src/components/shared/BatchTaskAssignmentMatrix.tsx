import { useCallback, useEffect, useMemo, useState } from "react";
import { CornerDownRight, Plus, Trash2, Users } from "lucide-react";
import { Button } from "@scace/ui/button";
import { Input } from "@scace/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scace/ui/select";
import { Switch } from "@scace/ui/switch";
import { useScace } from "@/src/store/useScaceStore";
import {
  fetchOrgStaffOptions,
  makeLocalTaskId,
  type BatchTaskAssignmentDraft,
  type PreviewTaskTemplateItem,
  type StaffOption,
} from "@/src/lib/productionTasksApi";

interface AdHocDraftRow {
  localId: string;
  title: string;
  isRequired: boolean;
  estimatedMinutes: number;
  assignedStaffId: string;
}

interface BatchTaskAssignmentMatrixProps {
  bomId?: string | null;
  routingId?: string | null;
  onChange: (assignments: BatchTaskAssignmentDraft[]) => void;
}

const UNASSIGNED = "__UNASSIGNED__";

export function BatchTaskAssignmentMatrix({
  bomId,
  routingId,
  onChange,
}: BatchTaskAssignmentMatrixProps) {
  const { api, connection, isAuthenticated } = useScace();
  const isLive = Boolean(isAuthenticated && connection.orgId);
  const [templates, setTemplates] = useState<PreviewTaskTemplateItem[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [assigneeByTemplateId, setAssigneeByTemplateId] = useState<Record<string, string>>({});
  const [adHocRows, setAdHocRows] = useState<AdHocDraftRow[]>([]);
  const [bulkStaffId, setBulkStaffId] = useState<string>(UNASSIGNED);
  const [loading, setLoading] = useState(false);

  const loadPreview = useCallback(async () => {
    if (!isLive) return;
    setLoading(true);
    try {
      const [staff, previewRes] = await Promise.all([
        fetchOrgStaffOptions(api),
        bomId || routingId
          ? api.productionTasks.previewTemplates({
              bomId: bomId || null,
              routingId: routingId || null,
            })
          : Promise.resolve({ items: [] }),
      ]);
      setStaffOptions(staff);
      const items = ((previewRes as { items?: PreviewTaskTemplateItem[] }).items ?? []);
      setTemplates(items);
    } catch {
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  }, [api, bomId, isLive, routingId]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  // Emit serialized assignments whenever selection changes
  useEffect(() => {
    const drafts: BatchTaskAssignmentDraft[] = [];
    for (const tpl of templates) {
      const rootStaff = assigneeByTemplateId[tpl.sourceTemplateId];
      drafts.push({
        sourceTemplateId: tpl.sourceTemplateId,
        sourceType: tpl.sourceType,
        routingOperationId: tpl.routingOperationId,
        assignedStaffId: rootStaff && rootStaff !== UNASSIGNED ? rootStaff : null,
        applyToSubtasks: false,
      });
      for (const sub of tpl.subtasks) {
        const subStaff = assigneeByTemplateId[sub.sourceTemplateId];
        drafts.push({
          sourceTemplateId: sub.sourceTemplateId,
          sourceType: tpl.sourceType,
          routingOperationId: tpl.routingOperationId,
          assignedStaffId: subStaff && subStaff !== UNASSIGNED ? subStaff : null,
        });
      }
    }
    for (const ad of adHocRows) {
      if (!ad.title.trim()) continue;
      drafts.push({
        sourceType: "AD_HOC",
        title: ad.title.trim(),
        isRequired: ad.isRequired,
        estimatedMinutes: ad.estimatedMinutes,
        assignedStaffId: ad.assignedStaffId !== UNASSIGNED ? ad.assignedStaffId : null,
      });
    }
    onChange(drafts);
  }, [adHocRows, assigneeByTemplateId, onChange, templates]);

  const handleAssignRoot = (tpl: PreviewTaskTemplateItem, staffId: string) => {
    setAssigneeByTemplateId((prev) => {
      const next = { ...prev, [tpl.sourceTemplateId]: staffId };
      for (const sub of tpl.subtasks) {
        if (!prev[sub.sourceTemplateId] || prev[sub.sourceTemplateId] === UNASSIGNED) {
          next[sub.sourceTemplateId] = staffId;
        }
      }
      return next;
    });
  };

  const handleBulkAssignAll = () => {
    if (bulkStaffId === UNASSIGNED) return;
    const next: Record<string, string> = {};
    for (const tpl of templates) {
      next[tpl.sourceTemplateId] = bulkStaffId;
      for (const sub of tpl.subtasks) {
        next[sub.sourceTemplateId] = bulkStaffId;
      }
    }
    setAssigneeByTemplateId(next);
    setAdHocRows((prev) => prev.map((r) => ({ ...r, assignedStaffId: bulkStaffId })));
  };

  const addAdHocRow = () => {
    setAdHocRows((prev) => [
      ...prev,
      {
        localId: makeLocalTaskId(),
        title: "",
        isRequired: true,
        estimatedMinutes: 10,
        assignedStaffId: UNASSIGNED,
      },
    ]);
  };

  const counts = useMemo(() => {
    let total = 0;
    let assigned = 0;
    let required = 0;
    for (const tpl of templates) {
      total += 1;
      if (tpl.isRequired) required += 1;
      if (assigneeByTemplateId[tpl.sourceTemplateId] && assigneeByTemplateId[tpl.sourceTemplateId] !== UNASSIGNED) {
        assigned += 1;
      }
      for (const sub of tpl.subtasks) {
        total += 1;
        if (sub.isRequired) required += 1;
        if (assigneeByTemplateId[sub.sourceTemplateId] && assigneeByTemplateId[sub.sourceTemplateId] !== UNASSIGNED) {
          assigned += 1;
        }
      }
    }
    for (const ad of adHocRows) {
      if (!ad.title.trim()) continue;
      total += 1;
      if (ad.isRequired) required += 1;
      if (ad.assignedStaffId !== UNASSIGNED) assigned += 1;
    }
    return { total, assigned, required, unassigned: Math.max(0, total - assigned) };
  }, [adHocRows, assigneeByTemplateId, templates]);

  if (!isLive) return null;

  return (
    <div className="rounded-[4px] border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <h3 className="text-xs font-semibold text-foreground">Pre-Assign Batch Tasks</h3>
            <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
              {counts.total} steps · {counts.required} required · {counts.unassigned} unassigned
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Assigned top-level tasks sync directly to the ERP Workforce task list. You can reassign
            anyone at any time.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {staffOptions.length > 0 && templates.length > 0 && (
            <>
              <Select value={bulkStaffId} onValueChange={(val) => setBulkStaffId(val ?? UNASSIGNED)}>
                <SelectTrigger className="h-7 w-40 text-xs">
                  <SelectValue placeholder="Assign all to..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED}>Select staff...</SelectItem>
                  {staffOptions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleBulkAssignAll}
                disabled={bulkStaffId === UNASSIGNED}
                className="h-7 px-2 text-xs whitespace-nowrap"
              >
                Assign all
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addAdHocRow}
            className="h-7 px-2 text-xs whitespace-nowrap"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Ad-hoc task
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="px-3 py-4 text-center text-xs text-muted-foreground">
          Loading recipe &amp; routing tasks...
        </div>
      ) : templates.length === 0 && adHocRows.length === 0 ? (
        <div className="px-3 py-4 text-xs text-muted-foreground">
          This recipe/routing has no template tasks yet. You can add ad-hoc tasks here or define
          reusable tasks on the recipe detail screen.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {templates.map((tpl) => (
            <div key={tpl.sourceTemplateId} className="divide-y divide-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-foreground">
                    <span>{tpl.title}</span>
                    {tpl.isRequired && (
                      <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                        · Required
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {tpl.sourceType === "ROUTING_OPERATION"
                      ? `${tpl.operationCode ?? "OP"} · ${tpl.operationName ?? "Operation"}`
                      : "Recipe checklist"}
                    {tpl.defaultRoleHint ? ` · Role: ${tpl.defaultRoleHint}` : ""}
                    {tpl.estimatedMinutes > 0 ? ` · ${tpl.estimatedMinutes}m` : ""}
                  </div>
                </div>
                <Select
                  value={assigneeByTemplateId[tpl.sourceTemplateId] ?? UNASSIGNED}
                  onValueChange={(val) => handleAssignRoot(tpl, val ?? UNASSIGNED)}
                >
                  <SelectTrigger className="h-7 w-44 text-xs shrink-0">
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

              {tpl.subtasks.map((sub) => (
                <div
                  key={sub.sourceTemplateId}
                  className="flex flex-wrap items-center justify-between gap-2 bg-muted/15 py-1.5 pl-7 pr-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-foreground">
                    <CornerDownRight className="h-3 w-3 text-muted-foreground shrink-0" />
                    <span className="truncate">{sub.title}</span>
                    {sub.isRequired && (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 shrink-0">
                        · Req
                      </span>
                    )}
                    {sub.estimatedMinutes > 0 && (
                      <span className="font-mono text-[10px] tabular-nums text-muted-foreground shrink-0">
                        · {sub.estimatedMinutes}m
                      </span>
                    )}
                  </div>
                  <Select
                    value={assigneeByTemplateId[sub.sourceTemplateId] ?? UNASSIGNED}
                    onValueChange={(val) =>
                      setAssigneeByTemplateId((prev) => ({
                        ...prev,
                        [sub.sourceTemplateId]: val ?? UNASSIGNED,
                      }))
                    }
                  >
                    <SelectTrigger className="h-6 w-44 text-[11px] shrink-0">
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
              ))}
            </div>
          ))}

          {adHocRows.map((row) => (
            <div key={row.localId} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <Input
                value={row.title}
                onChange={(e) =>
                  setAdHocRows((prev) =>
                    prev.map((r) => (r.localId === row.localId ? { ...r, title: e.target.value } : r)),
                  )
                }
                placeholder="One-off batch task title..."
                className="h-7 flex-1 min-w-[180px] text-xs"
              />
              <label className="flex items-center gap-1 text-[11px] text-muted-foreground shrink-0 cursor-pointer">
                <Switch
                  checked={row.isRequired}
                  onCheckedChange={(checked) =>
                    setAdHocRows((prev) =>
                      prev.map((r) => (r.localId === row.localId ? { ...r, isRequired: checked } : r)),
                    )
                  }
                />
                Req
              </label>
              <Select
                value={row.assignedStaffId}
                onValueChange={(val) =>
                  setAdHocRows((prev) =>
                    prev.map((r) =>
                      r.localId === row.localId ? { ...r, assignedStaffId: val ?? UNASSIGNED } : r,
                    ),
                  )
                }
              >
                <SelectTrigger className="h-7 w-44 text-xs shrink-0">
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
                onClick={() => setAdHocRows((prev) => prev.filter((r) => r.localId !== row.localId))}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
