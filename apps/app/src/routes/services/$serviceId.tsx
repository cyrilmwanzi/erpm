import { Button } from '@scace/ui/button';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { Switch } from '@scace/ui/switch';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Clock,
  Copy,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import {
  addCatalogPricingTier,
  duplicateCatalogEntry,
  fetchCatalogItemDetail,
  getApiErrorMessage,
  isValidCatalogSku,
  updateCatalogEntry,
} from '@/lib/catalog-api';
import { getCategoryOptionNames } from '@/lib/categories-api';
import { calculateItemMarginPct, formatCurrency } from '@/lib/erp-logic';
import { hasErpPermission } from '@/lib/permissions';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import type { Branch, CatalogItem, ItemStatus } from '@/types/erp';

export const Route = createFileRoute('/services/$serviceId')({
  component: ServiceDetailPage,
});

const ALL_BRANCHES_VALUE = '__all__';

function RequiredMark() {
  return (
    <span className="text-destructive font-semibold ml-0.5" aria-hidden="true">
      *
    </span>
  );
}

function AutoTag({ label = 'Auto-generated' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] border border-primary/25 bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.03em] text-primary">
      <Sparkles className="size-2.5" />
      {label}
    </span>
  );
}

function ServiceDetailPage() {
  const { serviceId } = Route.useParams();
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

  const canEdit = hasErpPermission(session, { item: ['update'] });
  const canArchive = hasErpPermission(session, { item: ['archive'] });
  const canCreate = hasErpPermission(session, { item: ['create'] });

  const [service, setService] = React.useState<CatalogItem | null>(null);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [relatedItems, setRelatedItems] = React.useState<CatalogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const [mutating, setMutating] = React.useState(false);

  const [editOpen, setEditOpen] = React.useState(false);
  const [tierOpen, setTierOpen] = React.useState(false);

  const [editName, setEditName] = React.useState('');
  const [editSku, setEditSku] = React.useState('');
  const [editStatus, setEditStatus] = React.useState<ItemStatus>('Active');
  const [editCategory, setEditCategory] = React.useState('Fulfillment Services');
  const [editRate, setEditRate] = React.useState('35');
  const [editCost, setEditCost] = React.useState('8');
  const [editWholesale, setEditWholesale] = React.useState('');
  const [editBillingModel, setEditBillingModel] = React.useState('Per Job / Unit');
  const [editSla, setEditSla] = React.useState('Same-Day Flagship SLA');
  const [editDuration, setEditDuration] = React.useState('45');
  const [editRequiredRole, setEditRequiredRole] = React.useState('Fulfillment Specialist');
  const [editHubBranchId, setEditHubBranchId] = React.useState(ALL_BRANCHES_VALUE);
  const [editTaxClass, setEditTaxClass] = React.useState('Services Tax');
  const [editGlRevenue, setEditGlRevenue] = React.useState('4050 · Services Revenue');
  const [editGlCogs, setEditGlCogs] = React.useState('5120 · Branch Service Labor');
  const [editDesc, setEditDesc] = React.useState('');
  const [editAttempted, setEditAttempted] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);

  const [tierName, setTierName] = React.useState('');
  const [tierPrice, setTierPrice] = React.useState('65');
  const [tierAttempted, setTierAttempted] = React.useState(false);
  const [tierError, setTierError] = React.useState<string | null>(null);

  const resetEditForm = React.useCallback((source: CatalogItem) => {
    setEditName(source.name);
    setEditSku(source.sku);
    setEditStatus(source.status);
    setEditCategory(source.category || 'Fulfillment Services');
    setEditRate(String(source.unitPrice));
    setEditCost(String(source.costBasis));
    setEditWholesale(
      source.wholesalePrice !== undefined && source.wholesalePrice > 0
        ? String(source.wholesalePrice)
        : '',
    );
    setEditBillingModel(source.billingModel ?? 'Per Job / Unit');
    setEditSla(source.slaTier ?? 'Same-Day Flagship SLA');
    setEditDuration(String(source.serviceDurationMins ?? 45));
    setEditRequiredRole(source.serviceConfig?.requiredRole ?? 'Fulfillment Specialist');
    setEditHubBranchId(source.serviceConfig?.hubBranchId || ALL_BRANCHES_VALUE);
    setEditTaxClass(source.taxClass ?? 'Services Tax');
    setEditGlRevenue(source.glRevenueAccount ?? '4050 · Services Revenue');
    setEditGlCogs(source.glCogsAccount ?? '5120 · Branch Service Labor');
    setEditDesc(source.description);
    setEditAttempted(false);
    setEditError(null);
  }, []);

  const resetTierForm = React.useCallback((source: CatalogItem) => {
    setTierName('');
    setTierPrice(String(Math.round(source.unitPrice * 1.35 * 100) / 100 || 65));
    setTierAttempted(false);
    setTierError(null);
  }, []);

  const applyDetail = React.useCallback(
    (detail: { item: CatalogItem; branches: Branch[]; relatedItems: CatalogItem[] }) => {
      setService(detail.item);
      setBranches(detail.branches);
      setRelatedItems(detail.relatedItems);
    },
    [],
  );

  const loadDetail = React.useCallback(async () => {
    if (!session || !organization?.id) {
      setLoading(false);
      setLoadError('No active organization context selected.');
      return;
    }
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const detail = await fetchCatalogItemDetail(session, serviceId);
      if (!detail) {
        setService(null);
        setNotFound(true);
      } else {
        applyDetail(detail);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Failed to load service configuration.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, serviceId, applyDetail]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  React.useEffect(() => {
    if (!service) return;
    resetEditForm(service);
  }, [service, resetEditForm]);

  if (loading && !service) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" />
        <span>Loading service {serviceId}...</span>
      </div>
    );
  }

  if (loadError && !service) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center space-y-3">
        <AlertCircle className="size-6 text-status-error mx-auto" />
        <p className="text-sm font-semibold">Unable to load service</p>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">{loadError}</p>
        <div className="flex justify-center gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={() => void loadDetail()}>
            Retry
          </Button>
          <Button variant="outline" size="sm" render={<Link to="/items" />}>
            Back to Catalog
          </Button>
        </div>
      </div>
    );
  }

  if (notFound || !service) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Service {serviceId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/items" />}>
          Back to Catalog
        </Button>
      </div>
    );
  }

  const currency = (service.currency as 'USD' | 'EUR' | 'GBP') || state.settings.currency;
  const margin = calculateItemMarginPct(service.costBasis, service.unitPrice);
  const flags = service.channelFlags ?? {
    posCheckout: true,
    b2bPortal: true,
    trackSerialLot: false,
    allowBackorder: false,
  };
  const rules = service.fulfillmentRules ?? {
    requireWorkOrderNotes: true,
    allowBundleInclusion: true,
    autoDeductBom: false,
    hideFromPos: false,
    lowStockPoAlert: false,
  };

  const hubBranch = branches.find((b) => b.id === service.serviceConfig?.hubBranchId);
  const linkedCatalogItems = relatedItems.filter((i) => i.type === 'physical').slice(0, 3);

  const trimmedEditName = editName.trim();
  const normalizedEditSku = editSku.trim().toUpperCase();
  const parsedEditRate = Number.parseFloat(editRate);
  const parsedEditCost = Number.parseFloat(editCost);
  const parsedEditWholesale = editWholesale.trim() === '' ? null : Number.parseFloat(editWholesale);
  const parsedEditDuration = Number.parseInt(editDuration, 10);

  const editNameError = !trimmedEditName ? 'Service name is required.' : null;
  const editSkuError = !normalizedEditSku
    ? 'SKU is required.'
    : !isValidCatalogSku(normalizedEditSku)
      ? 'Use only letters, numbers, dots, underscores, or hyphens (max 64 chars).'
      : null;
  const editRateError =
    editRate.trim() === '' || !Number.isFinite(parsedEditRate) || parsedEditRate < 0
      ? 'Enter a valid standard service rate (0 or greater).'
      : null;
  const editCostError =
    editCost.trim() !== '' && (!Number.isFinite(parsedEditCost) || parsedEditCost < 0)
      ? 'Est. labor cost must be 0 or greater.'
      : null;
  const editWholesaleError =
    parsedEditWholesale !== null &&
    (!Number.isFinite(parsedEditWholesale) || parsedEditWholesale < 0)
      ? 'B2B partner rate must be 0 or greater.'
      : null;

  const editMarginPreview = calculateItemMarginPct(
    Number.isFinite(parsedEditCost) ? Math.max(0, parsedEditCost) : 0,
    Number.isFinite(parsedEditRate) ? Math.max(0, parsedEditRate) : 0,
  );
  const editWholesaleMarginPreview =
    parsedEditWholesale !== null && Number.isFinite(parsedEditWholesale) && parsedEditWholesale > 0
      ? calculateItemMarginPct(
          Number.isFinite(parsedEditCost) ? Math.max(0, parsedEditCost) : 0,
          parsedEditWholesale,
        )
      : null;

  const parsedTierPrice = Number.parseFloat(tierPrice);
  const tierPriceError =
    tierPrice.trim() === '' || !Number.isFinite(parsedTierPrice) || parsedTierPrice < 0
      ? 'Enter a valid rate fee (0 or greater).'
      : null;
  const tierMarginPreview = calculateItemMarginPct(
    service.costBasis,
    Number.isFinite(parsedTierPrice) ? Math.max(0, parsedTierPrice) : 0,
  );

  const handleDuplicate = async () => {
    if (mutating || !canCreate) return;
    setMutating(true);
    try {
      const created = await duplicateCatalogEntry(session, service);
      toast.success(`Duplicated service as ${created.sku} (Draft).`);
      void navigate({ to: '/services/$serviceId', params: { serviceId: created.id } });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to duplicate service.'));
    } finally {
      setMutating(false);
    }
  };

  const handleToggleArchive = async () => {
    if (mutating || !canArchive) return;
    setMutating(true);
    try {
      const targetStatus: ItemStatus = service.status === 'Archived' ? 'Active' : 'Archived';
      const updated = await updateCatalogEntry(session, service, {
        status: targetStatus,
        reason: targetStatus === 'Archived' ? 'Archived service' : 'Restored service',
      });
      setService(updated);
      toast.success(
        targetStatus === 'Archived' ? `Archived ${service.sku}.` : `Restored ${service.sku}.`,
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update service status.'));
    } finally {
      setMutating(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutating || !canEdit) return;
    setEditAttempted(true);
    setEditError(null);

    const validationError =
      editNameError ?? editSkuError ?? editRateError ?? editCostError ?? editWholesaleError;
    if (validationError) {
      setEditError(validationError);
      return;
    }

    const nextHubBranchId = editHubBranchId === ALL_BRANCHES_VALUE ? '' : editHubBranchId;
    const hasFieldChanges =
      trimmedEditName !== service.name ||
      normalizedEditSku !== service.sku ||
      (editCategory.trim() || 'Fulfillment Services') !== service.category ||
      parsedEditRate !== service.unitPrice ||
      (Number.isFinite(parsedEditCost) ? Math.max(0, parsedEditCost) : 0) !== service.costBasis ||
      (parsedEditWholesale !== null && parsedEditWholesale > 0 ? parsedEditWholesale : null) !==
        (service.wholesalePrice && service.wholesalePrice > 0 ? service.wholesalePrice : null) ||
      editBillingModel.trim() !== (service.billingModel ?? 'Per Job / Unit') ||
      editSla.trim() !== (service.slaTier ?? 'Same-Day Flagship SLA') ||
      (Number.isFinite(parsedEditDuration) ? Math.max(1, parsedEditDuration) : 45) !==
        (service.serviceDurationMins ?? 45) ||
      editRequiredRole.trim() !==
        (service.serviceConfig?.requiredRole ?? 'Fulfillment Specialist') ||
      nextHubBranchId !== (service.serviceConfig?.hubBranchId ?? '') ||
      editTaxClass.trim() !== (service.taxClass ?? 'Services Tax') ||
      editGlRevenue.trim() !== (service.glRevenueAccount ?? '4050 · Services Revenue') ||
      editGlCogs.trim() !== (service.glCogsAccount ?? '5120 · Branch Service Labor') ||
      editDesc.trim() !== (service.description ?? '').trim();

    if (service.status === 'Archived' && editStatus === 'Archived' && hasFieldChanges) {
      setEditError('Switch Status to Active or Draft to restore this service before saving edits.');
      return;
    }

    setMutating(true);
    try {
      const updated = await updateCatalogEntry(session, service, {
        name: trimmedEditName,
        sku: normalizedEditSku,
        status: editStatus,
        category: editCategory.trim() || 'Fulfillment Services',
        unitPrice: Math.max(0, parsedEditRate),
        costBasis: Number.isFinite(parsedEditCost) ? Math.max(0, parsedEditCost) : 0,
        wholesalePrice:
          parsedEditWholesale !== null && parsedEditWholesale > 0 ? parsedEditWholesale : null,
        billingModel: editBillingModel.trim() || 'Per Job / Unit',
        slaTier: editSla.trim() || 'Same-Day Flagship SLA',
        serviceDurationMins: Number.isFinite(parsedEditDuration)
          ? Math.max(1, parsedEditDuration)
          : 45,
        serviceConfig: {
          requiredRole: editRequiredRole.trim() || 'Fulfillment Specialist',
          hubBranchId: nextHubBranchId,
        },
        taxClass: editTaxClass.trim() || 'Services Tax',
        glRevenueAccount: editGlRevenue.trim() || '4050 · Services Revenue',
        glCogsAccount: editGlCogs.trim() || '5120 · Branch Service Labor',
        description: editDesc.trim() ? editDesc.trim() : null,
      });
      setService(updated);
      setEditOpen(false);
      toast.success(`Updated service ${updated.sku}.`);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to save service configuration.');
      setEditError(msg);
      toast.error(msg);
    } finally {
      setMutating(false);
    }
  };

  const handleAddTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutating || !canEdit) return;
    setTierAttempted(true);
    setTierError(null);
    if (tierPriceError) {
      setTierError(tierPriceError);
      return;
    }
    setMutating(true);
    try {
      const detail = await addCatalogPricingTier(session, service, {
        tierName: tierName.trim() || 'Expedited Rush SLA',
        minQty: 1,
        unitPrice: Math.max(0, parsedTierPrice),
      });
      applyDetail(detail);
      setTierOpen(false);
      setTierName('');
      setTierAttempted(false);
      setTierError(null);
      toast.success(`Added rate tier to ${service.sku}.`);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to create service rate tier.');
      setTierError(msg);
      toast.error(msg);
    } finally {
      setMutating(false);
    }
  };

  const handleUpdateControls = async (patch: {
    channelFlags?: typeof flags;
    fulfillmentRules?: typeof rules;
  }) => {
    if (mutating || !canEdit) return;
    setMutating(true);
    try {
      const updated = await updateCatalogEntry(session, service, {
        ...patch,
        reason: 'Updated service channel/order controls',
      });
      setService(updated);
      toast.success('Updated service controls.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update service controls.'));
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon-sm" render={<Link to="/items" />}>
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{service.id}</span>
              <span className="font-mono text-xs text-muted-foreground">· {service.sku}</span>
              <StatusBadge label={service.status} />
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight">{service.name}</h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={loading || mutating}
            onClick={() => void loadDetail()}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          {canCreate ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={() => void handleDuplicate()}
            >
              <Copy className="size-3.5" /> Duplicate
            </Button>
          ) : null}
          {canArchive ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={() => void handleToggleArchive()}
            >
              <Archive className="size-3.5" />
              <span>{service.status === 'Archived' ? 'Restore' : 'Archive'}</span>
            </Button>
          ) : null}
          {canEdit ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs"
              disabled={mutating}
              onClick={() => {
                resetEditForm(service);
                setEditOpen(true);
              }}
            >
              <Edit3 className="size-3.5" /> Edit Service
            </Button>
          ) : null}
        </div>
      </div>

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Standard Service Rate</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(service.unitPrice, currency)}
          </p>
          <span className="text-[11px] text-status-success-fg">{margin}% service margin</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Est. Labor Cost</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {formatCurrency(service.costBasis, currency)}
          </p>
          <span className="text-[11px] text-muted-foreground">
            Internal branch labor allocation
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Clock className="size-3.5" /> Turnaround SLA
          </span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            {service.serviceDurationMins ?? 45} mins
          </p>
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <ShieldCheck className="size-3 text-primary" /> {service.slaTier ?? 'Same-Day SLA'}
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4">
          <span className="text-xs text-muted-foreground">Catalog Revision</span>
          <p className="font-headline text-2xl font-bold tabular-nums mt-1">
            v{service.version ?? 1}
          </p>
          <span className="text-[11px] text-muted-foreground">
            {service.pricingTiers.length} configured rate tiers
          </span>
        </article>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 flex flex-col gap-5">
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <h3 className="text-sm font-semibold">Service Specifications & Scope</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {service.description || 'No service scope description provided.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                <span className="text-muted-foreground block text-[11px]">Billing Model</span>
                <span className="font-medium">{service.billingModel ?? 'Per Job / Unit'}</span>
              </div>
              <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                <span className="text-muted-foreground block text-[11px]">Required Staff Role</span>
                <span className="font-medium">
                  {service.serviceConfig?.requiredRole ?? 'Fulfillment Specialist'}
                </span>
              </div>
              <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                <span className="text-muted-foreground block text-[11px]">Primary Hub</span>
                <span className="font-mono font-medium">
                  {hubBranch
                    ? `${hubBranch.code ?? hubBranch.id} · ${hubBranch.name}`
                    : service.serviceConfig?.hubBranchId || 'All Branches'}
                </span>
              </div>
            </div>
          </section>

          <section className="bg-card border border-border rounded-[6px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Service Rate Tiers & Surcharges</h3>
              {canEdit ? (
                <Button
                  size="xs"
                  className="rounded-[4px] gap-1"
                  disabled={mutating}
                  onClick={() => {
                    resetTierForm(service);
                    setTierOpen(true);
                  }}
                >
                  <Plus className="size-3" /> Add Rate Tier
                </Button>
              ) : null}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {service.pricingTiers.map((tier) => (
                <div
                  key={tier.id}
                  className="p-3.5 rounded-[4px] bg-surface-subtle border border-border flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold">{tier.tierName}</p>
                    <p className="text-[11px] text-muted-foreground">Margin {tier.marginPct}%</p>
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums">
                    {formatCurrency(tier.unitPrice, currency)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-card border border-border rounded-[6px] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Accounting & GL Mapping</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                <span className="text-muted-foreground block text-[11px]">Revenue GL</span>
                <span className="font-mono font-medium">
                  {service.glRevenueAccount ?? '4050 · Services Revenue'}
                </span>
              </div>
              <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                <span className="text-muted-foreground block text-[11px]">Labor Cost GL</span>
                <span className="font-mono font-medium">
                  {service.glCogsAccount ?? '5120 · Branch Service Labor'}
                </span>
              </div>
              <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border">
                <span className="text-muted-foreground block text-[11px]">Tax Class</span>
                <span className="font-medium">{service.taxClass ?? 'Services Tax'}</span>
              </div>
            </div>
          </section>
        </div>

        <aside className="lg:col-span-4 flex flex-col gap-5">
          <section className="bg-card border border-border rounded-[6px] p-5 space-y-3.5 text-xs">
            <h3 className="text-sm font-semibold">Channel & Order Controls</h3>
            <div className="flex items-center justify-between">
              <span>Available on Retail POS</span>
              <Switch
                checked={flags.posCheckout}
                disabled={mutating || !canEdit}
                onCheckedChange={(v) =>
                  void handleUpdateControls({ channelFlags: { ...flags, posCheckout: v } })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <span>Available on B2B Portal</span>
              <Switch
                checked={flags.b2bPortal}
                disabled={mutating || !canEdit}
                onCheckedChange={(v) =>
                  void handleUpdateControls({ channelFlags: { ...flags, b2bPortal: v } })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <span>Require Work-Order Notes</span>
              <Switch
                checked={rules.requireWorkOrderNotes}
                disabled={mutating || !canEdit}
                onCheckedChange={(v) =>
                  void handleUpdateControls({
                    fulfillmentRules: { ...rules, requireWorkOrderNotes: v },
                  })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <span>Allow Bundle Inclusion</span>
              <Switch
                checked={rules.allowBundleInclusion}
                disabled={mutating || !canEdit}
                onCheckedChange={(v) =>
                  void handleUpdateControls({
                    fulfillmentRules: { ...rules, allowBundleInclusion: v },
                  })
                }
              />
            </div>
          </section>

          <section className="bg-card border border-border rounded-[6px] p-5 space-y-2.5 text-xs">
            <h3 className="text-sm font-semibold">Linked Catalog Entries</h3>
            {linkedCatalogItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No physical catalog items registered yet.
              </p>
            ) : (
              linkedCatalogItems.map((item) => (
                <Link
                  key={item.id}
                  to="/items/$itemId"
                  params={{ itemId: item.id }}
                  className="flex items-center justify-between p-2.5 rounded-[4px] bg-surface-subtle border border-border hover:border-border-strong"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-primary truncate">{item.name}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{item.sku}</p>
                  </div>
                  <span className="font-mono font-semibold shrink-0 ml-2">
                    {formatCurrency(item.unitPrice, currency)}
                  </span>
                </Link>
              ))
            )}
          </section>
        </aside>
      </div>

      {/* Edit Service Sheet */}
      <Sheet
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (open) {
            resetEditForm(service);
          } else {
            setEditError(null);
            setEditAttempted(false);
          }
        }}
      >
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Edit Service Configuration</SheetTitle>
            <SheetDescription>
              Full service control for <span className="font-mono">{service.sku}</span>. Fields
              marked <span className="text-destructive font-semibold">*</span> are required.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSaveEdit} noValidate className="flex flex-col gap-4 px-4 py-2 pb-6">
            {service.status === 'Archived' ? (
              <div className="rounded-[4px] border border-status-warning/50 bg-status-warning-bg px-3 py-2 text-xs text-status-warning-fg flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <p>
                  This service is currently <strong>Archived</strong>. Switch Status below to{' '}
                  <strong>Active</strong> or <strong>Draft</strong> to restore and save edits in one
                  step.
                </p>
              </div>
            ) : null}

            {editError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg flex items-start gap-2"
              >
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="edit-srv-name" className="text-xs">
                  Service Name
                  <RequiredMark />
                </Label>
                <span className="font-mono text-[10px] text-muted-foreground">
                  ID: {service.id}
                </span>
              </div>
              <Input
                id="edit-srv-name"
                aria-required="true"
                aria-invalid={editAttempted && Boolean(editNameError)}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className={cn(
                  'h-9 rounded-[4px] text-xs',
                  editAttempted && editNameError && 'border-destructive bg-status-error-bg/30',
                )}
              />
              {editAttempted && editNameError ? (
                <p className="text-[11px] text-status-error-fg">{editNameError}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-sku" className="text-xs">
                  SKU / Service Code
                  <RequiredMark />
                </Label>
                <Input
                  id="edit-srv-sku"
                  aria-required="true"
                  aria-invalid={editAttempted && Boolean(editSkuError)}
                  value={editSku}
                  onChange={(e) => setEditSku(e.target.value.toUpperCase())}
                  className={cn(
                    'h-9 rounded-[4px] font-mono text-xs',
                    editAttempted && editSkuError && 'border-destructive bg-status-error-bg/30',
                  )}
                />
                {editAttempted && editSkuError ? (
                  <p className="text-[11px] text-status-error-fg">{editSkuError}</p>
                ) : (
                  <p className="text-[10px] text-muted-foreground">
                    Letters, numbers, dots, underscores, hyphens
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-status" className="text-xs">
                  Status
                </Label>
                <Select
                  value={editStatus}
                  onValueChange={(v) => v && setEditStatus(v as ItemStatus)}
                >
                  <SelectTrigger
                    id="edit-srv-status"
                    className={cn(
                      'h-9 rounded-[4px] text-xs w-full',
                      service.status === 'Archived' &&
                        editStatus === 'Archived' &&
                        'border-status-warning bg-status-warning-bg/30',
                    )}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Draft">Draft</SelectItem>
                    <SelectItem value="Archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="edit-srv-category" className="text-xs">
                    Category
                  </Label>
                  <Link
                    to="/categories"
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Manage
                  </Link>
                </div>
                <Input
                  id="edit-srv-category"
                  list="edit-srv-category-options"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
                <datalist id="edit-srv-category-options">
                  {getCategoryOptionNames(
                    organization?.id,
                    [service, ...relatedItems],
                    'service',
                  ).map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-billing" className="text-xs">
                  Billing Model
                </Label>
                <Input
                  id="edit-srv-billing"
                  value={editBillingModel}
                  onChange={(e) => setEditBillingModel(e.target.value)}
                  placeholder="e.g. Per Job / Unit"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="border-t border-border pt-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-srv-rate" className="text-xs">
                    Standard Rate
                    <RequiredMark />
                  </Label>
                  <Input
                    id="edit-srv-rate"
                    type="number"
                    min="0"
                    step="0.01"
                    aria-required="true"
                    aria-invalid={editAttempted && Boolean(editRateError)}
                    value={editRate}
                    onChange={(e) => setEditRate(e.target.value)}
                    className={cn(
                      'h-9 rounded-[4px] font-mono text-xs',
                      editAttempted && editRateError && 'border-destructive bg-status-error-bg/30',
                    )}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-srv-cost" className="text-xs">
                    Est. Labor Cost
                  </Label>
                  <Input
                    id="edit-srv-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={editCost}
                    onChange={(e) => setEditCost(e.target.value)}
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-srv-wholesale" className="text-xs">
                    B2B Partner Rate
                  </Label>
                  <Input
                    id="edit-srv-wholesale"
                    type="number"
                    min="0"
                    step="0.01"
                    value={editWholesale}
                    onChange={(e) => setEditWholesale(e.target.value)}
                    placeholder="Optional"
                    className="h-9 rounded-[4px] font-mono text-xs"
                  />
                </div>
              </div>
              <div className="rounded-[4px] bg-surface-subtle border border-border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <AutoTag label="Computed" />
                  Service margin preview
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span
                    className={
                      editMarginPreview >= 0
                        ? 'font-semibold text-status-success-fg'
                        : 'font-semibold text-status-error-fg'
                    }
                  >
                    Standard {editMarginPreview}%
                  </span>
                  {editWholesaleMarginPreview !== null ? (
                    <span className="text-muted-foreground">B2B {editWholesaleMarginPreview}%</span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-duration" className="text-xs">
                  Turnaround (mins)
                </Label>
                <Input
                  id="edit-srv-duration"
                  type="number"
                  min="1"
                  value={editDuration}
                  onChange={(e) => setEditDuration(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-sla" className="text-xs">
                  SLA Commitment
                </Label>
                <Input
                  id="edit-srv-sla"
                  value={editSla}
                  onChange={(e) => setEditSla(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-role" className="text-xs">
                  Required Staff Role
                </Label>
                <Input
                  id="edit-srv-role"
                  value={editRequiredRole}
                  onChange={(e) => setEditRequiredRole(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-hub" className="text-xs">
                  Primary Service Hub
                </Label>
                <Select value={editHubBranchId} onValueChange={(v) => v && setEditHubBranchId(v)}>
                  <SelectTrigger id="edit-srv-hub" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="All Branches">
                      {editHubBranchId === ALL_BRANCHES_VALUE
                        ? 'All Branches'
                        : (branches.find((b) => b.id === editHubBranchId)?.name ?? 'All Branches')}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_BRANCHES_VALUE}>All Branches</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code ? `${b.code} · ${b.name}` : b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border-t border-border pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-tax" className="text-xs">
                  Tax Class
                </Label>
                <Input
                  id="edit-srv-tax"
                  value={editTaxClass}
                  onChange={(e) => setEditTaxClass(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-gl-rev" className="text-xs">
                  Revenue GL
                </Label>
                <Input
                  id="edit-srv-gl-rev"
                  value={editGlRevenue}
                  onChange={(e) => setEditGlRevenue(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-srv-gl-cogs" className="text-xs">
                  Labor Cost GL
                </Label>
                <Input
                  id="edit-srv-gl-cogs"
                  value={editGlCogs}
                  onChange={(e) => setEditGlCogs(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-srv-desc" className="text-xs">
                Scope Description
              </Label>
              <Textarea
                id="edit-srv-desc"
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Deliverables, exclusions, and turnaround expectations..."
                className="rounded-[4px] text-xs"
              />
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Save Service</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Add Rate Tier Sheet */}
      <Sheet
        open={tierOpen}
        onOpenChange={(open) => {
          setTierOpen(open);
          if (open) {
            resetTierForm(service);
          } else {
            setTierError(null);
            setTierAttempted(false);
          }
        }}
      >
        <SheetContent className="sm:max-w-sm overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Add Service Rate Tier</SheetTitle>
            <SheetDescription>Create an SLA surcharge or B2B contract rate.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAddTier} noValidate className="flex flex-col gap-4 px-4 py-2">
            {tierError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/40 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg"
              >
                {tierError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="srv-tier-name" className="text-xs">
                Tier Name
              </Label>
              <Input
                id="srv-tier-name"
                value={tierName}
                onChange={(e) => setTierName(e.target.value)}
                placeholder="e.g. Rush 2-Hour Express"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="srv-tier-price" className="text-xs">
                Rate Fee
                <RequiredMark />
              </Label>
              <Input
                id="srv-tier-price"
                type="number"
                min="0"
                step="0.01"
                aria-required="true"
                value={tierPrice}
                onChange={(e) => setTierPrice(e.target.value)}
                className={cn(
                  'h-9 rounded-[4px] font-mono text-xs',
                  tierAttempted && tierPriceError && 'border-destructive bg-status-error-bg/30',
                )}
              />
              {tierAttempted && tierPriceError ? (
                <p className="text-[11px] text-status-error-fg">{tierPriceError}</p>
              ) : null}
            </div>
            <div className="rounded-[4px] bg-surface-subtle border border-border px-3 py-2 flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <AutoTag label="Computed" />
                Service margin
              </span>
              <span
                className={cn(
                  'font-mono font-semibold tabular-nums',
                  tierMarginPreview >= 0 ? 'text-status-success-fg' : 'text-status-error-fg',
                )}
              >
                {tierMarginPreview}%
              </span>
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => setTierOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mutating} className="gap-1.5">
                {mutating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>Add Rate</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
