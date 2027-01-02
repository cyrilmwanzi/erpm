import { useCallback, useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@scace/ui/select";
import { useScace } from "@/src/store/useScaceStore";
import { TaskTemplateBuilder } from "./TaskTemplateBuilder";

interface RoutingOption {
  id: string;
  code: string;
  name: string;
  operations?: Array<{
    id: string;
    sequence: number;
    operationCode: string;
    name: string;
  }>;
}

export function RoutingTaskTemplatesPanel() {
  const { api, connection, isAuthenticated } = useScace();
  const isLive = Boolean(isAuthenticated && connection.orgId);
  const [routings, setRoutings] = useState<RoutingOption[]>([]);
  const [selectedRoutingId, setSelectedRoutingId] = useState<string>("");
  const [selectedOpId, setSelectedOpId] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const loadRoutings = useCallback(async () => {
    if (!isLive) return;
    setLoading(true);
    try {
      const res = await api.engineering.listRoutings({ limit: 50 });
      const items = ((res as { items?: RoutingOption[] }).items ?? []);
      setRoutings(items);
      if (items.length > 0 && !selectedRoutingId) {
        setSelectedRoutingId(items[0].id);
        const firstOps = items[0].operations ?? [];
        if (firstOps.length > 0) setSelectedOpId(firstOps[0].id);
      }
    } catch {
      setRoutings([]);
    } finally {
      setLoading(false);
    }
  }, [api, isLive, selectedRoutingId]);

  useEffect(() => {
    void loadRoutings();
  }, [loadRoutings]);

  useEffect(() => {
    if (!isLive || !selectedRoutingId) return;
    const current = routings.find((r) => r.id === selectedRoutingId);
    if (current?.operations && current.operations.length > 0) {
      if (!current.operations.some((op) => op.id === selectedOpId)) {
        setSelectedOpId(current.operations[0].id);
      }
      return;
    }
    void api.engineering
      .getRouting(selectedRoutingId)
      .then((detail) => {
        const ops = ((detail as { operations?: RoutingOption["operations"] }).operations ?? []);
        setRoutings((prev) =>
          prev.map((r) => (r.id === selectedRoutingId ? { ...r, operations: ops } : r)),
        );
        if (ops.length > 0) setSelectedOpId(ops[0].id);
      })
      .catch(() => undefined);
  }, [api, isLive, routings, selectedOpId, selectedRoutingId]);

  if (!isLive) return null;

  const activeRouting = routings.find((r) => r.id === selectedRoutingId) ?? null;
  const activeOps = activeRouting?.operations ?? [];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-foreground">
            Routing Operation Tasks &amp; Subtasks
          </h3>
          <p className="text-[11px] text-muted-foreground">
            Attach repeatable operator steps to specific routing operations. Batches inherit these
            automatically when built with that routing.
          </p>
        </div>

        {routings.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Select
              value={selectedRoutingId}
              onValueChange={(val) => {
                const nextId = val ?? "";
                setSelectedRoutingId(nextId);
                const r = routings.find((x) => x.id === nextId);
                setSelectedOpId(r?.operations?.[0]?.id ?? "");
              }}
            >
              <SelectTrigger className="h-7 w-48 text-xs">
                <SelectValue placeholder="Select routing..." />
              </SelectTrigger>
              <SelectContent>
                {routings.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.code} · {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {activeOps.length > 0 && (
              <Select value={selectedOpId} onValueChange={(val) => setSelectedOpId(val ?? "")}>
                <SelectTrigger className="h-7 w-52 text-xs">
                  <SelectValue placeholder="Select operation..." />
                </SelectTrigger>
                <SelectContent>
                  {activeOps.map((op) => (
                    <SelectItem key={op.id} value={op.id}>
                      {op.sequence}. {op.operationCode} · {op.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-[4px] border border-border px-3 py-4 text-center text-xs text-muted-foreground">
          Loading routings...
        </div>
      ) : routings.length === 0 ? (
        <div className="rounded-[4px] border border-border bg-muted/20 px-3 py-4 text-xs text-muted-foreground">
          No routings configured yet. Once a routing with operations is created, you can attach
          task and subtask checklists per operation here.
        </div>
      ) : selectedRoutingId && selectedOpId ? (
        <TaskTemplateBuilder
          ownerType="ROUTING_OPERATION"
          routingId={selectedRoutingId}
          operationId={selectedOpId}
          title="Operation Step Checklist"
          subtitle="Copied into matching Production Operations when batches are created."
        />
      ) : (
        <div className="rounded-[4px] border border-border bg-muted/20 px-3 py-4 text-xs text-muted-foreground">
          Select a routing operation to configure its tasks and subtasks.
        </div>
      )}
    </div>
  );
}
