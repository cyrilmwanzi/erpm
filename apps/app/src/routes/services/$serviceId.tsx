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
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth-context';
import {
  addCatalogPricingTier,
  duplicateCatalogEntry,
  fetchCatalogItemDetail,
  getApiErrorMessage,
  updateCatalogEntry,
} from '@/lib/catalog-api';
import { calculateItemMarginPct, formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import type { Branch, CatalogItem, ItemStatus } from '@/types/erp';

export const Route = createFileRoute('/services/$serviceId')({
  component: ServiceDetailPage,
});

function ServiceDetailPage() {
  const { serviceId } = Route.useParams();
  const { state } = useWorkspace();
  const { session, organization } = useAuth();
  const navigate = useNavigate();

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
  const [editRate, setEditRate] = React.useState('35');
  const [editCost, setEditCost] = React.useState('8');
  const [editSla, setEditSla] = React.useState('Same-Day Flagship SLA');
  const [editDuration, setEditDuration] = React.useState('45');
  const [editDesc, setEditDesc] = React.useState('');

  const [tierName, setTierName] = React.useState('');
  const [tierPrice, setTierPrice] = React.useState('65');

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
    setEditName(service.name);
    setEditRate(String(service.unitPrice));
    setEditCost(String(service.costBasis));
    setEditSla(service.slaTier ?? 'Same-Day Flagship SLA');
    setEditDuration(String(service.serviceDurationMins ?? 45));
    setEditDesc(service.description);
  }, [service]);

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

  const handleDuplicate = async () => {
    if (mutating) return;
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
    if (mutating) return;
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
    if (mutating) return;
    setMutating(true);
    try {
      const updated = await updateCatalogEntry(session, service, {
        name: editName.trim() || service.name,
        unitPrice: Number.parseFloat(editRate) || 0,
        costBasis: Number.parseFloat(editCost) || 0,
        slaTier: editSla,
        serviceDurationMins: Number.parseInt(editDuration, 10) || 45,
        description: editDesc,
      });
      setService(updated);
      setEditOpen(false);
      toast.success(`Updated service ${updated.sku}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save service configuration.'));
    } finally {
      setMutating(false);
    }
  };

  const handleAddTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mutating) return;
    setMutating(true);
    try {
      const rate = Number.parseFloat(tierPrice) || service.unitPrice;
      const detail = await addCatalogPricingTier(session, service, {
        tierName: tierName.trim() || 'Expedited Rush SLA',
        minQty: 1,
        unitPrice: rate,
      });
      applyDetail(detail);
      setTierOpen(false);
      setTierName('');
      toast.success(`Added rate tier to ${service.sku}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to create service rate tier.'));
    } finally {
      setMutating(false);
    }
  };

  const handleUpdateControls = async (patch: {
    channelFlags?: typeof flags;
    fulfillmentRules?: typeof rules;
  }) => {
    if (mutating) return;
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
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={mutating}
            onClick={() => void handleDuplicate()}
          >
            <Copy className="size-3.5" /> Duplicate
          </Button>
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
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={mutating}
            onClick={() => setEditOpen(true)}
          >
            <Edit3 className="size-3.5" /> Edit Service
          </Button>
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
              <Button
                size="xs"
                className="rounded-[4px] gap-1"
                disabled={mutating}
                onClick={() => setTierOpen(true)}
              >
                <Plus className="size-3" /> Add Rate Tier
              </Button>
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
                disabled={mutating}
                onCheckedChange={(v) =>
                  void handleUpdateControls({ channelFlags: { ...flags, posCheckout: v } })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <span>Available on B2B Portal</span>
              <Switch
                checked={flags.b2bPortal}
                disabled={mutating}
                onCheckedChange={(v) =>
                  void handleUpdateControls({ channelFlags: { ...flags, b2bPortal: v } })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <span>Require Work-Order Notes</span>
              <Switch
                checked={rules.requireWorkOrderNotes}
                disabled={mutating}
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
                disabled={mutating}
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
      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Edit Service Configuration</SheetTitle>
            <SheetDescription>Update rate, labor basis, and SLA parameters.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSaveEdit} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Service Name</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Standard Rate</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Est. Labor Cost</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editCost}
                  onChange={(e) => setEditCost(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Turnaround (mins)</Label>
                <Input
                  type="number"
                  value={editDuration}
                  onChange={(e) => setEditDuration(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">SLA Commitment</Label>
                <Input
                  value={editSla}
                  onChange={(e) => setEditSla(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Scope Description</Label>
              <Textarea
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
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
      <Sheet open={tierOpen} onOpenChange={setTierOpen}>
        <SheetContent className="sm:max-w-sm">
          <SheetHeader>
            <SheetTitle className="font-headline">Add Service Rate Tier</SheetTitle>
            <SheetDescription>Create an SLA surcharge or B2B contract rate.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAddTier} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Tier Name</Label>
              <Input
                value={tierName}
                onChange={(e) => setTierName(e.target.value)}
                placeholder="e.g. Rush 2-Hour Express"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Rate Fee</Label>
              <Input
                type="number"
                step="0.01"
                value={tierPrice}
                onChange={(e) => setTierPrice(e.target.value)}
                className="h-9 rounded-[4px] font-mono text-xs"
              />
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
