import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import { Switch } from '@scace/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Edit3,
  FolderTree,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AccessDeniedState } from '@/components/erp/AccessDeniedState';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { fetchCatalogListData, getApiErrorMessage } from '@/lib/catalog-api';
import {
  CATEGORY_SCOPE_LABELS,
  type CatalogCategoryRecord,
  type CatalogCategoryScope,
  type CatalogCategoryWithStats,
  deleteCatalogCategory,
  mergeCategoriesWithItems,
  readConfiguredCategories,
  reassignItemsCategory,
  resetCatalogCategories,
  sanitizeCategoryCode,
  toggleCatalogCategoryActive,
  upsertCatalogCategory,
} from '@/lib/categories-api';
import { hasErpPermission } from '@/lib/permissions';
import type { CatalogItem } from '@/types/erp';

export const Route = createFileRoute('/categories')({
  component: CategoriesPage,
});

const SCOPE_OPTIONS: CatalogCategoryScope[] = [
  'ALL',
  'PHYSICAL',
  'SERVICE',
  'BUNDLE',
  'RAW_MATERIAL',
];

function formatLinkedSummary(cat: CatalogCategoryWithStats): string {
  const parts: string[] = [];
  if (cat.itemCount > 0) parts.push(`${cat.itemCount} item${cat.itemCount === 1 ? '' : 's'}`);
  if (cat.serviceCount > 0)
    parts.push(`${cat.serviceCount} service${cat.serviceCount === 1 ? '' : 's'}`);
  if (cat.bundleCount > 0)
    parts.push(`${cat.bundleCount} bundle${cat.bundleCount === 1 ? '' : 's'}`);
  if (cat.rawMaterialCount > 0)
    parts.push(`${cat.rawMaterialCount} raw mat${cat.rawMaterialCount === 1 ? '' : 's'}`);
  return parts.length > 0 ? parts.join(' · ') : 'Unused';
}

