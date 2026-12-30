import { useEffect, useMemo, useState } from "react";
import { Search, ArrowRight, Factory, Flame, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@scace/ui/dialog";
import { Input } from "@scace/ui/input";
import { useScace } from "@/src/store/useScaceStore";
import type { RouteId } from "@/src/types/scace";

interface SearchItem {
  group: string;
  label: string;
  meta: string;
  route: RouteId;
  entityId?: string;
}

export function CommandPalette() {
  const {
    commandOpen,
    setCommandOpen,
    navigate,
    connection,
    factoryOrders,
    factoryBatches,
    specs,
    lots,
    approvals,
    workflows,
    bakeryOrders,
    bakeryBatches,
    bakeryRecipes,
    bakeryLots,
  } = useScace();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const isBakery = connection.facilityMode === "bakery";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandOpen, setCommandOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, commandOpen]);

  const allItems = useMemo<SearchItem[]>(() => {
    const factoryPages: SearchItem[] = [
      { group: "Factory Screens", label: "Command Center", meta: "SP · MES", route: "f-command" },
      { group: "Factory Screens", label: "Orders & Preorders", meta: "SP", route: "f-orders" },
      { group: "Factory Screens", label: "Shortage Board (Cross-Order)", meta: "ALERT", route: "f-shortages" },
      { group: "Factory Screens", label: "Dispatch & Schedule", meta: "SP", route: "f-dispatch" },
      { group: "Factory Screens", label: "Operator Station", meta: "SP", route: "f-operator" },
      { group: "Factory Screens", label: "QA Inspection", meta: "SP", route: "f-qa" },
      { group: "Factory Screens", label: "Batches, Yield & Costing", meta: "EBR", route: "f-batches" },
      { group: "Factory Screens", label: "Engineering & BOMs", meta: "SP", route: "f-engineering" },
      { group: "Factory Screens", label: "Inventory & Lots", meta: "SP", route: "f-inventory" },
      { group: "Factory Screens", label: "Fulfillment", meta: "SP", route: "f-fulfillment" },
      { group: "Factory Screens", label: "Approvals", meta: "SP", route: "f-approvals" },
      { group: "Factory Screens", label: "Workflows", meta: "SP", route: "f-workflows" },
      { group: "Factory Screens", label: "Production Settings", meta: "SP", route: "f-settings" },
    ];
    const bakeryPages: SearchItem[] = [
      { group: "Bakery Screens", label: "Bakery Command Center", meta: "SB · BAKERY", route: "b-command" },
      { group: "Bakery Screens", label: "Bakery Orders & Preorders", meta: "SB", route: "b-orders" },
      { group: "Bakery Screens", label: "Shortage Board (Cross-Order)", meta: "ALERT", route: "b-shortages" },
      { group: "Bakery Screens", label: "Bake Schedule & Ovens", meta: "SB", route: "b-schedule" },
      { group: "Bakery Screens", label: "Baker & Mixing Station", meta: "SB", route: "b-station" },
      { group: "Bakery Screens", label: "QA & Food Safety Gate", meta: "SB", route: "b-qa" },
      { group: "Bakery Screens", label: "Batches, Yield & Costing", meta: "SB", route: "b-batches" },
      { group: "Bakery Screens", label: "Recipes & Formulas", meta: "SB", route: "b-recipes" },
      { group: "Bakery Screens", label: "Ingredient Lots & Cold Storage", meta: "SB", route: "b-inventory" },
      { group: "Bakery Screens", label: "Wholesale & Café Fulfillment", meta: "SB", route: "b-fulfillment" },
      { group: "Bakery Screens", label: "Approvals", meta: "SB", route: "f-approvals" },
      { group: "Bakery Screens", label: "Workflows", meta: "SB", route: "f-workflows" },
      { group: "Bakery Screens", label: "Bakery Settings", meta: "SB", route: "b-settings" },
    ];
    const systemPages: SearchItem[] = [
      { group: "System", label: "API & Instance Setup (Switch Facility)", meta: "api.scace.io", route: "setup" },
      { group: "System", label: "Sign In / Operator PIN", meta: "Auth", route: "signin" },
    ];

    const records: SearchItem[] = isBakery
      ? [
          ...bakeryOrders.filter((o) => o.status !== "DISPATCHED").map((o) => ({ group: "Orders", label: `${o.id} · ${o.customer}`, meta: o.status, route: "b-order-detail" as RouteId, entityId: o.id })),
          ...bakeryBatches.map((b) => ({ group: "Batches", label: `${b.id} · ${b.product}`, meta: b.status, route: "b-batch-detail" as RouteId, entityId: b.id })),
          ...bakeryRecipes.map((r) => ({ group: "Recipes", label: `${r.id} · ${r.name}`, meta: `${r.hydrationPct}% hydr.`, route: "b-recipe-detail" as RouteId, entityId: r.id })),
          ...bakeryLots.map((l) => ({ group: "Ingredient Lots", label: `${l.id} · ${l.ingredient}`, meta: `${l.qtyOnHand} ${l.unit} · ${l.status}`, route: "b-inventory" as RouteId, entityId: l.id })),
          ...approvals.map((a) => ({ group: "Approvals", label: `${a.id} · ${a.title}`, meta: a.status, route: "f-approval-detail" as RouteId, entityId: a.id })),
          ...workflows.map((w) => ({ group: "Workflows", label: `${w.id} · ${w.name}`, meta: w.enabled ? "ENABLED" : "PAUSED", route: "f-workflow-detail" as RouteId, entityId: w.id })),
        ]
      : [
          ...factoryOrders.filter((o) => o.status !== "DISPATCHED").map((o) => ({ group: "Orders", label: `${o.id} · ${o.customer}`, meta: o.product, route: "f-order-detail" as RouteId, entityId: o.id })),
          ...factoryBatches.map((b) => ({ group: "Batches", label: `${b.id} · ${b.product}`, meta: b.status, route: "f-batch-detail" as RouteId, entityId: b.id })),
          ...specs.map((s) => ({ group: "Specs & BOMs", label: `${s.id} · ${s.name}`, meta: s.revision, route: "f-spec-detail" as RouteId, entityId: s.id })),
          ...lots.map((l) => ({ group: "Material Lots", label: `${l.id} · ${l.material}`, meta: `${l.qtyOnHand} ${l.unit} · ${l.status}`, route: "f-lot-detail" as RouteId, entityId: l.id })),
          ...approvals.map((a) => ({ group: "Approvals", label: `${a.id} · ${a.title}`, meta: a.status, route: "f-approval-detail" as RouteId, entityId: a.id })),
          ...workflows.map((w) => ({ group: "Workflows", label: `${w.id} · ${w.name}`, meta: w.enabled ? "ENABLED" : "PAUSED", route: "f-workflow-detail" as RouteId, entityId: w.id })),
        ];

    return [...(isBakery ? bakeryPages : factoryPages), ...systemPages, ...records];
  }, [isBakery, factoryOrders, factoryBatches, specs, lots, approvals, workflows, bakeryOrders, bakeryBatches, bakeryRecipes, bakeryLots]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 20);
    return allItems
      .filter((item) => `${item.label} ${item.meta} ${item.group}`.toLowerCase().includes(q))
      .slice(0, 28);
  }, [allItems, query]);

  const selectItem = (item: SearchItem) => {
    navigate(item.route, item.route === "b-inventory" ? undefined : item.entityId);
    setCommandOpen(false);
    setQuery("");
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[activeIndex] ?? filtered[0];
      if (target) selectItem(target);
    }
  };

  return (
    <Dialog open={commandOpen} onOpenChange={setCommandOpen}>
      <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden">
        <DialogTitle className="sr-only">Quick jump search</DialogTitle>
        <div className="flex items-center gap-2 border-b border-border px-3 py-2.5 pr-10">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search orders, batches, lots, recipes, shortages..."
            className="border-0 focus-visible:ring-0 px-0 h-7 text-xs"
          />
          <kbd className="rounded-[3px] border border-border bg-surface-container px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ⌘K
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No results found for “{query}”.</div>
          ) : (
            filtered.map((item, idx) => {
              const isShortage = item.route === "f-shortages" || item.route === "b-shortages";
              const isBakeryItem = item.route.startsWith("b-");
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${item.route}-${item.entityId ?? idx}`}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectItem(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-[4px] px-2.5 py-2 text-left text-xs cursor-pointer ${
                    isActive ? "bg-surface-container" : "hover:bg-surface-container/60"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isShortage ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-destructive-fg shrink-0" />
                    ) : isBakeryItem ? (
                      <Flame className="h-3.5 w-3.5 text-tertiary shrink-0" />
                    ) : (
                      <Factory className="h-3.5 w-3.5 text-primary shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-foreground truncate">{item.label}</div>
                      <div className="text-[10px] text-muted-foreground">{item.group}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[10px] text-muted-foreground">{item.meta}</span>
                    <ArrowRight className="h-3 w-3 text-outline" />
                  </div>
                </button>
              );
            })
          )}
        </div>
        <div className="flex items-center justify-between border-t border-border bg-background/60 px-3 py-1.5 text-[10px] text-muted-foreground font-mono">
          <span>↑↓ Navigate · Enter to jump · Esc to close</span>
          <span>{filtered.length} shown</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
