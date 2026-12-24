import { Button } from '@scace/ui/button';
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
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ClipboardList,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import {
  actOnExpiryAlert,
  actOnLowStockAlert,
  addReplenishmentDraftLine,
  createReplenishmentDraft,
  deleteReplenishmentDraftLine,
  type ExpiryAlertRow,
  type ExpiryEnforcementMode,
  type ExpiryLotRow,
  type ExpiryPolicyDto,
  extendLotExpiryDate,
  fetchActiveSuppliersList,
  fetchExpiryAlerts,
  fetchExpiryLots,
  fetchExpirySummary,
  fetchLowStockAlerts,
  fetchLowStockSummary,
  fetchReplenishmentDraft,
  fetchReplenishmentDrafts,
  generateDraftPurchaseOrders,
  getApiErrorMessage,
  type LotExpiryBucket,
  type LotOrigin,
  type LowStockAlertRow,
  type LowStockPolicyDto,
  type PoPreviewResponse,
  populateReplenishmentDraft,
  previewDraftPurchaseOrders,
  quarantineExpiryLot,
  type ReplenishmentDraftDetail,
  type ReplenishmentDraftScope,
  type ReplenishmentDraftSummary,
  triggerExpiryScan,
  triggerLowStockScan,
  updateExpiryPolicy,
  updateReplenishmentDraftLine,
  writeOffExpiryLot,
} from '@/lib/alerts-replenishment-api';
import { useAuth } from '@/lib/auth-context';
import { formatCurrency } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';

export const Route = createFileRoute('/alerts')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: 'expiry' | 'low-stock' | 'drafts'; draftId?: string } => ({
    tab:
      search.tab === 'low-stock' || search.tab === 'drafts' || search.tab === 'expiry'
        ? (search.tab as 'expiry' | 'low-stock' | 'drafts')
        : 'expiry',
    draftId: typeof search.draftId === 'string' ? search.draftId : undefined,
  }),
  component: AlertsReplenishmentPage,
});

function formatDaysLabel(days: number | null) {
  if (days === null) return 'No expiry';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Expires today';
  return `${days}d left`;
}

function formatCents(cents: number, currency = 'USD') {
  return formatCurrency(cents / 100, currency);
}

function badgeClass(tone: 'error' | 'warning' | 'success' | 'info' | 'neutral') {
  switch (tone) {
    case 'error':
      return 'bg-status-error-bg text-status-error-fg border border-status-error/25';
    case 'warning':
      return 'bg-status-warning-bg text-status-warning-fg border border-status-warning/25';
    case 'success':
      return 'bg-status-success-bg text-status-success-fg border border-status-success/25';
    case 'info':
      return 'bg-status-info-bg text-status-info-fg border border-status-info/25';
    default:
      return 'bg-surface-elevated text-muted-foreground border border-border';
  }
}