function CategoriesPage() {
  const { session, organization } = useAuth();
  const orgId = organization?.id ?? '';

  const canRead = hasErpPermission(session, { item: ['read'] });
  const canCreate = hasErpPermission(session, { item: ['create'] });
  const canUpdate = hasErpPermission(session, { item: ['update'] });

  const [configured, setConfigured] = React.useState<CatalogCategoryRecord[]>(() =>
    readConfiguredCategories(orgId),
  );
  const [items, setItems] = React.useState<CatalogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [scopeFilter, setScopeFilter] = React.useState<'ALL_SCOPES' | CatalogCategoryScope>(
    'ALL_SCOPES',
  );
  const [statusFilter, setStatusFilter] = React.useState<
    'ALL' | 'ACTIVE' | 'ARCHIVED' | 'DISCOVERED'
  >('ALL');

  // Create / Edit dialog state
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingCategory, setEditingCategory] = React.useState<CatalogCategoryWithStats | null>(
    null,
  );
  const [formName, setFormName] = React.useState('');
  const [formCode, setFormCode] = React.useState('');
  const [formCodeTouched, setFormCodeTouched] = React.useState(false);
  const [formDescription, setFormDescription] = React.useState('');
  const [formScope, setFormScope] = React.useState<CatalogCategoryScope>('PHYSICAL');
  const [formActive, setFormActive] = React.useState(true);
  const [propagateRename, setPropagateRename] = React.useState(true);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = React.useState<CatalogCategoryWithStats | null>(null);
  const [reassignTargetName, setReassignTargetName] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);

  const loadData = React.useCallback(async () => {
    if (!canRead || !session || !orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    setConfigured(readConfiguredCategories(orgId));
    try {
      const data = await fetchCatalogListData(session);
      setItems(data.items);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load catalog entries for category counts.'));
    } finally {
      setLoading(false);
    }
  }, [canRead, session, orgId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const categories = React.useMemo(
    () => mergeCategoriesWithItems(configured, items),
    [configured, items],
  );

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories.filter((cat) => {
      if (scopeFilter !== 'ALL_SCOPES' && cat.scope !== scopeFilter) return false;
      if (statusFilter === 'ACTIVE' && !cat.isActive) return false;
      if (statusFilter === 'ARCHIVED' && cat.isActive) return false;
      if (statusFilter === 'DISCOVERED' && !cat.isDiscovered) return false;
      if (!q) return true;
      return `${cat.name} ${cat.code} ${cat.description}`.toLowerCase().includes(q);
    });
  }, [categories, searchQuery, scopeFilter, statusFilter]);

  const totalCount = categories.length;
  const activeCount = categories.filter((c) => c.isActive).length;
  const linkedEntriesCount = categories.reduce((sum, c) => sum + c.totalCount, 0);
  const discoveredCount = categories.filter((c) => c.isDiscovered).length;

  const replacementOptions = React.useMemo(() => {
    if (!deleteTarget) return [];
    return categories.filter(
      (c) => c.id !== deleteTarget.id && c.isActive && c.name.trim() !== deleteTarget.name.trim(),
    );
  }, [categories, deleteTarget]);

  const openCreateDialog = () => {
    setEditingCategory(null);
    setFormName('');
    setFormCode('');
    setFormCodeTouched(false);
    setFormDescription('');
    setFormScope('PHYSICAL');
    setFormActive(true);
    setPropagateRename(true);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditDialog = (cat: CatalogCategoryWithStats) => {
    setEditingCategory(cat);
    setFormName(cat.name);
    setFormCode(cat.code);
    setFormCodeTouched(true);
    setFormDescription(cat.isDiscovered ? '' : cat.description);
    setFormScope(cat.scope);
    setFormActive(cat.isActive);
    setPropagateRename(true);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || saving) return;

    const trimmedName = formName.trim();
    if (!trimmedName) {
      setFormError('Category name is required.');
      return;
    }

    setFormError(null);
    setSaving(true);
    try {
      const isExistingConfigured = editingCategory && !editingCategory.isDiscovered;
      const previousName = editingCategory?.name;
      const renamed = Boolean(
        previousName && previousName.trim().toLowerCase() !== trimmedName.toLowerCase(),
      );

      if (
        renamed &&
        propagateRename &&
        editingCategory &&
        editingCategory.matchingItems.length > 0
      ) {
        const result = await reassignItemsCategory(
          session,
          editingCategory.matchingItems,
          trimmedName,
        );
        if (result.failed.length > 0) {
          toast.error(
            `Updated ${result.updated} entries; ${result.failed.length} failed (${result.failed[0]?.sku}: ${result.failed[0]?.message}).`,
          );
          await loadData();
          return;
        }
        toast.success(
          `Updated ${result.updated} catalog entr${result.updated === 1 ? 'y' : 'ies'} to "${trimmedName}".`,
        );
      }

      const { categories: nextCategories } = upsertCatalogCategory(orgId, {
        id: isExistingConfigured ? editingCategory.id : undefined,
        name: trimmedName,
        code: formCode.trim() || sanitizeCategoryCode(trimmedName),
        description: formDescription,
        scope: formScope,
        isActive: formActive,
      });

      setConfigured(nextCategories);
      setDialogOpen(false);
      toast.success(
        isExistingConfigured
          ? `Category "${trimmedName}" updated.`
          : `Category "${trimmedName}" saved.`,
      );
      if (renamed && propagateRename && editingCategory?.matchingItems.length) {
        await loadData();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = (cat: CatalogCategoryWithStats) => {
    if (!orgId) return;
    if (cat.isDiscovered) {
      const { categories: next } = upsertCatalogCategory(orgId, {
        name: cat.name,
        code: cat.code,
        description: '',
        scope: cat.scope,
        isActive: false,
      });
      setConfigured(next);
      toast.success(`Category "${cat.name}" saved and archived.`);
      return;
    }
    const next = toggleCatalogCategoryActive(orgId, cat.id, !cat.isActive);
    setConfigured(next);
    toast.success(
      cat.isActive ? `Category "${cat.name}" archived.` : `Category "${cat.name}" reactivated.`,
    );
  };

  const openDeleteDialog = (cat: CatalogCategoryWithStats) => {
    setDeleteTarget(cat);
    const firstAlt = categories.find(
      (c) => c.id !== cat.id && c.isActive && c.name.trim() !== cat.name.trim(),
    );
    setReassignTargetName(firstAlt?.name ?? '');
  };

  const handleConfirmDelete = async () => {
    if (!orgId || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (deleteTarget.matchingItems.length > 0) {
        if (!reassignTargetName.trim()) {
          toast.error('Select a replacement category for linked entries.');
          setDeleting(false);
          return;
        }
        const result = await reassignItemsCategory(
          session,
          deleteTarget.matchingItems,
          reassignTargetName,
        );
        if (result.failed.length > 0) {
          toast.error(
            `Reassigned ${result.updated} entries; ${result.failed.length} failed (${result.failed[0]?.sku}).`,
          );
          await loadData();
          return;
        }
      }

      if (!deleteTarget.isDiscovered) {
        setConfigured(deleteCatalogCategory(orgId, deleteTarget.id));
      }
      toast.success(
        deleteTarget.matchingItems.length > 0
          ? `Deleted "${deleteTarget.name}" and reassigned ${deleteTarget.matchingItems.length} entries to "${reassignTargetName}".`
          : `Deleted category "${deleteTarget.name}".`,
      );
      setDeleteTarget(null);
      if (deleteTarget.matchingItems.length > 0) {
        await loadData();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete category.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleResetDefaults = () => {
    if (!orgId) return;
    const next = resetCatalogCategories(orgId);
    setConfigured(next);
    toast.success('Restored default catalog categories.');
  };

  if (!canRead) {
    return (
      <AccessDeniedState
        title="Categories access restricted"
        description="Your role does not have permission to view catalog categories."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to="/items"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="size-3.5" />
              <span>Items & Services</span>
            </Link>
          </div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Catalog Categories
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Organize products, services, bundles, and raw materials with consistent categories
            {organization?.name ? ` · ${organization.name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={loading}
            onClick={() => void loadData()}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          {canUpdate ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={handleResetDefaults}
            >
              <RotateCcw className="size-3.5" />
              <span>Reset Defaults</span>
            </Button>
          ) : null}
          {canCreate ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              onClick={openCreateDialog}
            >
              <Plus className="size-3.5" />
              <span>Add Category</span>
            </Button>
          ) : null}
        </div>
      </div>

      {loadError ? (
        <div className="px-4 py-3 rounded-[6px] bg-status-error-bg border border-status-error/30 text-status-error-fg text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button variant="outline" size="xs" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      ) : null}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Total Categories</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{totalCount}</span>
          <span className="text-[11px] text-muted-foreground">Configured and discovered</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Active Categories</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {activeCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Available on item forms</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Linked Catalog Entries</span>
          <span className="font-headline text-2xl font-bold tabular-nums">
            {linkedEntriesCount}
          </span>
          <span className="text-[11px] text-muted-foreground">Assigned across catalog SKUs</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Discovered Unconfigured</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{discoveredCount}</span>
          <span className="text-[11px] text-muted-foreground">Used on items, not saved yet</span>
        </article>
      </section>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3.5 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative w-full sm:w-72">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                aria-label="Search categories"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search category name, code, or notes..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-card"
              />
            </div>

            <Select
              value={scopeFilter}
              onValueChange={(v) => v && setScopeFilter(v as 'ALL_SCOPES' | CatalogCategoryScope)}
            >
              <SelectTrigger className="h-8 w-40 rounded-[4px] text-xs bg-card">
                <SelectValue placeholder="Scope">
                  {scopeFilter === 'ALL_SCOPES'
                    ? 'All Scopes'
                    : (CATEGORY_SCOPE_LABELS[scopeFilter] ?? scopeFilter)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL_SCOPES">All Scopes</SelectItem>
                {SCOPE_OPTIONS.map((scope) => (
                  <SelectItem key={scope} value={scope}>
                    {CATEGORY_SCOPE_LABELS[scope]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) =>
                v && setStatusFilter(v as 'ALL' | 'ACTIVE' | 'ARCHIVED' | 'DISCOVERED')
              }
            >
              <SelectTrigger className="h-8 w-36 rounded-[4px] text-xs bg-card">
                <SelectValue placeholder="Status">
                  {statusFilter === 'ALL'
                    ? 'All Statuses'
                    : statusFilter === 'ACTIVE'
                      ? 'Active'
                      : statusFilter === 'ARCHIVED'
                        ? 'Archived'
                        : 'Discovered'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="ARCHIVED">Archived</SelectItem>
                <SelectItem value="DISCOVERED">Discovered</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {filtered.length} categor{filtered.length === 1 ? 'y' : 'ies'} shown
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase tracking-wider">Category</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Code</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Scope</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Linked Entries</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider">Status</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wider text-right">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && categories.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    Loading categories...
                  </span>
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <FolderTree className="size-5 text-muted-foreground/60" />
                    <span>No categories match the current filters.</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((cat) => (
                <TableRow key={cat.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">{cat.name}</span>
                      {cat.isDiscovered ? (
                        <span className="inline-flex items-center rounded-[4px] border border-primary/25 bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-primary">
                          Discovered
                        </span>
                      ) : null}
                    </div>
                    {cat.description ? (
                      <div className="text-[11px] text-muted-foreground max-w-md truncate mt-0.5">
                        {cat.description}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {cat.code}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {CATEGORY_SCOPE_LABELS[cat.scope]}
                  </TableCell>
                  <TableCell>
                    {cat.totalCount > 0 ? (
                      <Link
                        to="/items"
                        className="text-xs font-medium text-primary hover:underline tabular-nums"
                      >
                        {formatLinkedSummary(cat)}
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">Unused</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge label={cat.isActive ? 'Active' : 'Archived'} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {canUpdate ? (
                        <>
                          <Button
                            variant="ghost"
                            size="xs"
                            className="h-7 px-2 text-xs gap-1"
                            onClick={() => openEditDialog(cat)}
                          >
                            <Edit3 className="size-3" />
                            <span>{cat.isDiscovered ? 'Configure' : 'Edit'}</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            title={cat.isActive ? `Archive ${cat.name}` : `Activate ${cat.name}`}
                            aria-label={
                              cat.isActive ? `Archive ${cat.name}` : `Activate ${cat.name}`
                            }
                            onClick={() => handleToggleActive(cat)}
                          >
                            <Archive className="size-3.5 text-muted-foreground" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            title={`Delete ${cat.name}`}
                            aria-label={`Delete ${cat.name}`}
                            onClick={() => openDeleteDialog(cat)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline">
              {editingCategory
                ? editingCategory.isDiscovered
                  ? 'Configure Discovered Category'
                  : 'Edit Category'
                : 'Add Category'}
            </DialogTitle>
            <DialogDescription>
              Categories organize catalog items and services for filtering, creation, and reporting.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCategory} className="space-y-4">
            {formError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {formError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="category-name" className="text-xs">
                Category Name
              </Label>
              <Input
                id="category-name"
                value={formName}
                onChange={(e) => {
                  setFormName(e.target.value);
                  if (!editingCategory && !formCodeTouched) {
                    setFormCode(sanitizeCategoryCode(e.target.value));
                  }
                }}
                placeholder="e.g. Outerwear"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="category-code" className="text-xs">
                  Code
                </Label>
                <Input
                  id="category-code"
                  value={formCode}
                  onChange={(e) => {
                    setFormCodeTouched(true);
                    setFormCode(sanitizeCategoryCode(e.target.value));
                  }}
                  placeholder="OUTERWEAR"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="category-scope" className="text-xs">
                  Applies To
                </Label>
                <Select
                  value={formScope}
                  onValueChange={(v) => v && setFormScope(v as CatalogCategoryScope)}
                >
                  <SelectTrigger id="category-scope" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue>{CATEGORY_SCOPE_LABELS[formScope] ?? formScope}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {SCOPE_OPTIONS.map((scope) => (
                      <SelectItem key={scope} value={scope}>
                        {CATEGORY_SCOPE_LABELS[scope]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="category-description" className="text-xs">
                Description
              </Label>
              <Textarea
                id="category-description"
                rows={3}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Optional description of what belongs in this category..."
                className="rounded-[4px] text-xs"
              />
            </div>

            <div className="flex items-center justify-between rounded-[4px] border border-border bg-surface-subtle/50 px-3 py-2.5">
              <Label htmlFor="category-active" className="text-xs font-medium cursor-pointer">
                Active (show on item & service forms)
              </Label>
              <Switch id="category-active" checked={formActive} onCheckedChange={setFormActive} />
            </div>

            {editingCategory &&
            editingCategory.matchingItems.length > 0 &&
            formName.trim() &&
            formName.trim().toLowerCase() !== editingCategory.name.trim().toLowerCase() ? (
              <div className="flex items-start gap-2.5 rounded-[4px] border border-primary/25 bg-secondary/50 px-3 py-2.5">
                <Checkbox
                  id="category-propagate-rename"
                  checked={propagateRename}
                  onCheckedChange={(checked) => setPropagateRename(checked === true)}
                />
                <Label
                  htmlFor="category-propagate-rename"
                  className="text-xs leading-snug cursor-pointer"
                >
                  Update {editingCategory.matchingItems.length} linked catalog entr
                  {editingCategory.matchingItems.length === 1 ? 'y' : 'ies'} from &ldquo;
                  {editingCategory.name}&rdquo; to &ldquo;{formName.trim()}&rdquo;
                </Label>
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>
                  {editingCategory ? (saving ? 'Saving...' : 'Save Category') : 'Create Category'}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-headline">Delete Category</DialogTitle>
            <DialogDescription>
              {deleteTarget && deleteTarget.totalCount > 0
                ? `"${deleteTarget.name}" is assigned to ${deleteTarget.totalCount} catalog entr${deleteTarget.totalCount === 1 ? 'y' : 'ies'}. Choose a replacement category before deleting.`
                : `Remove "${deleteTarget?.name ?? ''}" from your configured categories?`}
            </DialogDescription>
          </DialogHeader>

          {deleteTarget && deleteTarget.totalCount > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="delete-reassign-category" className="text-xs">
                Reassign Linked Entries To
              </Label>
              <Select
                value={reassignTargetName}
                onValueChange={(v) => v && setReassignTargetName(v)}
              >
                <SelectTrigger
                  id="delete-reassign-category"
                  className="h-9 rounded-[4px] text-xs w-full"
                >
                  <SelectValue placeholder="Select replacement category" />
                </SelectTrigger>
                <SelectContent>
                  {replacementOptions.map((opt) => (
                    <SelectItem key={opt.id} value={opt.name}>
                      {opt.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={
                deleting ||
                Boolean(deleteTarget && deleteTarget.totalCount > 0 && !reassignTargetName)
              }
              className="gap-1.5"
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              <span>
                {deleteTarget && deleteTarget.totalCount > 0
                  ? 'Reassign & Delete'
                  : 'Delete Category'}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
