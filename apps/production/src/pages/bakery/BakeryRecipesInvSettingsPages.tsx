import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  GitFork,
  Grid3x3,
  List,
  Minus,
  PackagePlus,
  Plus,
  Printer,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { useScace } from "@/src/store/useScaceStore";
import { PageHeader } from "@/src/components/shared/PageHeader";
import { KpiCard } from "@/src/components/shared/KpiCard";
import { LotRecallPanel } from "@/src/components/shared/LotRecallPanel";
import { PrintDocumentModal, type PrintableDocument } from "@/src/components/shared/PrintDocumentModal";
import { StatusBadge } from "@/src/components/shared/StatusBadge";
import { EmptyState } from "@/src/components/shared/EmptyState";
import { Badge } from "@scace/ui/badge";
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
import { Progress } from "@scace/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@scace/ui/sheet";
import { Switch } from "@scace/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@scace/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@scace/ui/tabs";
import { Textarea } from "@scace/ui/textarea";
import type {
  BakeryIngredientLot,
  BakeryRecipe,
  BakeryRecipeIngredient,
  BakerySettingsState,
} from "@/src/types/scace";

const CATEGORY_LABELS: Record<BakeryRecipe["category"], string> = {
  ARTISAN_BREAD: "Artisan Breads",
  VIENNOISERIE: "Viennoiserie",
  RYE_HERITAGE: "Rye & Heritage",
  ENRICHED_PASTRY: "Enriched & Pastry",
};

const ALLERGEN_OPTIONS = ["Wheat", "Dairy", "Egg", "Sesame", "Tree Nuts", "Soy"];