function AlertsReplenishmentPage() {
  const { session } = useAuth();
  const { state } = useWorkspace();
  const search = Route.useSearch();
  const navigate = useNavigate();

  const [tab, setTab] = React.useState<'expiry' | 'low-stock' | 'drafts'>(search.tab ?? 'expiry');
  const [locationFilter, setLocationFilter] = React.useState<string>('ALL');
  const [itemTypeFilter, setItemTypeFilter] = React.useState<string>('ALL');
  const [originFilter, setOriginFilter] = React.useState<LotOrigin>('ALL');
  const [bucketFilter, setBucketFilter] = React.useState<string>('ALL');

  const [loading, setLoading] = React.useState(false);
  const [scanning, setScanning] = React.useState(false);

  const [expiryPolicy, setExpiryPolicy] = React.useState<ExpiryPolicyDto | null>(null);
  const [expiryBuckets, setExpiryBuckets] = React.useState<Record<
    LotExpiryBucket,
    { lotCount: number; onHandQty: number; quarantinedQty: number; valueAtRiskCents: number }
  > | null>(null);
  const [expiryLots, setExpiryLots] = React.useState<ExpiryLotRow[]>([]);
  const [expiryAlerts, setExpiryAlerts] = React.useState<ExpiryAlertRow[]>([]);

  const [lowStockPolicy, setLowStockPolicy] = React.useState<LowStockPolicyDto | null>(null);
  const [lowStockAlerts, setLowStockAlerts] = React.useState<LowStockAlertRow[]>([]);
  const [lowStockOpenCount, setLowStockOpenCount] = React.useState(0);
  const [lowStockCriticalCount, setLowStockCriticalCount] = React.useState(0);
  const [selectedAlertIds, setSelectedAlertIds] = React.useState<string[]>([]);

  const [drafts, setDrafts] = React.useState<ReplenishmentDraftSummary[]>([]);
  const [activeDraftId, setActiveDraftId] = React.useState<string | null>(search.draftId ?? null);
  const [activeDraft, setActiveDraft] = React.useState<ReplenishmentDraftDetail | null>(null);
  const [poPreview, setPoPreview] = React.useState<PoPreviewResponse | null>(null);
  const [suppliers, setSuppliers] = React.useState<
    Array<{ id: string; code: string; name: string; currency: string }>
  >([]);
  const [receivingLocationId, setReceivingLocationId] = React.useState<string>('');
  const [generatedPos, setGeneratedPos] = React.useState<
    Array<{
      id: string;
      poNumber: string;
      supplier: { name: string };
      totalCents: number;
      currency: string;
    }>
  >([]);

  // Lot action modal state
  const [lotAction, setLotAction] = React.useState<
    | { kind: 'quarantine'; lot: ExpiryLotRow }
    | { kind: 'extend'; lot: ExpiryLotRow }
    | { kind: 'writeoff'; lot: ExpiryLotRow }
    | null
  >(null);
  const [actionQty, setActionQty] = React.useState('1');
  const [actionDate, setActionDate] = React.useState('');
  const [actionReason, setActionReason] = React.useState('');

  // Create draft modal
  const [createDraftOpen, setCreateDraftOpen] = React.useState(false);
  const [newDraftTitle, setNewDraftTitle] = React.useState('');
  const [newDraftScope, setNewDraftScope] = React.useState<ReplenishmentDraftScope>('ORGANIZATION');
  const [newDraftLocationId, setNewDraftLocationId] = React.useState('');
  const [newDraftPopulate, setNewDraftPopulate] = React.useState(true);

  const branches = state.branches;
  const currency = state.settings.currency || 'USD';

  React.useEffect(() => {
    setTab(search.tab ?? 'expiry');
  }, [search.tab]);

  React.useEffect(() => {
    if (!receivingLocationId && branches.length > 0) {
      setReceivingLocationId(branches[0].id);
    }
    if (!newDraftLocationId && branches.length > 0) {
      setNewDraftLocationId(branches[0].id);
    }
  }, [branches, receivingLocationId, newDraftLocationId]);

  const loadAll = React.useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const locParam = locationFilter === 'ALL' ? undefined : locationFilter;
      const typeParam = itemTypeFilter === 'ALL' ? undefined : itemTypeFilter;
      const [expSum, expLots, expAlerts, lsSum, lsAlerts, draftList, supList] = await Promise.all([
        fetchExpirySummary(session, locParam),
        fetchExpiryLots(session, {
          locationId: locParam,
          itemType: typeParam,
          origin: originFilter,
          bucket: bucketFilter === 'ALL' ? undefined : (bucketFilter as LotExpiryBucket),
        }),
        fetchExpiryAlerts(session, {
          locationId: locParam,
          itemType: typeParam,
          origin: originFilter,
          status: 'OPEN',
        }),
        fetchLowStockSummary(session, locParam),
        fetchLowStockAlerts(session, {
          locationId: locParam,
          itemType: typeParam,
          status: 'OPEN',
        }),
        fetchReplenishmentDrafts(session),
        fetchActiveSuppliersList(session),
      ]);
      setExpiryPolicy(expSum.policy);
      setExpiryBuckets(expSum.buckets);
      setExpiryLots(expLots.items);
      setExpiryAlerts(expAlerts.items);
      setLowStockPolicy(lsSum.policy);
      setLowStockOpenCount(lsSum.openAlertCount);
      setLowStockCriticalCount(lsSum.criticalCount);
      setLowStockAlerts(lsAlerts.items);
      setDrafts(draftList.items);
      setSuppliers(supList);

      const targetDraftId =
        activeDraftId ??
        draftList.items.find((d) => d.status === 'DRAFT')?.id ??
        draftList.items[0]?.id ??
        null;
      if (targetDraftId) {
        setActiveDraftId(targetDraftId);
        const detail = await fetchReplenishmentDraft(session, targetDraftId);
        setActiveDraft(detail);
        if (detail.status === 'DRAFT' && detail.lines.length > 0) {
          const preview = await previewDraftPurchaseOrders(
            session,
            targetDraftId,
            receivingLocationId || undefined,
          );
          setPoPreview(preview);
        } else {
          setPoPreview(null);
        }
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load alerts & replenishment data.'));
    } finally {
      setLoading(false);
    }
  }, [
    session,
    locationFilter,
    itemTypeFilter,
    originFilter,
    bucketFilter,
    activeDraftId,
    receivingLocationId,
  ]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSelectDraft = async (draftId: string) => {
    if (!session) return;
    setActiveDraftId(draftId);
    setGeneratedPos([]);
    try {
      const detail = await fetchReplenishmentDraft(session, draftId);
      setActiveDraft(detail);
      if (detail.status === 'DRAFT' && detail.lines.length > 0) {
        setPoPreview(
          await previewDraftPurchaseOrders(session, draftId, receivingLocationId || undefined),
        );
      } else {
        setPoPreview(null);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to open replenishment draft.'));
    }
  };

  const handleRunScans = async () => {
    if (!session) return;
    setScanning(true);
    try {
      const [expRes, lsRes] = await Promise.all([
        triggerExpiryScan(session),
        triggerLowStockScan(session),
      ]);
      toast.success(
        `Scanned ${expRes.lotsScanned} lot(s) and ${lsRes.pairsScanned} stock balance(s). New alerts: ${expRes.alertsCreated} expiry, ${lsRes.alertsCreated} low-stock.`,
      );
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Scan failed.'));
    } finally {
      setScanning(false);
    }
  };

  const handleToggleEnforcement = async (mode: ExpiryEnforcementMode) => {
    if (!session || !expiryPolicy) return;
    try {
      const updated = await updateExpiryPolicy(session, { enforcementMode: mode });
      setExpiryPolicy(updated);
      toast.success(
        mode === 'BLOCK_EXPIRED'
          ? 'Expired stock is now blocked from consumption and fulfillment.'
          : 'Expired stock now shows a warning without hard blocking.',
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not update expiry enforcement mode.'));
    }
  };

  const handleLotActionSubmit = async () => {
    if (!session || !lotAction) return;
    try {
      if (lotAction.kind === 'quarantine') {
        await quarantineExpiryLot(session, lotAction.lot.id, {
          quantity: Math.max(1, Number.parseInt(actionQty, 10) || 1),
          reason: actionReason.trim() || 'Near-expiry / expired quarantine',
        });
        toast.success(`Quarantined lot ${lotAction.lot.lotNumber}.`);
      } else if (lotAction.kind === 'extend') {
        await extendLotExpiryDate(session, lotAction.lot.id, {
          newExpiresAt: `${actionDate}T00:00:00.000Z`,
          reason: actionReason.trim() || 'Approved shelf-life extension',
        });
        toast.success(`Updated expiry date for lot ${lotAction.lot.lotNumber}.`);
      } else {
        await writeOffExpiryLot(session, lotAction.lot.id, {
          quantity: Math.max(1, Number.parseInt(actionQty, 10) || 1),
          source: 'AUTO',
          reason: actionReason.trim() || 'Expired stock write-off',
        });
        toast.success(`Wrote off stock from lot ${lotAction.lot.lotNumber}.`);
      }
      setLotAction(null);
      setActionReason('');
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Lot action failed.'));
    }
  };

  const handleAddSelectedToDraft = async () => {
    if (!session || selectedAlertIds.length === 0) return;
    const selectedAlerts = lowStockAlerts.filter((a) => selectedAlertIds.includes(a.id));
    try {
      let targetId = drafts.find((d) => d.status === 'DRAFT')?.id;
      if (!targetId) {
        const created = await createReplenishmentDraft(session, {
          scope: locationFilter === 'ALL' ? 'ORGANIZATION' : 'LOCATION',
          locationId: locationFilter === 'ALL' ? null : locationFilter,
          title:
            locationFilter === 'ALL'
              ? `Org-Wide Restock (${new Date().toISOString().slice(0, 10)})`
              : `Branch Restock (${new Date().toISOString().slice(0, 10)})`,
          lines: selectedAlerts.map((a) => ({
            itemId: a.itemId,
            locationId: a.locationId,
            orderQty: Math.max(1, a.suggestedOrderQty),
            supplierId: a.preferredSupplierId,
            sourceAlertId: a.id,
          })),
        });
        targetId = created.id;
      } else {
        for (const a of selectedAlerts) {
          await addReplenishmentDraftLine(session, targetId, {
            itemId: a.itemId,
            locationId: a.locationId,
            orderQty: Math.max(1, a.suggestedOrderQty),
            supplierId: a.preferredSupplierId,
            sourceAlertId: a.id,
          });
        }
      }
      toast.success(`Added ${selectedAlerts.length} low-stock item(s) to replenishment draft.`);
      setSelectedAlertIds([]);
      setTab('drafts');
      await handleSelectDraft(targetId);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not add items to draft.'));
    }
  };

  const handleCreateDraft = async () => {
    if (!session) return;
    try {
      const created = await createReplenishmentDraft(session, {
        title: newDraftTitle.trim() || undefined,
        scope: newDraftScope,
        locationId: newDraftScope === 'LOCATION' ? newDraftLocationId : null,
        populateFromLowStock: newDraftPopulate,
      });
      toast.success(`Created draft ${created.draftNumber}.`);
      setCreateDraftOpen(false);
      setNewDraftTitle('');
      setActiveDraftId(created.id);
      setActiveDraft(created);
      setTab('drafts');
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not create replenishment draft.'));
    }
  };

  const handleUpdateDraftLine = async (
    lineId: string,
    patch: { orderQty?: number; supplierId?: string | null },
  ) => {
    if (!session || !activeDraft) return;
    try {
      const updated = await updateReplenishmentDraftLine(session, activeDraft.id, lineId, patch);
      setActiveDraft(updated);
      setPoPreview(
        await previewDraftPurchaseOrders(session, updated.id, receivingLocationId || undefined),
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update draft line.'));
    }
  };

  const handleDeleteDraftLine = async (lineId: string) => {
    if (!session || !activeDraft) return;
    try {
      const updated = await deleteReplenishmentDraftLine(session, activeDraft.id, lineId);
      setActiveDraft(updated);
      if (updated.lines.length > 0) {
        setPoPreview(
          await previewDraftPurchaseOrders(session, updated.id, receivingLocationId || undefined),
        );
      } else {
        setPoPreview(null);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove draft line.'));
    }
  };

  const handleGeneratePos = async () => {
    if (!session || !activeDraft) return;
    try {
      const res = await generateDraftPurchaseOrders(session, activeDraft.id, {
        defaultLocationId:
          activeDraft.scope === 'ORGANIZATION' ? receivingLocationId || null : null,
      });
      toast.success(
        `Generated ${res.purchaseOrdersCreated} supplier-grouped draft PO(s) from ${res.draftNumber}.`,
      );
      setGeneratedPos(res.purchaseOrders);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to generate draft purchase orders.'));
    }
  };

  const openTab = (next: 'expiry' | 'low-stock' | 'drafts') => {
    setTab(next);
    void navigate({ to: '/alerts', search: { tab: next, draftId: activeDraftId ?? undefined } });
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Alerts &amp; Replenishment Center
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track expiry risk across raw materials, produced goods, and sellable items. Draft
            low-stock lists and generate supplier-grouped draft POs.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {expiryPolicy && (
            <div className="flex items-center border border-border rounded-[4px] bg-surface-base overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => handleToggleEnforcement('BLOCK_EXPIRED')}
                className={`px-2.5 py-1.5 font-medium transition-colors ${
                  expiryPolicy.enforcementMode === 'BLOCK_EXPIRED'
                    ? 'bg-status-error-bg text-status-error-fg'
                    : 'text-muted-foreground hover:bg-surface-hover'
                }`}
              >
                Block Expired
              </button>
              <button
                type="button"
                onClick={() => handleToggleEnforcement('WARN_ONLY')}
                className={`px-2.5 py-1.5 font-medium transition-colors border-l border-border ${
                  expiryPolicy.enforcementMode === 'WARN_ONLY'
                    ? 'bg-status-warning-bg text-status-warning-fg'
                    : 'text-muted-foreground hover:bg-surface-hover'
                }`}
              >
                Warn Only
              </button>
            </div>
          )}
          <Button variant="outline" size="sm" onClick={handleRunScans} disabled={scanning}>
            <RefreshCw className={`size-3.5 mr-1.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scanning...' : 'Run Scan Now'}
          </Button>
          <Button size="sm" onClick={() => setCreateDraftOpen(true)}>
            <Plus className="size-3.5 mr-1.5" />
            New Restock Draft
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-[4px] border border-border bg-surface-base">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
            Expired Lots
          </p>
          <p className="text-xl font-mono font-semibold text-status-error-fg mt-1">
            {expiryBuckets?.EXPIRED.lotCount ?? 0}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground">
            {formatCents(expiryBuckets?.EXPIRED.valueAtRiskCents ?? 0, currency)} at risk
          </p>
        </div>
        <div className="p-3.5 rounded-[4px] border border-border bg-surface-base">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
            Critical Expiry
          </p>
          <p className="text-xl font-mono font-semibold text-status-warning-fg mt-1">
            {expiryBuckets?.CRITICAL.lotCount ?? 0}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground">
            ≤ {expiryPolicy?.criticalDays ?? 7} days left
          </p>
        </div>
        <div className="p-3.5 rounded-[4px] border border-border bg-surface-base">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
            Near-Expiry Warning
          </p>
          <p className="text-xl font-mono font-semibold text-foreground mt-1">
            {expiryBuckets?.WARNING.lotCount ?? 0}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground">
            ≤ {expiryPolicy?.warningDays ?? 30} days left
          </p>
        </div>
        <div className="p-3.5 rounded-[4px] border border-border bg-surface-base">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
            Open Low-Stock
          </p>
          <p className="text-xl font-mono font-semibold text-status-warning-fg mt-1">
            {lowStockOpenCount}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground">
            {lowStockCriticalCount} out of stock
          </p>
        </div>
        <div className="p-3.5 rounded-[4px] border border-border bg-surface-base">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
            Active Restock Drafts
          </p>
          <p className="text-xl font-mono font-semibold text-primary mt-1">
            {drafts.filter((d) => d.status === 'DRAFT').length}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground">
            Org default min: {lowStockPolicy?.defaultReorderPoint ?? 10}
          </p>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openTab('expiry')}
            className={`px-3 py-1.5 text-xs font-medium rounded-[4px] flex items-center gap-1.5 transition-colors ${
              tab === 'expiry'
                ? 'bg-primary text-primary-foreground'
                : 'bg-surface-base border border-border text-muted-foreground hover:bg-surface-hover'
            }`}
          >
            <CalendarClock className="size-3.5" />
            Expiry Alerts &amp; Lots ({expiryAlerts.length})
          </button>
          <button
            type="button"
            onClick={() => openTab('low-stock')}
            className={`px-3 py-1.5 text-xs font-medium rounded-[4px] flex items-center gap-1.5 transition-colors ${
              tab === 'low-stock'
                ? 'bg-primary text-primary-foreground'
                : 'bg-surface-base border border-border text-muted-foreground hover:bg-surface-hover'
            }`}
          >
            <AlertTriangle className="size-3.5" />
            Low-Stock Alerts ({lowStockAlerts.length})
          </button>
          <button
            type="button"
            onClick={() => openTab('drafts')}
            className={`px-3 py-1.5 text-xs font-medium rounded-[4px] flex items-center gap-1.5 transition-colors ${
              tab === 'drafts'
                ? 'bg-primary text-primary-foreground'
                : 'bg-surface-base border border-border text-muted-foreground hover:bg-surface-hover'
            }`}
          >
            <ClipboardList className="size-3.5" />
            Replenishment Drafts ({drafts.length})
          </button>
        </div>

        {tab !== 'drafts' && (
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="h-8 px-2.5 rounded-[4px] border border-border bg-surface-base text-foreground text-xs"
              aria-label="Filter by location"
            >
              <option value="ALL">All Locations (Org-Wide)</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={itemTypeFilter}
              onChange={(e) => setItemTypeFilter(e.target.value)}
              className="h-8 px-2.5 rounded-[4px] border border-border bg-surface-base text-foreground text-xs"
              aria-label="Filter by item type"
            >
              <option value="ALL">All Item Types</option>
              <option value="RAW_MATERIAL">Raw Materials</option>
              <option value="SELLABLE">Sellable Items</option>
              <option value="MERCH">Merch</option>
              <option value="CONSUMABLE">Consumables</option>
            </select>
            {tab === 'expiry' && (
              <>
                <select
                  value={originFilter}
                  onChange={(e) => setOriginFilter(e.target.value as LotOrigin)}
                  className="h-8 px-2.5 rounded-[4px] border border-border bg-surface-base text-foreground text-xs"
                  aria-label="Filter by lot origin"
                >
                  <option value="ALL">All Sources</option>
                  <option value="PRODUCED">Produced Batches</option>
                  <option value="PURCHASED">Purchased / Received</option>
                  <option value="MANUAL">Manual Adjustments</option>
                </select>
                <select
                  value={bucketFilter}
                  onChange={(e) => setBucketFilter(e.target.value)}
                  className="h-8 px-2.5 rounded-[4px] border border-border bg-surface-base text-foreground text-xs"
                  aria-label="Filter by expiry bucket"
                >
                  <option value="ALL">All Buckets</option>
                  <option value="EXPIRED">Expired</option>
                  <option value="CRITICAL">Critical</option>
                  <option value="WARNING">Warning</option>
                  <option value="HEALTHY">Healthy</option>
                </select>
              </>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: EXPIRY ALERTS & LOTS */}
      {tab === 'expiry' && (
        <div className="space-y-4">
          {expiryAlerts.length > 0 && (
            <div className="rounded-[4px] border border-border bg-surface-base overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border flex items-center justify-between bg-surface-subtle">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <ShieldAlert className="size-3.5 text-status-error" />
                  Active Expiry Alerts ({expiryAlerts.length})
                </span>
                <span className="text-[11px] text-muted-foreground">
                  In-app notifications active
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-subtle text-muted-foreground border-b border-border">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Item / Lot</th>
                      <th className="text-left px-3 py-2 font-medium">Type / Source</th>
                      <th className="text-left px-3 py-2 font-medium">Location</th>
                      <th className="text-left px-3 py-2 font-medium">Expiry</th>
                      <th className="text-right px-3 py-2 font-medium">Qty at Risk</th>
                      <th className="text-right px-3 py-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {expiryAlerts.map((alert) => (
                      <tr key={alert.id} className="hover:bg-surface-hover/50">
                        <td className="px-3 py-2">
                          <div className="font-medium text-foreground">{alert.item.name}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {alert.item.sku} · Lot {alert.stockLot?.lotNumber ?? '—'}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold ${badgeClass('info')}`}
                          >
                            {alert.origin === 'PRODUCED' ? 'PRODUCED' : (alert.item.type ?? 'ITEM')}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{alert.location.name}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold ${badgeClass(
                              alert.severity === 'EXPIRED'
                                ? 'error'
                                : alert.severity === 'CRITICAL'
                                  ? 'warning'
                                  : 'info',
                            )}`}
                          >
                            {alert.severity} · {formatDaysLabel(alert.daysUntilExpiry)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {alert.quantityAtRisk} {alert.item.unitOfMeasure}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              if (!session) return;
                              await actOnExpiryAlert(session, alert.id, 'acknowledge');
                              toast.success('Alert acknowledged.');
                              await loadAll();
                            }}
                          >
                            Acknowledge
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              if (!session) return;
                              await actOnExpiryAlert(session, alert.id, 'dismiss');
                              toast.success('Alert dismissed.');
                              await loadAll();
                            }}
                          >
                            Dismiss
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="rounded-[4px] border border-border bg-surface-base overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border flex items-center justify-between bg-surface-subtle">
              <span className="text-xs font-semibold text-foreground">
                Tracked Stock Lots ({expiryLots.length})
              </span>
              {loading && <span className="text-[11px] text-muted-foreground">Refreshing...</span>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-subtle text-muted-foreground border-b border-border">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Item / Lot</th>
                    <th className="text-left px-3 py-2 font-medium">Origin</th>
                    <th className="text-left px-3 py-2 font-medium">Location</th>
                    <th className="text-left px-3 py-2 font-medium">Status</th>
                    <th className="text-right px-3 py-2 font-medium">On Hand / Quar.</th>
                    <th className="text-right px-3 py-2 font-medium">Value</th>
                    <th className="text-right px-3 py-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {expiryLots.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        No active lots match these filters. Enable Track Expiry on items and receive
                        or produce lots with expiry dates.
                      </td>
                    </tr>
                  ) : (
                    expiryLots.map((lot) => (
                      <tr key={lot.id} className="hover:bg-surface-hover/50">
                        <td className="px-3 py-2">
                          <div className="font-medium text-foreground">{lot.item.name}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {lot.item.sku} · {lot.lotNumber}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-medium ${badgeClass(lot.origin === 'PRODUCED' ? 'info' : 'neutral')}`}
                          >
                            {lot.origin === 'PRODUCED' ? 'PRODUCED' : (lot.item.type ?? 'MANUAL')}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{lot.location.name}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold ${badgeClass(
                              lot.bucket === 'EXPIRED'
                                ? 'error'
                                : lot.bucket === 'CRITICAL' || lot.bucket === 'WARNING'
                                  ? 'warning'
                                  : lot.bucket === 'HEALTHY'
                                    ? 'success'
                                    : 'neutral',
                            )}`}
                          >
                            {lot.bucket} · {formatDaysLabel(lot.daysUntilExpiry)}
                          </span>
                          {lot.expiresAt && (
                            <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                              {lot.expiresAt.slice(0, 10)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {lot.onHandQty} / {lot.quarantinedQty} {lot.item.unitOfMeasure}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {formatCents(lot.valueAtRiskCents, currency)}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                          {lot.onHandQty > 0 && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setActionQty(String(lot.onHandQty));
                                setActionReason('');
                                setLotAction({ kind: 'quarantine', lot });
                              }}
                            >
                              Quarantine
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActionDate(
                                lot.expiresAt
                                  ? lot.expiresAt.slice(0, 10)
                                  : new Date(Date.now() + 30 * 86_400_000)
                                      .toISOString()
                                      .slice(0, 10),
                              );
                              setActionReason('');
                              setLotAction({ kind: 'extend', lot });
                            }}
                          >
                            Extend
                          </Button>
                          {lot.onHandQty + lot.quarantinedQty > 0 && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setActionQty(String(lot.quarantinedQty || lot.onHandQty));
                                setActionReason('');
                                setLotAction({ kind: 'writeoff', lot });
                              }}
                            >
                              Write Off
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LOW-STOCK ALERTS */}
      {tab === 'low-stock' && (
        <div className="space-y-3">
          {selectedAlertIds.length > 0 && (
            <div className="p-3 rounded-[4px] border border-primary/40 bg-secondary/40 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-foreground">
                {selectedAlertIds.length} low-stock alert(s) selected
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setSelectedAlertIds([])}>
                  Clear
                </Button>
                <Button size="sm" onClick={handleAddSelectedToDraft}>
                  <ShoppingCart className="size-3.5 mr-1.5" />
                  Add to Replenishment Draft
                </Button>
              </div>
            </div>
          )}

          <div className="rounded-[4px] border border-border bg-surface-base overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-subtle text-muted-foreground border-b border-border">
                  <tr>
                    <th className="px-3 py-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all low-stock alerts"
                        checked={
                          lowStockAlerts.length > 0 &&
                          selectedAlertIds.length === lowStockAlerts.length
                        }
                        onChange={(e) =>
                          setSelectedAlertIds(
                            e.target.checked ? lowStockAlerts.map((a) => a.id) : [],
                          )
                        }
                      />
                    </th>
                    <th className="text-left px-3 py-2 font-medium">Item</th>
                    <th className="text-left px-3 py-2 font-medium">Location</th>
                    <th className="text-left px-3 py-2 font-medium">Severity</th>
                    <th className="text-right px-3 py-2 font-medium">Available / Threshold</th>
                    <th className="text-left px-3 py-2 font-medium">Source</th>
                    <th className="text-right px-3 py-2 font-medium">Suggested Qty</th>
                    <th className="text-left px-3 py-2 font-medium">Preferred Supplier</th>
                    <th className="text-right px-3 py-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lowStockAlerts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">
                        No open low-stock alerts. Click &ldquo;Run Scan Now&rdquo; to evaluate
                        current inventory against org, item, and location thresholds.
                      </td>
                    </tr>
                  ) : (
                    lowStockAlerts.map((alert) => {
                      const checked = selectedAlertIds.includes(alert.id);
                      return (
                        <tr key={alert.id} className="hover:bg-surface-hover/50">
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${alert.item.name} at ${alert.location.name}`}
                              checked={checked}
                              onChange={(e) =>
                                setSelectedAlertIds((prev) =>
                                  e.target.checked
                                    ? [...prev, alert.id]
                                    : prev.filter((id) => id !== alert.id),
                                )
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium text-foreground">{alert.item.name}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {alert.item.sku} · {alert.item.type}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">{alert.location.name}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold ${badgeClass(
                                alert.severity === 'CRITICAL' ? 'error' : 'warning',
                              )}`}
                            >
                              {alert.severity === 'CRITICAL' ? 'OUT OF STOCK' : 'LOW STOCK'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            <span
                              className={
                                alert.availableQty <= 0 ? 'text-status-error-fg font-semibold' : ''
                              }
                            >
                              {alert.availableQty}
                            </span>{' '}
                            / {alert.effectiveThreshold} {alert.item.unitOfMeasure}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-medium ${badgeClass(alert.thresholdSource === 'LOCATION' ? 'info' : 'neutral')}`}
                            >
                              {alert.thresholdSource === 'LOCATION'
                                ? 'Location'
                                : alert.thresholdSource === 'ITEM'
                                  ? 'Item'
                                  : 'Org Default'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-foreground">
                            {alert.suggestedOrderQty}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {alert.preferredSupplier?.name ?? (
                              <span className="text-status-warning-fg">Unassigned</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!session) return;
                                await actOnLowStockAlert(session, alert.id, 'acknowledge');
                                toast.success('Low-stock alert acknowledged.');
                                await loadAll();
                              }}
                            >
                              Acknowledge
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!session) return;
                                await actOnLowStockAlert(session, alert.id, 'dismiss');
                                toast.success('Low-stock alert dismissed.');
                                await loadAll();
                              }}
                            >
                              Dismiss
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REPLENISHMENT DRAFTS & SUPPLIER-GROUPED PO GENERATOR */}
      {tab === 'drafts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Draft Lists ({drafts.length})
              </h2>
              <Button variant="outline" size="sm" onClick={() => setCreateDraftOpen(true)}>
                <Plus className="size-3 mr-1" />
                New Draft
              </Button>
            </div>
            {drafts.length === 0 ? (
              <div className="p-6 text-center rounded-[4px] border border-dashed border-border bg-surface-base text-xs text-muted-foreground">
                No replenishment drafts yet. Create a Location-Only or Organization-Wide draft to
                compile low-stock items and generate draft POs grouped by supplier.
              </div>
            ) : (
              drafts.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => void handleSelectDraft(d.id)}
                  className={`w-full text-left p-3 rounded-[4px] border transition-colors ${
                    activeDraftId === d.id
                      ? 'border-primary bg-secondary/30'
                      : 'border-border bg-surface-base hover:bg-surface-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground truncate">
                      {d.title}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold ${badgeClass(
                        d.status === 'CONVERTED' ? 'success' : 'info',
                      )}`}
                    >
                      {d.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1 font-mono">
                    <span>
                      {d.draftNumber} ·{' '}
                      {d.scope === 'LOCATION' ? (d.location?.name ?? 'Branch') : 'Org-Wide'}
                    </span>
                    <span>{d.lineCount} lines</span>
                  </div>
                  {d.unassignedSupplierCount > 0 && d.status === 'DRAFT' && (
                    <div className="text-[10px] text-status-warning-fg mt-1">
                      {d.unassignedSupplierCount} line(s) missing supplier
                    </div>
                  )}
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {!activeDraft ? (
              <div className="p-10 text-center rounded-[4px] border border-border bg-surface-base text-xs text-muted-foreground">
                Select or create a replenishment draft to edit quantities, assign suppliers, and
                preview supplier-grouped draft POs.
              </div>
            ) : (
              <>
                <div className="p-4 rounded-[4px] border border-border bg-surface-base space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          {activeDraft.title}
                        </h3>
                        <span
                          className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold ${badgeClass(activeDraft.scope === 'ORGANIZATION' ? 'info' : 'neutral')}`}
                        >
                          {activeDraft.scope === 'ORGANIZATION'
                            ? 'ORG-WIDE'
                            : `LOCATION: ${activeDraft.location?.name ?? ''}`}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        {activeDraft.draftNumber} · Status: {activeDraft.status}
                      </p>
                    </div>
                    {activeDraft.status === 'DRAFT' && (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            if (!session) return;
                            const res = await populateReplenishmentDraft(session, activeDraft.id);
                            toast.success(
                              `Synced ${res.addedOrUpdatedCount} open low-stock alert(s).`,
                            );
                            await handleSelectDraft(activeDraft.id);
                          }}
                        >
                          <RefreshCw className="size-3.5 mr-1.5" />
                          Sync Low-Stock
                        </Button>
                        <Button
                          size="sm"
                          onClick={handleGeneratePos}
                          disabled={!poPreview?.canGenerate}
                        >
                          <ShoppingCart className="size-3.5 mr-1.5" />
                          Generate Draft POs
                        </Button>
                      </div>
                    )}
                  </div>

                  {generatedPos.length > 0 && (
                    <div className="p-3 rounded-[4px] border border-status-success/30 bg-status-success-bg/60 space-y-1.5">
                      <div className="text-xs font-semibold text-status-success-fg flex items-center gap-1.5">
                        <Check className="size-3.5" />
                        Created {generatedPos.length} supplier-grouped draft purchase order(s):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {generatedPos.map((po) => (
                          <Link
                            key={po.id}
                            to="/purchase-orders/$poId"
                            params={{ poId: po.id }}
                            className="text-xs font-mono px-2 py-1 rounded-[3px] bg-surface-base border border-border text-primary hover:underline"
                          >
                            {po.poNumber} · {po.supplier.name} (
                            {formatCents(po.totalCents, po.currency)})
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto border border-border rounded-[4px]">
                    <table className="w-full text-xs">
                      <thead className="bg-surface-subtle text-muted-foreground border-b border-border">
                        <tr>
                          <th className="text-left px-3 py-2 font-medium">Item</th>
                          <th className="text-left px-3 py-2 font-medium">Branch</th>
                          <th className="text-right px-3 py-2 font-medium">Avail / Min</th>
                          <th className="text-right px-3 py-2 font-medium">Order Qty</th>
                          <th className="text-left px-3 py-2 font-medium">Supplier</th>
                          <th className="text-right px-3 py-2 font-medium">Est. Cost</th>
                          {activeDraft.status === 'DRAFT' && <th className="px-2 py-2 w-8" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {activeDraft.lines.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                              Draft is empty. Click &ldquo;Sync Low-Stock&rdquo; or add rows from
                              the Low-Stock Alerts tab.
                            </td>
                          </tr>
                        ) : (
                          activeDraft.lines.map((line) => (
                            <tr key={line.id}>
                              <td className="px-3 py-2">
                                <div className="font-medium text-foreground">{line.item.name}</div>
                                <div className="font-mono text-[11px] text-muted-foreground">
                                  {line.item.sku}
                                </div>
                              </td>
                              <td className="px-3 py-2 text-muted-foreground">
                                {line.location.name}
                              </td>
                              <td className="px-3 py-2 text-right font-mono">
                                {line.currentAvailableQty} / {line.effectiveThreshold}
                              </td>
                              <td className="px-3 py-2 text-right">
                                {activeDraft.status === 'DRAFT' ? (
                                  <Input
                                    type="number"
                                    min={1}
                                    value={line.orderQty}
                                    onChange={(e) => {
                                      const val = Number.parseInt(e.target.value, 10);
                                      if (Number.isFinite(val) && val >= 1) {
                                        void handleUpdateDraftLine(line.id, { orderQty: val });
                                      }
                                    }}
                                    className="w-20 h-7 text-right font-mono text-xs ml-auto"
                                  />
                                ) : (
                                  <span className="font-mono">{line.orderQty}</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                {activeDraft.status === 'DRAFT' ? (
                                  <select
                                    value={line.supplierId ?? ''}
                                    onChange={(e) =>
                                      void handleUpdateDraftLine(line.id, {
                                        supplierId: e.target.value || null,
                                      })
                                    }
                                    className={`h-7 px-2 rounded-[4px] border text-xs bg-surface-base ${
                                      !line.supplierId
                                        ? 'border-status-warning text-status-warning-fg'
                                        : 'border-border text-foreground'
                                    }`}
                                  >
                                    <option value="">Select supplier...</option>
                                    {suppliers.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {s.name}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <div className="space-y-0.5">
                                    <div>{line.supplier?.name ?? '—'}</div>
                                    {line.generatedPurchaseOrder && (
                                      <Link
                                        to="/purchase-orders/$poId"
                                        params={{ poId: line.generatedPurchaseOrder.id }}
                                        className="font-mono text-[10px] text-primary hover:underline"
                                      >
                                        {line.generatedPurchaseOrder.poNumber}
                                      </Link>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono">
                                {formatCents(line.orderQty * line.unitCostCents, line.currency)}
                              </td>
                              {activeDraft.status === 'DRAFT' && (
                                <td className="px-2 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteDraftLine(line.id)}
                                    className="text-muted-foreground hover:text-status-error p-1"
                                    aria-label={`Remove ${line.item.name}`}
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Live Supplier Grouping Preview */}
                {activeDraft.status === 'DRAFT' && poPreview && (
                  <div className="p-4 rounded-[4px] border border-border bg-surface-base space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                          Supplier Grouping Preview ({poPreview.supplierGroups.length} Draft PO
                          {poPreview.supplierGroups.length === 1 ? '' : 's'})
                        </h4>
                        <p className="text-[11px] text-muted-foreground">
                          Items are automatically grouped by supplier into one draft purchase order
                          per supplier.
                        </p>
                      </div>
                      {activeDraft.scope === 'ORGANIZATION' && branches.length > 0 && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-muted-foreground">Receiving Location:</span>
                          <select
                            value={receivingLocationId}
                            onChange={async (e) => {
                              const nextLoc = e.target.value;
                              setReceivingLocationId(nextLoc);
                              if (session) {
                                setPoPreview(
                                  await previewDraftPurchaseOrders(
                                    session,
                                    activeDraft.id,
                                    nextLoc,
                                  ),
                                );
                              }
                            }}
                            className="h-7 px-2 rounded-[4px] border border-border bg-surface-base text-xs"
                          >
                            {branches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {poPreview.unassignedLines.length > 0 && (
                      <div className="p-2.5 rounded-[4px] bg-status-warning-bg text-status-warning-fg text-xs">
                        Assign a supplier before generating POs:{' '}
                        {poPreview.unassignedLines
                          .map((u) => `${u.itemName} (${u.locationName})`)
                          .join(', ')}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {poPreview.supplierGroups.map((g) => (
                        <div
                          key={g.supplierId}
                          className="p-3 rounded-[4px] border border-border bg-surface-subtle space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-foreground">
                              {g.supplierName}
                            </span>
                            <span className="text-xs font-mono font-semibold">
                              {formatCents(g.estimatedSubtotalCents, g.currency)}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono">
                            {g.itemCount} SKU(s) · {g.totalUnits} units · Deliver to{' '}
                            {g.destinationLocationName}
                          </div>
                          <ul className="text-[11px] text-muted-foreground space-y-0.5 pt-1 border-t border-border/60">
                            {g.items.map((it) => (
                              <li key={it.itemId} className="flex justify-between gap-2">
                                <span className="truncate">{it.name}</span>
                                <span className="font-mono shrink-0">
                                  {it.totalOrderQty} {it.unitOfMeasure}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Lot Action Dialog */}
      <Dialog open={lotAction !== null} onOpenChange={(open) => !open && setLotAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {lotAction?.kind === 'quarantine'
                ? 'Quarantine Lot'
                : lotAction?.kind === 'extend'
                  ? 'Extend Lot Expiry Date'
                  : 'Write Off Expired Stock'}
            </DialogTitle>
            <DialogDescription>
              {lotAction ? `${lotAction.lot.item.name} · Lot ${lotAction.lot.lotNumber}` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {lotAction?.kind === 'extend' ? (
              <div className="space-y-1">
                <Label htmlFor="lot-extend-date" className="text-xs">
                  New Expiry Date
                </Label>
                <Input
                  id="lot-extend-date"
                  type="date"
                  value={actionDate}
                  onChange={(e) => setActionDate(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1">
                <Label htmlFor="lot-action-qty" className="text-xs">
                  Quantity
                </Label>
                <Input
                  id="lot-action-qty"
                  type="number"
                  min={1}
                  value={actionQty}
                  onChange={(e) => setActionQty(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="lot-action-reason" className="text-xs">
                Reason
              </Label>
              <Input
                id="lot-action-reason"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Document reason for audit log"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLotAction(null)}>
              Cancel
            </Button>
            <Button onClick={handleLotActionSubmit}>Confirm</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Draft Dialog */}
      <Dialog open={createDraftOpen} onOpenChange={setCreateDraftOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Replenishment Draft</DialogTitle>
            <DialogDescription>
              Create a location-only or organization-wide low-stock draft list to review before
              generating supplier-grouped draft POs.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label htmlFor="draft-title" className="text-xs">
                Draft Title (Optional)
              </Label>
              <Input
                id="draft-title"
                value={newDraftTitle}
                onChange={(e) => setNewDraftTitle(e.target.value)}
                placeholder="Weekly Restock List"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Scope</Label>
              <select
                value={newDraftScope}
                onChange={(e) => setNewDraftScope(e.target.value as ReplenishmentDraftScope)}
                className="w-full h-9 px-2.5 rounded-[4px] border border-border bg-surface-base text-xs"
              >
                <option value="ORGANIZATION">Organization-Wide (all branches)</option>
                <option value="LOCATION">Location-Only (single branch)</option>
              </select>
            </div>
            {newDraftScope === 'LOCATION' && (
              <div className="space-y-1">
                <Label className="text-xs">Branch / Location</Label>
                <select
                  value={newDraftLocationId}
                  onChange={(e) => setNewDraftLocationId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[4px] border border-border bg-surface-base text-xs"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={newDraftPopulate}
                onChange={(e) => setNewDraftPopulate(e.target.checked)}
              />
              Auto-populate with all currently open low-stock alerts in this scope
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDraftOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateDraft}>Create Draft</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