export function BakeryRecipesPage() {
  const { bakeryRecipes, navigate } = useScace();
  const [viewMode, setViewMode] = useState<"list" | "grid">("grid");
  const [category, setCategory] = useState("ALL");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    return bakeryRecipes.filter((r) => {
      if (category !== "ALL" && r.category !== category) return false;
      const hay = `${r.id} ${r.name} ${r.subtitle} ${r.allergens.join(" ")}`.toLowerCase();
      return hay.includes(query.trim().toLowerCase());
    });
  }, [bakeryRecipes, category, query]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Recipes & Baker's Percentage Formulas"
        subtitle="Controlled hydration ratios, cold-proof schedules, oven profiles, and allergen declarations."
        actions={
          <Button onClick={() => navigate("b-create-recipe")}>
            <Plus className="h-3.5 w-3.5" />
            Create Recipe
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter formulas..."
              className="pl-8"
            />
          </div>
          <Tabs value={category} onValueChange={setCategory}>
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="ALL">All ({bakeryRecipes.length})</TabsTrigger>
              <TabsTrigger value="ARTISAN_BREAD">Artisan Breads</TabsTrigger>
              <TabsTrigger value="VIENNOISERIE">Viennoiserie</TabsTrigger>
              <TabsTrigger value="RYE_HERITAGE">Rye &amp; Heritage</TabsTrigger>
              <TabsTrigger value="ENRICHED_PASTRY">Enriched &amp; Pastry</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="flex items-center gap-1 rounded-[4px] border border-border bg-card p-0.5">
          <Button
            variant={viewMode === "grid" ? "secondary" : "ghost"}
            size="icon-sm"
            onClick={() => setViewMode("grid")}
            title="Grid view"
          >
            <Grid3x3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant={viewMode === "list" ? "secondary" : "ghost"}
            size="icon-sm"
            onClick={() => setViewMode("list")}
            title="List view"
          >
            <List className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title="No formulas found"
            description="Try a different category or search query, or create a new controlled recipe."
            actionLabel="Reset filters"
            onAction={() => {
              setQuery("");
              setCategory("ALL");
            }}
          />
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((r) => (
            <Card
              key={r.id}
              className="cursor-pointer hover:border-primary/50 transition-colors flex flex-col"
              onClick={() => navigate("b-recipe-detail", r.id)}
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-primary">{r.id}</span>
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-success/30 bg-success/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-success">
                    {r.status} · REV {r.revision}
                  </span>
                </div>
                <CardTitle className="mt-1.5">{r.name}</CardTitle>
                <CardDescription className="line-clamp-2">{r.subtitle}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs flex-1 flex flex-col justify-between">
                <div className="grid grid-cols-3 gap-2 rounded-[4px] border border-border bg-background p-2 text-center font-mono tabular-nums">
                  <div>
                    <div className="text-[10px] text-muted-foreground">HYDR</div>
                    <div className="font-semibold">{r.hydrationPct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground">UNIT</div>
                    <div className="font-semibold">{r.unitWeightG} g</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground">BAKE</div>
                    <div className="font-semibold">{r.bakeTempC}°C</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{CATEGORY_LABELS[r.category]}</span>
                  <span className="font-mono">
                    {r.bakeTempC} °C · {r.bakeMinutes} min
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {r.allergens.map((a) => (
                    <Badge key={a} variant="tertiary" className="text-[9px]">
                      {a}
                    </Badge>
                  ))}
                </div>
                <Button variant="outline" size="sm" className="w-full mt-1">
                  Open Formula &amp; Edit
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Formula</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Hydration</TableHead>
                  <TableHead className="text-right">Unit Wt</TableHead>
                  <TableHead className="text-right">Bake Profile</TableHead>
                  <TableHead>Allergens</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => navigate("b-recipe-detail", r.id)}>
                    <TableCell>
                      <div className="font-mono text-[11px] font-semibold text-primary">{r.id}</div>
                      <div className="font-medium text-foreground">{r.name}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {CATEGORY_LABELS[r.category]}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{r.hydrationPct}%</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{r.unitWeightG} g</TableCell>
                    <TableCell className="text-right font-mono tabular-nums whitespace-nowrap">
                      {r.bakeTempC} °C · {r.bakeMinutes} min
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {r.allergens.map((a) => (
                          <Badge key={a} variant="tertiary" className="text-[9px]">
                            {a}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-[4px] border border-success/30 bg-success/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-success">
                        {r.status} · REV {r.revision}
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button variant="outline" size="sm">
                        View / Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function BakeryRecipeDetailPage({ recipeId }: { recipeId?: string }) {
  const { bakeryRecipes, updateBakeryRecipe, navigate } = useScace();
  const recipe = bakeryRecipes.find((r) => r.id === recipeId) ?? bakeryRecipes[0];

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BakeryRecipe>(recipe);
  const [batchYield, setBatchYield] = useState<number>(recipe?.defaultYield ?? 120);
  const [savedBanner, setSavedBanner] = useState<number | null>(null);

  useEffect(() => {
    if (recipe) {
      setDraft(recipe);
      setBatchYield(recipe.defaultYield);
      setEditing(false);
    }
  }, [recipe?.id]);

  if (!recipe) {
    return (
      <Card>
        <EmptyState
          title="No recipe selected"
          description="No recipes or BOM formulas are currently loaded from the API."
          actionLabel="Back to Recipes"
          onAction={() => navigate("b-recipes")}
        />
      </Card>
    );
  }

  const activeData = editing ? draft : recipe;
  const totalPct = activeData.ingredients.reduce((acc, ing) => acc + (Number(ing.bakersPct) || 0), 0);
  const totalDoughG = Math.max(1, batchYield) * activeData.unitWeightG;
  const flourBaseG = totalPct > 0 ? totalDoughG / (totalPct / 100) : totalDoughG;

  const toggleAllergen = (allergen: string) => {
    setDraft((prev) => {
      const exists = prev.allergens.includes(allergen);
      return {
        ...prev,
        allergens: exists ? prev.allergens.filter((a) => a !== allergen) : [...prev.allergens, allergen],
      };
    });
  };

  const updateIngredient = (idx: number, patch: Partial<BakeryRecipeIngredient>) => {
    setDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((ing, i) => (i === idx ? { ...ing, ...patch } : ing)),
    }));
  };

  const addIngredient = () => {
    setDraft((prev) => ({
      ...prev,
      ingredients: [
        ...prev.ingredients,
        { name: "New Ingredient", spec: "Standard Spec", bakersPct: 1.0, weightKg: 0.5 },
      ],
    }));
  };

  const removeIngredient = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = () => {
    const nextRev = recipe.revision + 1;
    const recalcFlourBaseKg = (draft.defaultYield * draft.unitWeightG) / 1000 / Math.max(1, totalPct / 100);
    const normalized: BakeryRecipe = {
      ...draft,
      ingredients: draft.ingredients.map((ing) => ({
        ...ing,
        weightKg: Number(((recalcFlourBaseKg * (Number(ing.bakersPct) || 0)) / 100).toFixed(2)),
      })),
    };
    updateBakeryRecipe(normalized);
    setEditing(false);
    setSavedBanner(nextRev);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={editing ? `Editing ${recipe.id} · Revision ${recipe.revision}` : recipe.name}
        subtitle={`${recipe.id} · ${CATEGORY_LABELS[recipe.category]} · Updated ${recipe.updatedAt} by ${recipe.updatedBy}`}
        meta={
          <span className="inline-flex items-center gap-1 rounded-[4px] border border-success/30 bg-success/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-success">
            {recipe.status} · REV {recipe.revision}
          </span>
        }
        backLabel="Back to Recipes & Formulas"
        onBack={() => navigate("b-recipes")}
        actions={
          editing ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setDraft(recipe);
                  setEditing(false);
                }}
              >
                Discard Changes
              </Button>
              <Button onClick={handleSave}>
                <Save className="h-3.5 w-3.5" />
                Save Revision {recipe.revision + 1}
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              onClick={() => {
                setDraft(recipe);
                setSavedBanner(null);
                setEditing(true);
              }}
            >
              Edit Recipe
            </Button>
          )
        }
      />

      {savedBanner !== null && (
        <div className="flex items-center justify-between gap-2 rounded-[4px] border border-success/40 bg-success/10 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <CheckCircle2 className="h-4 w-4 text-success" />
            <span>
              Formula changes saved to <span className="font-mono font-semibold">Revision {savedBanner}</span>.
            </span>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setSavedBanner(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Target Hydration"
          value={`${activeData.hydrationPct.toFixed(1)}%`}
          statusTag="HYDRATION"
          statusTone="info"
          subtext={`Cold proof ${activeData.coldProofHours} hrs`}
        />
        <KpiCard
          label="Scaled Unit Weight"
          value={`${activeData.unitWeightG} g`}
          statusTag={`~${activeData.bakedWeightG} g baked`}
          statusTone="secondary"
          subtext={`Default yield ${activeData.defaultYield} ${activeData.yieldUnit}`}
        />
        <KpiCard
          label="Deck Oven Curve"
          value={`${activeData.bakeTempC} °C · ${activeData.bakeMinutes}m`}
          statusTag={`${activeData.steamSeconds}s steam`}
          statusTone="tertiary"
          subtext={activeData.steamSeconds > 0 ? "Initial hearth steam pulse" : "Dry convection bake"}
        />
        <KpiCard
          label="Ambient Shelf Life"
          value={`${activeData.shelfLifeHours} hrs`}
          statusTag={activeData.requireQaGate ? "QA GATE ON" : "QA OPTIONAL"}
          statusTone={activeData.requireQaGate ? "warning" : "neutral"}
          subtext={activeData.updatedAt}
        />
      </div>

      {/* Edit Mode Identity & Parameters */}
      {editing && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>Formula Identity &amp; Oven Parameters</CardTitle>
            <CardDescription>All changes publish as Revision {recipe.revision + 1}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="space-y-1.5 md:col-span-2">
                <Label>Formula Name</Label>
                <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as BakeryRecipe["category"] })}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  {(Object.keys(CATEGORY_LABELS) as BakeryRecipe["category"][]).map((k) => (
                    <option key={k} value={k}>
                      {CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as BakeryRecipe["status"] })}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="DRAFT">DRAFT</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </div>
              <div className="space-y-1.5 md:col-span-4">
                <Label>Subtitle / Description</Label>
                <Input value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Hydration (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  className="font-mono"
                  value={draft.hydrationPct}
                  onChange={(e) => setDraft({ ...draft, hydrationPct: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unit Dough Weight (g)</Label>
                <Input
                  type="number"
                  className="font-mono"
                  value={draft.unitWeightG}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      unitWeightG: Number(e.target.value),
                      bakedWeightG: Math.round(Number(e.target.value) * 0.9),
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default Yield ({draft.yieldUnit})</Label>
                <Input
                  type="number"
                  className="font-mono"
                  value={draft.defaultYield}
                  onChange={(e) => setDraft({ ...draft, defaultYield: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Shelf Life (hrs)</Label>
                <Input
                  type="number"
                  className="font-mono"
                  value={draft.shelfLifeHours}
                  onChange={(e) => setDraft({ ...draft, shelfLifeHours: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Oven Temp (°C)</Label>
                <Input
                  type="number"
                  className="font-mono"
                  value={draft.bakeTempC}
                  onChange={(e) => setDraft({ ...draft, bakeTempC: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Bake Time (min)</Label>
                <Input
                  type="number"
                  className="font-mono"
                  value={draft.bakeMinutes}
                  onChange={(e) => setDraft({ ...draft, bakeMinutes: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Steam Pulse (sec)</Label>
                <Input
                  type="number"
                  className="font-mono"
                  value={draft.steamSeconds}
                  onChange={(e) => setDraft({ ...draft, steamSeconds: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Cold Retard Proof (hrs)</Label>
                <Input
                  type="number"
                  className="font-mono"
                  value={draft.coldProofHours}
                  onChange={(e) => setDraft({ ...draft, coldProofHours: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border">
              <div className="space-y-2">
                <Label>Allergen Declarations</Label>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGEN_OPTIONS.map((a) => {
                    const active = draft.allergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? "border-tertiary bg-tertiary text-tertiary-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2">
                <div>
                  <div className="text-xs font-medium">Require Post-Bake QA Gate</div>
                  <div className="text-[11px] text-muted-foreground">Enforce CCP-2 sign-off before route loading.</div>
                </div>
                <Switch
                  checked={draft.requireQaGate}
                  onCheckedChange={(v) => setDraft({ ...draft, requireQaGate: v })}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Baker&apos;s Percentage Formula &amp; Live Scaler</CardTitle>
                <CardDescription>
                  Total batch dough: <span className="font-mono font-semibold text-foreground">{(totalDoughG / 1000).toFixed(2)} kg</span>
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[40, 80, 120].map((preset) => (
                  <Button
                    key={preset}
                    size="sm"
                    variant={batchYield === preset ? "default" : "outline"}
                    onClick={() => setBatchYield(preset)}
                  >
                    {preset}
                  </Button>
                ))}
                <div className="flex items-center gap-1 ml-1">
                  <Label className="text-[10px] text-muted-foreground whitespace-nowrap">Yield:</Label>
                  <Input
                    type="number"
                    min={1}
                    value={batchYield}
                    onChange={(e) => setBatchYield(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 h-7 font-mono text-xs"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ingredient</TableHead>
                    <TableHead>Spec / Lot Class</TableHead>
                    <TableHead className="text-right">Baker&apos;s %</TableHead>
                    <TableHead className="text-right">Per Unit (g)</TableHead>
                    <TableHead className="text-right">Batch Weight (kg)</TableHead>
                    {editing && <TableHead className="w-10" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeData.ingredients.map((ing, i) => {
                    const batchG = flourBaseG * ((Number(ing.bakersPct) || 0) / 100);
                    const perUnitG = batchG / Math.max(1, batchYield);
                    return (
                      <TableRow key={i}>
                        <TableCell className="font-medium">
                          {editing ? (
                            <Input
                              value={ing.name}
                              onChange={(e) => updateIngredient(i, { name: e.target.value })}
                              className="h-7 text-xs"
                            />
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span>{ing.name}</span>
                              {ing.allergen && (
                                <Badge variant="tertiary" className="text-[9px]">
                                  {ing.allergen}
                                </Badge>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-[11px]">
                          {editing ? (
                            <Input
                              value={ing.spec}
                              onChange={(e) => updateIngredient(i, { spec: e.target.value })}
                              className="h-7 text-xs"
                            />
                          ) : (
                            ing.spec
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {editing ? (
                            <Input
                              type="number"
                              step="0.1"
                              value={ing.bakersPct}
                              onChange={(e) => updateIngredient(i, { bakersPct: Number(e.target.value) })}
                              className="h-7 w-20 ml-auto text-right font-mono text-xs"
                            />
                          ) : (
                            `${Number(ing.bakersPct).toFixed(1)}%`
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{perUnitG.toFixed(0)} g</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">
                          {(batchG / 1000).toFixed(2)} kg
                        </TableCell>
                        {editing && (
                          <TableCell>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => removeIngredient(i)}
                              disabled={draft.ingredients.length <= 1}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                  <TableRow className="bg-background font-semibold">
                    <TableCell colSpan={2}>TOTAL (Yield {batchYield} {activeData.yieldUnit})</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{totalPct.toFixed(1)}%</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{activeData.unitWeightG} g</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{(totalDoughG / 1000).toFixed(2)} kg</TableCell>
                    {editing && <TableCell />}
                  </TableRow>
                </TableBody>
              </Table>
              {editing && (
                <div className="p-3 border-t border-border">
                  <Button size="sm" variant="outline" onClick={addIngredient}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Ingredient
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Mixing, Fermentation &amp; Oven Profile</CardTitle>
              <CardDescription>{activeData.notes}</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeData.processSteps.map((step) => (
                <div key={step.num} className="rounded-[4px] border border-border bg-background p-3 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-[4px] bg-primary text-[10px] font-mono font-semibold text-primary-foreground">
                      {step.num}
                    </span>
                    <span className="text-xs font-semibold text-foreground">{step.title}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground pl-7">{step.detail}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-tertiary" />
                Allergens &amp; Food Safety
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {activeData.allergens.map((a) => (
                  <Badge key={a} variant="tertiary">
                    {a}
                  </Badge>
                ))}
              </div>
              <div className="rounded-[4px] border border-border bg-background p-2.5 space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  QA Gate Requirement
                </div>
                <div className="text-[11px] text-foreground">{activeData.qaRequirementNote}</div>
              </div>
              {editing && (
                <div className="space-y-1.5">
                  <Label>Production Notes</Label>
                  <Textarea
                    value={draft.notes}
                    onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Batches</CardTitle>
              <CardDescription>Click any run to inspect its production record</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {recipe.recentBatches.length === 0 ? (
                <p className="text-xs text-muted-foreground">No batches logged yet.</p>
              ) : (
                recipe.recentBatches.map((rb) => (
                  <button
                    key={rb.batchId}
                    type="button"
                    onClick={() => navigate("b-batch-detail", rb.batchId)}
                    className="flex w-full items-center justify-between rounded-[4px] border border-border bg-background px-2.5 py-2 text-xs hover:bg-surface-container cursor-pointer"
                  >
                    <div className="text-left">
                      <div className="font-mono font-semibold text-primary">{rb.batchId}</div>
                      <div className="text-[10px] text-muted-foreground">{rb.date}</div>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">{rb.yield}</span>
                    <StatusBadge status={rb.qa} />
                  </button>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function BakeryCreateRecipeSheetPage() {
  const { createBakeryRecipe, navigate } = useScace();
  const [name, setName] = useState("");
  const [subtitle, setSubtitle] = useState("Small-batch artisan production formula.");
  const [id, setId] = useState("RCP-OLV-06");
  const [category, setCategory] = useState<BakeryRecipe["category"]>("ARTISAN_BREAD");
  const [hydrationPct, setHydrationPct] = useState(76);
  const [unitWeightG, setUnitWeightG] = useState(850);
  const [defaultYield, setDefaultYield] = useState(120);
  const [yieldUnit, setYieldUnit] = useState("loaves");
  const [shelfLifeHours, setShelfLifeHours] = useState(72);
  const [bakeTempC, setBakeTempC] = useState(244);
  const [bakeMinutes, setBakeMinutes] = useState(34);
  const [steamSeconds, setSteamSeconds] = useState(12);
  const [coldProofHours, setColdProofHours] = useState(18);
  const [allergens, setAllergens] = useState<string[]>(["Wheat"]);
  const [notes, setNotes] = useState("Score deeply and inject initial hearth steam pulse.");
  const [ingredients, setIngredients] = useState<{ name: string; spec: string; bakersPct: number; allergen?: string }[]>([
    { name: "Organic Bread Flour T65", spec: "12.5% protein", bakersPct: 100, allergen: "Wheat" },
    { name: "Filtered Water", spec: "22 °C tempered", bakersPct: 76 },
    { name: "Liquid Levain Mother", spec: "100% hydr · pH 4.1", bakersPct: 18, allergen: "Wheat" },
    { name: "Sea Salt", spec: "Fine Atlantic", bakersPct: 2.1 },
  ]);

  const totalPct = ingredients.reduce((s, r) => s + (Number(r.bakersPct) || 0), 0);
  const totalDoughKg = (Math.max(1, defaultYield) * Math.max(1, unitWeightG)) / 1000;
  const flourBaseKg = totalPct > 0 ? totalDoughKg / (totalPct / 100) : totalDoughKg;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Recipe name is required");
      return;
    }
    const cleanId = id.trim().toUpperCase() || `RCP-${Date.now().toString().slice(-4)}`;
    createBakeryRecipe({
      id: cleanId,
      name: name.trim(),
      subtitle: subtitle.trim() || "Controlled bakery formula.",
      category,
      hydrationPct: Number(hydrationPct) || 70,
      unitWeightG: Number(unitWeightG) || 800,
      bakedWeightG: Math.round((Number(unitWeightG) || 800) * 0.9),
      defaultYield: Number(defaultYield) || 100,
      yieldUnit: yieldUnit.trim() || "units",
      shelfLifeHours: Number(shelfLifeHours) || 72,
      bakeTempC: Number(bakeTempC) || 235,
      bakeMinutes: Number(bakeMinutes) || 30,
      steamSeconds: Number(steamSeconds) || 0,
      coldProofHours: Number(coldProofHours) || 16,
      allergens: allergens.length ? allergens : ["Wheat"],
      requireQaGate: true,
      qaRequirementNote: `Core temp <35 °C, average unit weight verification, and ${allergens.join(", ") || "Wheat"} allergen declaration.`,
      status: "ACTIVE",
      ingredients: ingredients.map((ing) => ({
        ...ing,
        weightKg: Number(((flourBaseKg * (Number(ing.bakersPct) || 0)) / 100).toFixed(2)),
      })),
      processSteps: [
        { num: 1, title: "Scaling & Autolyse", detail: `Hold flour and water at ${hydrationPct}% hydration for 40 min.` },
        { num: 2, title: "Bulk Fermentation", detail: "Stretch & fold series until 40% volumetric rise." },
        { num: 3, title: "Cold Retard Proof", detail: `Shape and hold at 4.0 °C for ${coldProofHours} hours.` },
        { num: 4, title: "Bake & Steam Pulse", detail: `${bakeTempC} °C for ${bakeMinutes} min (${steamSeconds}s initial steam).` },
      ],
      notes,
    });
    navigate("b-recipe-detail", cleanId);
  };

  return (
    <>
      <BakeryRecipesPage />
      <Sheet
        open
        onOpenChange={(open) => {
          if (!open) navigate("b-recipes");
        }}
      >
        <SheetContent className="sm:max-w-xl w-full flex flex-col">
          <SheetHeader>
            <SheetTitle>Create New Recipe</SheetTitle>
            <SheetDescription>
              Author a controlled Baker&apos;s Percentage formula (published as Revision 1).
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto px-5 py-4 space-y-5">
            {/* Section 1 */}
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                1. Formula Identity &amp; Yield
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5 col-span-2">
                  <Label>Recipe Name</Label>
                  <Input
                    placeholder="e.g. Olive & Thyme Levain 850g"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label>Subtitle</Label>
                  <Input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Formula ID</Label>
                  <Input className="font-mono" value={id} onChange={(e) => setId(e.target.value.toUpperCase())} />
                </div>
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as BakeryRecipe["category"])}
                    className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                  >
                    {(Object.keys(CATEGORY_LABELS) as BakeryRecipe["category"][]).map((k) => (
                      <option key={k} value={k}>
                        {CATEGORY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Unit Dough Weight (g)</Label>
                  <Input
                    type="number"
                    className="font-mono"
                    value={unitWeightG}
                    onChange={(e) => setUnitWeightG(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Default Yield</Label>
                  <div className="flex gap-1.5">
                    <Input
                      type="number"
                      className="font-mono"
                      value={defaultYield}
                      onChange={(e) => setDefaultYield(Number(e.target.value))}
                    />
                    <Input
                      value={yieldUnit}
                      onChange={(e) => setYieldUnit(e.target.value)}
                      className="w-24"
                      placeholder="loaves"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2 */}
            <div className="space-y-2.5 pt-3 border-t border-border">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  2. Baker&apos;s Percentage Ingredients
                </div>
                <span className="font-mono text-[11px] font-semibold text-primary">
                  Total {totalPct.toFixed(1)}% · {totalDoughKg.toFixed(1)} kg
                </span>
              </div>
              <div className="space-y-2">
                {ingredients.map((row, i) => {
                  const computedKg = (flourBaseKg * (Number(row.bakersPct) || 0)) / 100;
                  return (
                    <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                      <Input
                        className="col-span-5 h-7 text-xs"
                        placeholder="Ingredient"
                        value={row.name}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((r, idx) => (idx === i ? { ...r, name: e.target.value } : r)),
                          )
                        }
                      />
                      <Input
                        className="col-span-3 h-7 text-xs"
                        placeholder="Spec"
                        value={row.spec}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((r, idx) => (idx === i ? { ...r, spec: e.target.value } : r)),
                          )
                        }
                      />
                      <Input
                        type="number"
                        step="0.1"
                        className="col-span-2 h-7 text-xs font-mono text-right"
                        value={row.bakersPct}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((r, idx) => (idx === i ? { ...r, bakersPct: Number(e.target.value) } : r)),
                          )
                        }
                      />
                      <div className="col-span-1 font-mono text-[10px] text-muted-foreground text-right">
                        {computedKg.toFixed(1)}k
                      </div>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="col-span-1 text-destructive"
                        disabled={ingredients.length <= 1}
                        onClick={() => setIngredients((prev) => prev.filter((_, idx) => idx !== i))}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  );
                })}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setIngredients((prev) => [...prev, { name: "", spec: "", bakersPct: 1 }])}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Ingredient Row
              </Button>
            </div>

            {/* Section 3 */}
            <div className="space-y-3 pt-3 border-t border-border">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                3. Fermentation &amp; Oven Profile
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="space-y-1">
                  <Label>Hydration %</Label>
                  <Input
                    type="number"
                    className="font-mono"
                    value={hydrationPct}
                    onChange={(e) => setHydrationPct(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Oven °C</Label>
                  <Input
                    type="number"
                    className="font-mono"
                    value={bakeTempC}
                    onChange={(e) => setBakeTempC(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Bake min</Label>
                  <Input
                    type="number"
                    className="font-mono"
                    value={bakeMinutes}
                    onChange={(e) => setBakeMinutes(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Steam (s)</Label>
                  <Input
                    type="number"
                    className="font-mono"
                    value={steamSeconds}
                    onChange={(e) => setSteamSeconds(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1 col-span-2">
                  <Label>Cold Retard Proof (hrs)</Label>
                  <Input
                    type="number"
                    className="font-mono"
                    value={coldProofHours}
                    onChange={(e) => setColdProofHours(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1 col-span-2">
                  <Label>Shelf Life (hrs)</Label>
                  <Input
                    type="number"
                    className="font-mono"
                    value={shelfLifeHours}
                    onChange={(e) => setShelfLifeHours(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Allergens</Label>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGEN_OPTIONS.map((a) => {
                    const active = allergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`rounded-[4px] border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          active
                            ? "border-tertiary bg-tertiary text-tertiary-foreground"
                            : "border-border bg-background text-muted-foreground"
                        }`}
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Production Notes</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>

            <SheetFooter className="-mx-5 -mb-4">
              <Button type="button" variant="outline" onClick={() => navigate("b-recipes")}>
                Cancel
              </Button>
              <Button type="submit">Save Recipe</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function BakeryInventoryPage() {
  const {
    bakeryLots,
    expiryPolicy,
    expiryLotBuckets,
    runExpiryScan,
    receiveBakeryLot,
    adjustBakeryLotQty,
    updateBakeryLotStatus,
  } = useScace();
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [scanningExpiry, setScanningExpiry] = useState(false);
  const [recallLot, setRecallLot] = useState<BakeryIngredientLot | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);

  // Receive new lot form state
  const [newLotId, setNewLotId] = useState("LOT-FLR-890");
  const [newIngredient, setNewIngredient] = useState("");
  const [newCategory, setNewCategory] = useState<BakeryIngredientLot["category"]>("FLOUR");
  const [newSupplier, setNewSupplier] = useState("");
  const [newLabSpec, setNewLabSpec] = useState("12.6% protein · W300");
  const [newStorage, setNewStorage] = useState("Silo 01 (Ambient)");
  const [newQty, setNewQty] = useState(250);
  const [newUnit, setNewUnit] = useState("kg");
  const [newBestBefore, setNewBestBefore] = useState("2027-03-15");
  const [newAllergen, setNewAllergen] = useState("Wheat");

  const flourTotalKg = bakeryLots
    .filter((l) => l.category === "FLOUR")
    .reduce((acc, l) => acc + l.qtyOnHand, 0);
  const expiringCount = bakeryLots.filter((l) => l.status === "USE_FIRST" || l.status === "EXPIRING").length;

  const filtered = useMemo(() => {
    return bakeryLots.filter((l) => {
      if (categoryFilter !== "ALL" && l.category !== categoryFilter) return false;
      const bucket = expiryLotBuckets[l.id]?.bucket;
      if (statusFilter === "EXPIRING") {
        if (bucket !== "EXPIRED" && bucket !== "CRITICAL" && bucket !== "WARNING" && l.status !== "EXPIRING") {
          return false;
        }
      } else if (statusFilter !== "ALL" && l.status !== statusFilter) {
        return false;
      }
      const hay = `${l.id} ${l.ingredient} ${l.supplier} ${l.labSpec} ${l.storage}`.toLowerCase();
      return hay.includes(query.trim().toLowerCase());
    });
  }, [bakeryLots, expiryLotBuckets, categoryFilter, statusFilter, query]);

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIngredient.trim()) {
      toast.error("Ingredient name is required");
      return;
    }
    receiveBakeryLot({
      id: newLotId.trim().toUpperCase() || `LOT-${Date.now().toString().slice(-4)}`,
      ingredient: newIngredient.trim(),
      category: newCategory,
      supplier: newSupplier.trim() || "Approved Mill Partner",
      labSpec: newLabSpec.trim() || "COA Verified",
      storage: newStorage.trim() || "Dry Storage",
      qtyOnHand: Math.max(1, Number(newQty) || 1),
      unit: newUnit.trim() || "kg",
      bestBefore: newBestBefore,
      allergen: newAllergen.trim() || "None",
      status: "RELEASED",
    });
    setReceiveOpen(false);
    setNewIngredient("");
    setNewSupplier("");
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Ingredient Lots & Cold Storage"
        subtitle="Flour silos, refrigerated dairy balances, lab COA specs, and allergen-segregated bins."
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
            <Button onClick={() => setReceiveOpen(true)}>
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
            ? "Expired lots are blocked from production batches."
            : "Expired lots show warnings and require explicit override."}
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Milled Flour On-Hand"
          value={`${flourTotalKg.toLocaleString()} kg`}
          statusTag="IN SPEC"
          statusTone="success"
          subtext={`${bakeryLots.filter((l) => l.category === "FLOUR").length} active mill lots`}
        />
        <KpiCard
          label="Walk-In Butter Cooler"
          value="3.4 °C"
          statusTag="COOLER A"
          statusTone="info"
          subtext="Target 2.0 – 4.0 °C"
        />
        <KpiCard
          label="Active Levain Mother"
          value="pH 4.1"
          statusTag="PEAK"
          statusTone="tertiary"
          subtext="Fed 04:00 · 100% hydr"
        />
        <KpiCard
          label="Expiring < 7 Days"
          value={String(expiringCount)}
          statusTag={expiringCount > 0 ? "USE FIRST" : "CLEAR"}
          statusTone={expiringCount > 0 ? "warning" : "success"}
          subtext="Prioritize in dawn batches"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search lot, supplier, spec..."
              className="pl-8"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="flex h-8 rounded-[4px] border border-border bg-card px-2.5 text-xs"
          >
            <option value="ALL">All Categories</option>
            <option value="FLOUR">Flour</option>
            <option value="DAIRY">Dairy</option>
            <option value="YEAST">Yeast / Starter</option>
            <option value="INCLUSION">Inclusions</option>
            <option value="SWEETENER">Sweeteners</option>
          </select>
        </div>

        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList>
            <TabsTrigger value="ALL">All</TabsTrigger>
            <TabsTrigger value="RELEASED">Released</TabsTrigger>
            <TabsTrigger value="USE_FIRST">Use First</TabsTrigger>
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
                <TableHead>Lot Code</TableHead>
                <TableHead>Ingredient &amp; Supplier</TableHead>
                <TableHead>Lab Spec</TableHead>
                <TableHead className="text-right">On Hand</TableHead>
                <TableHead>Storage</TableHead>
                <TableHead>Best By</TableHead>
                <TableHead>Allergen</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Trace / Print</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{l.id}</TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{l.ingredient}</div>
                    <div className="text-[10px] text-muted-foreground">{l.supplier}</div>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                    {l.labSpec}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        size="icon-sm"
                        variant="outline"
                        className="h-6 w-6"
                        onClick={() => adjustBakeryLotQty(l.id, l.unit === "kg" ? -25 : -5)}
                        title="Draw down stock"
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
                        onClick={() => adjustBakeryLotQty(l.id, l.unit === "kg" ? 25 : 5)}
                        title="Add stock"
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs whitespace-nowrap">{l.storage}</TableCell>
                  <TableCell className="font-mono text-[11px] whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span>{l.bestBefore}</span>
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
                  <TableCell>
                    <Badge variant={l.allergen === "None" ? "secondary" : "tertiary"} className="text-[9px]">
                      {l.allergen}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <select
                      value={l.status}
                      onChange={(e) => updateBakeryLotStatus(l.id, e.target.value as BakeryIngredientLot["status"])}
                      className="h-7 rounded-[4px] border border-border bg-background px-1.5 font-mono text-[10px] font-semibold"
                    >
                      <option value="RELEASED">RELEASED</option>
                      <option value="USE_FIRST">USE_FIRST</option>
                      <option value="QUARANTINE">QUARANTINE</option>
                      <option value="LOW">LOW</option>
                      <option value="EXPIRING">EXPIRING</option>
                    </select>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRecallLot(l)}
                        title="Run Reverse Lot Recall Trace"
                      >
                        <GitFork className="h-3.5 w-3.5" />
                        Trace
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        onClick={() =>
                          setPrintDoc({
                            type: "lot-label",
                            title: l.ingredient,
                            docCode: l.id,
                            facilityLabel: "SCACE BAKERY · BROOKLYN HEARTH",
                            subtitle: `${l.supplier} · ${l.labSpec}`,
                            meta: [
                              { label: "On Hand", value: `${l.qtyOnHand} ${l.unit}` },
                              { label: "Storage", value: l.storage },
                              { label: "Best By", value: l.bestBefore },
                              { label: "Status", value: l.status },
                            ],
                            allergens: l.allergen !== "None" ? [l.allergen] : undefined,
                            barcodeValue: l.id,
                          })
                        }
                        title="Print Lot Traceability Label"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </Button>
                    </div>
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
            <DialogTitle>Receive New Ingredient Lot</DialogTitle>
            <DialogDescription>Log mill COA lab specs and assign cold or dry storage.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReceive} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Lot Code</Label>
                <Input
                  className="font-mono"
                  value={newLotId}
                  onChange={(e) => setNewLotId(e.target.value.toUpperCase())}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as BakeryIngredientLot["category"])}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="FLOUR">Flour</option>
                  <option value="DAIRY">Dairy</option>
                  <option value="YEAST">Yeast / Starter</option>
                  <option value="INCLUSION">Inclusion</option>
                  <option value="SWEETENER">Sweetener</option>
                </select>
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Ingredient</Label>
                <Input
                  placeholder="e.g. Organic Rye Wholemeal T130"
                  value={newIngredient}
                  onChange={(e) => setNewIngredient(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Supplier / Mill</Label>
                <Input
                  placeholder="e.g. King Arthur Commercial"
                  value={newSupplier}
                  onChange={(e) => setNewSupplier(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Qty Received</Label>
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
              <div className="space-y-1.5">
                <Label>Lab Spec / COA</Label>
                <Input value={newLabSpec} onChange={(e) => setNewLabSpec(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Best Before</Label>
                <Input type="date" className="font-mono" value={newBestBefore} onChange={(e) => setNewBestBefore(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Storage Zone</Label>
                <Input value={newStorage} onChange={(e) => setNewStorage(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Allergen Tag</Label>
                <Input value={newAllergen} onChange={(e) => setNewAllergen(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReceiveOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Receive Lot</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(recallLot)} onOpenChange={(o) => !o && setRecallLot(null)}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Recall Trace · {recallLot?.id}</DialogTitle>
            <DialogDescription>{recallLot?.ingredient} — {recallLot?.supplier}</DialogDescription>
          </DialogHeader>
          {recallLot && (
            <LotRecallPanel
              facility="bakery"
              lotId={recallLot.id}
              lotLabel={recallLot.ingredient}
              currentStatus={recallLot.status}
              onNavigateAway={() => setRecallLot(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}

export function BakeryFulfillmentPage() {
  const {
    bakeryRoutes,
    bakeryQa,
    updateBakeryRouteOrderStatus,
    adjustRouteCrates,
    dispatchBakeryRoute,
    navigate,
  } = useScace();
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Wholesale & Café Route Fulfillment"
        subtitle="Van crate loading manifests, QA gate holds, and one-click morning route dispatch."
      />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {bakeryRoutes.map((route) => {
          const isHold = route.status === "HOLD";
          const isDispatched = route.status === "DISPATCHED" || route.status === "COMPLETED";
          const cratePct = Math.round((route.cratesLoaded / Math.max(1, route.cratesTotal)) * 100);
          const blockingQa = route.blockingBatchId
            ? bakeryQa.find((q) => q.batchId === route.blockingBatchId)
            : undefined;

          return (
            <Card key={route.id} className={isHold ? "border-warning/60" : ""}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-primary">
                    {route.id} · {route.van}
                  </span>
                  <StatusBadge status={route.status} />
                </div>
                <CardTitle className="mt-1">{route.name}</CardTitle>
                <CardDescription>
                  {route.driver} · {route.departure} · {route.stops} stops
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* QA Gate Status Banner */}
                {isHold ? (
                  <div className="rounded-[4px] border border-warning/50 bg-warning/10 p-2.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>QA Gate Hold: {route.qaGateNote}</span>
                    </div>
                    {route.blockingBatchId && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full bg-card"
                        onClick={() =>
                          blockingQa
                            ? navigate("b-qa-detail", blockingQa.id)
                            : navigate("b-qa")
                        }
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Inspect {route.blockingBatchId} in QA Gate
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-[4px] border border-success/30 bg-success/10 px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] font-medium text-success">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{route.qaGateNote}</span>
                  </div>
                )}

                {/* Crate Counter & Progress */}
                <div className="rounded-[4px] border border-border bg-background p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-muted-foreground">Crates Loaded</span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="icon-sm"
                        variant="outline"
                        className="h-6 w-6"
                        disabled={isDispatched || route.cratesLoaded <= 0}
                        onClick={() => adjustRouteCrates(route.id, -1)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="font-mono text-xs font-semibold tabular-nums min-w-12 text-center">
                        {route.cratesLoaded} / {route.cratesTotal}
                      </span>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        className="h-6 w-6"
                        disabled={isDispatched || route.cratesLoaded >= route.cratesTotal}
                        onClick={() => adjustRouteCrates(route.id, 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <Progress value={cratePct} />
                </div>

                {/* Orders */}
                <div className="space-y-2">
                  {route.orders.map((o) => (
                    <div key={o.orderId} className="rounded-[4px] border border-border bg-background p-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => navigate("b-order-detail", o.orderId)}
                          className="font-mono text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {o.orderId}
                        </button>
                        <StatusBadge status={o.status} />
                      </div>
                      <div className="text-xs font-medium">{o.customer}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        {o.crates} crates · {o.tempZone}
                        {o.qaBatchId ? ` · QA ${o.qaBatchId}` : ""}
                      </div>
                      {o.status !== "DELIVERED" && !isDispatched && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full"
                          onClick={() =>
                            updateBakeryRouteOrderStatus(
                              route.id,
                              o.orderId,
                              o.status === "PACKING" ? "LOADED" : "DELIVERED",
                            )
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark {o.status === "PACKING" ? "Loaded" : "Delivered"}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Dispatch Van Button */}
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() =>
                    setPrintDoc({
                      type: "manifest",
                      title: `${route.name} — Van Manifest`,
                      docCode: route.id,
                      facilityLabel: "SCACE BAKERY · BROOKLYN HEARTH",
                      subtitle: `${route.van} · Driver ${route.driver} · ${route.departure}`,
                      meta: [
                        { label: "Route", value: route.id },
                        { label: "Driver", value: route.driver },
                        { label: "Crates", value: `${route.cratesLoaded} / ${route.cratesTotal}` },
                        { label: "Status", value: route.status },
                      ],
                      tableTitle: "Delivery Stops & Crate Allocation",
                      columns: ["Order ID", "Customer", "Crates", "Zone / Status"],
                      rows: route.orders.map((o) => [o.orderId, o.customer, String(o.crates), `${o.tempZone} · ${o.status}`]),
                      notes: route.qaGateNote,
                      barcodeValue: route.id,
                      signatures: ["Bakery Dispatch Lead", `Driver (${route.driver})`],
                    })
                  }
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Van Manifest
                </Button>
                {isDispatched ? (
                  <div className="flex items-center justify-center gap-1.5 rounded-[4px] border border-success/30 bg-success/10 py-2 text-xs font-semibold text-success">
                    <Truck className="h-3.5 w-3.5" />
                    Dispatched {route.departedAt ? `at ${route.departedAt}` : ""}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Button
                      className="w-full"
                      disabled={isHold}
                      onClick={() => dispatchBakeryRoute(route.id)}
                    >
                      <Truck className="h-3.5 w-3.5" />
                      Dispatch Van ({route.van})
                    </Button>
                    {isHold && (
                      <p className="text-[10px] text-center text-warning">
                        Release {route.blockingBatchId ?? "held batch"} in QA Gate to enable dispatch.
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <PrintDocumentModal doc={printDoc} open={Boolean(printDoc)} onOpenChange={(o) => !o && setPrintDoc(null)} />
    </div>
  );
}

export function BakerySettingsPage() {
  const {
    bakerySettings,
    bakeryRecipes,
    formatBakeryBatchId,
    saveBakerySettings,
    fulfillmentPolicy,
    saveFulfillmentPolicy,
    navigate,
    refreshAll,
  } = useScace();
  const [draft, setDraft] = useState<BakerySettingsState>(bakerySettings);

  useEffect(() => {
    setDraft(bakerySettings);
  }, [bakerySettings]);

  const previewBread = formatBakeryBatchId(draft, {
    recipe: bakeryRecipes[0] ? { id: bakeryRecipes[0].id, name: bakeryRecipes[0].name } : { id: "BRD-01", name: "Bread Sample" },
    wave: "Dawn (04:00)",
  });
  const previewCake = formatBakeryBatchId(draft, {
    recipe: bakeryRecipes[1] ? { id: bakeryRecipes[1].id, name: bakeryRecipes[1].name } : { id: "CAK-01", name: "Cake Sample" },
    wave: "Morning (07:30)",
  });
  const previewPastry = formatBakeryBatchId(draft, {
    recipe: bakeryRecipes[2] ? { id: bakeryRecipes[2].id, name: bakeryRecipes[2].name } : { id: "PST-01", name: "Pastry Sample" },
    wave: "Midday (11:00)",
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bakery & Bakehouse Settings"
        subtitle="Configure structured Batch ID numbering, post-bake QA food safety gates, oven deck profiles, and proofer targets."
        actions={
          <Button onClick={() => saveBakerySettings(draft)}>
            <Save className="h-3.5 w-3.5" />
            Save Bakery Settings
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Bake Batch Numbering</CardTitle>
            <CardDescription>
              One unified generator powers New Bake Batch, Order Work Items, Duplicate, and Split runs.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Batch Prefix</Label>
                <Input
                  className="font-mono"
                  maxLength={6}
                  value={draft.batchPrefix}
                  onChange={(e) => setDraft({ ...draft, batchPrefix: e.target.value.toUpperCase() })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Date Format</Label>
                <select
                  value={draft.dateFormat}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      dateFormat: e.target.value as BakerySettingsState["dateFormat"],
                    })
                  }
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="YYMMDD">YYMMDD (6-digit date)</option>
                  <option value="YYYYMMDD">YYYYMMDD (8-digit date)</option>
                  <option value="YYJJJ">YYJJJ (Julian day-of-year)</option>
                  <option value="YYMM">YYMM (Year + month)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Separator</Label>
                <select
                  value={draft.separator}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      separator: e.target.value as BakerySettingsState["separator"],
                    })
                  }
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="-">Hyphen ( - )</option>
                  <option value="_">Underscore ( _ )</option>
                  <option value="">None (compact)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Sequence Padding</Label>
                <select
                  value={draft.seqPadding}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      seqPadding: Number(e.target.value) as 2 | 3 | 4,
                    })
                  }
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value={2}>2 digits (01–99)</option>
                  <option value={3}>3 digits (001–999)</option>
                  <option value={4}>4 digits (0001–9999)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Next Sequence #</Label>
                <Input
                  type="number"
                  min={1}
                  className="font-mono"
                  value={draft.nextSeq}
                  onChange={(e) => setDraft({ ...draft, nextSeq: Math.max(1, Number(e.target.value) || 1) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Oven Line Profile</Label>
                <select
                  value={draft.ovenLineProfile}
                  onChange={(e) => setDraft({ ...draft, ovenLineProfile: e.target.value })}
                  className="flex h-8 w-full rounded-[4px] border border-border bg-card px-2.5 text-xs"
                >
                  <option value="MIWE Condo + Bongard Rack">MIWE Condo + Bongard Rack</option>
                  <option value="Polin Stratos Hearth Line">Polin Stratos Hearth Line</option>
                  <option value="Revent Double Rack + Steam">Revent Double Rack + Steam</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Proofer Target Temp (°C)</Label>
                <Input
                  type="number"
                  step="0.5"
                  className="font-mono"
                  value={draft.prooferTempC}
                  onChange={(e) => setDraft({ ...draft, prooferTempC: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Proofer Target Humidity (%)</Label>
                <Input
                  type="number"
                  className="font-mono"
                  value={draft.prooferHumidityPct}
                  onChange={(e) => setDraft({ ...draft, prooferHumidityPct: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2">
                <div>
                  <div className="text-xs font-medium">Product Code</div>
                  <div className="text-[10px] text-muted-foreground">e.g. SRD, CAK, CRS</div>
                </div>
                <Switch
                  checked={draft.includeProductCode}
                  onCheckedChange={(v) => setDraft({ ...draft, includeProductCode: v })}
                />
              </div>
              <div className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2">
                <div>
                  <div className="text-xs font-medium">Shift / Wave Code</div>
                  <div className="text-[10px] text-muted-foreground">D=Dawn, M=Morn, A=Mid</div>
                </div>
                <Switch
                  checked={draft.includeShiftCode}
                  onCheckedChange={(v) => setDraft({ ...draft, includeShiftCode: v })}
                />
              </div>
              <div className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2">
                <div>
                  <div className="text-xs font-medium">Daily Seq Reset</div>
                  <div className="text-[10px] text-muted-foreground">Reset to 001 each day</div>
                </div>
                <Switch
                  checked={draft.dailyReset}
                  onCheckedChange={(v) => setDraft({ ...draft, dailyReset: v })}
                />
              </div>
            </div>

            <div className="rounded-[4px] border border-primary/30 bg-primary/5 p-3 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Live Multi-Product Batch ID Preview
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-[4px] border border-border bg-card px-2.5 py-2">
                  <div className="text-[10px] text-muted-foreground">Bread · Dawn</div>
                  <div className="font-mono text-xs font-semibold text-primary mt-0.5 break-all">{previewBread}</div>
                </div>
                <div className="rounded-[4px] border border-border bg-card px-2.5 py-2">
                  <div className="text-[10px] text-muted-foreground">Cake · Morning</div>
                  <div className="font-mono text-xs font-semibold text-primary mt-0.5 break-all">{previewCake}</div>
                </div>
                <div className="rounded-[4px] border border-border bg-card px-2.5 py-2">
                  <div className="text-[10px] text-muted-foreground">Pastry · Midday</div>
                  <div className="font-mono text-xs font-semibold text-primary mt-0.5 break-all">{previewPastry}</div>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-border">
              <div className="text-xs font-semibold">QA &amp; Food Safety Gates</div>
              <div className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2">
                <div>
                  <div className="text-xs font-medium">Require Post-Bake QA Inspection</div>
                  <div className="text-[11px] text-muted-foreground">
                    Block wholesale dispatch until manager signs off core temp and weight.
                  </div>
                </div>
                <Switch
                  checked={draft.requirePostBakeQa}
                  onCheckedChange={(v) => setDraft({ ...draft, requirePostBakeQa: v })}
                />
              </div>
              <div className="flex items-center justify-between rounded-[4px] border border-border bg-background px-3 py-2">
                <div>
                  <div className="text-xs font-medium">Allergen Line Clearance Check</div>
                  <div className="text-[11px] text-muted-foreground">
                    Prompt sanitation check before switching from Sesame/Dairy to Wheat-only runs.
                  </div>
                </div>
                <Switch
                  checked={draft.allergenLineClearance}
                  onCheckedChange={(v) => setDraft({ ...draft, allergenLineClearance: v })}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Facility &amp; Connection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Facility Profile</span>
              <span className="font-medium">Commercial Bakery</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Oven Line</span>
              <span className="font-mono text-right">{draft.ovenLineProfile}</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">API Endpoint</span>
              <StatusBadge status="CONNECTED" tone="success" />
            </div>
            <Button variant="outline" className="w-full" onClick={() => navigate("setup")}>
              Switch Facility / API Setup
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button variant="outline" className="w-full" onClick={() => void refreshAll()}>
              Reload Live Data
            </Button>
          </CardContent>
        </Card>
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
            <Label htmlFor="bakery-preorder-routing">When should preorders enter Production?</Label>
            <select
              id="bakery-preorder-routing"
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
