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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { formatCurrency } from '@/lib/erp-logic';
import {
  type ApiClaimStatus,
  type ApiClaimType,
  type ApiDeliveryRecord,
  type ApiDeliveryStatus,
  type ApiPoStatus,
  type ApiPurchaseOrderSummary,
  type ApiQuarantineHold,
  type ApiQuarantineResolution,
  type ApiRejectionDisposition,
  type ApiSupplierClaim,
  acceptDelivery,
  centsToAmount,
  fetchReceptionHubData,
  formatClaimStatusLabel,
  formatDeliveryStatusLabel,
  formatPoStatusLabel,
  formatQuarantineStatusLabel,
  getApiErrorMessage,
  resolveQuarantineHold,
  submitDeliveryQc,
  submitPurchaseOrder,
  updateSupplierClaim,
} from '@/lib/procurement-api';
import { useWorkspace } from '@/lib/store';
import type { Branch } from '@/types/erp';

export const Route = createFileRoute('/reception')({
  component: GoodsReceptionPage,
});

type HubSection = 'orders' | 'deliveries' | 'quarantine';

interface QcLineDraft {
  deliveryLineId: string;
  sku: string;
  itemName: string;
  receivedBaseQty: number;
  acceptedBaseQty: string;
  rejectedBaseQty: string;
  quarantinedBaseQty: string;
  rejectionDisposition: ApiRejectionDisposition;
  defectReasonCode: string;
  lotNumber: string;
  expiresAt: string;
  qcNotes: string;
}

export function GoodsReceptionPage() {
  const { session } = useAuth();
  const { state } = useWorkspace();

  const [purchaseOrders, setPurchaseOrders] = React.useState<ApiPurchaseOrderSummary[]>([]);
  const [deliveries, setDeliveries] = React.useState<ApiDeliveryRecord[]>([]);
  const [quarantineHolds, setQuarantineHolds] = React.useState<ApiQuarantineHold[]>([]);
  const [supplierClaims, setSupplierClaims] = React.useState<ApiSupplierClaim[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [currency, setCurrency] = React.useState<string>(state.settings.currency || 'USD');

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [branchFilter, setBranchFilter] = React.useState<string>('ALL');
  const branchSeededRef = React.useRef(false);

  const [section, setSection] = React.useState<HubSection>('orders');
  const [poStatusFilter, setPoStatusFilter] = React.useState<'All' | ApiPoStatus>('All');
  const [deliveryStatusFilter, setDeliveryStatusFilter] = React.useState<'All' | ApiDeliveryStatus>(
    'All',
  );
  const [query, setQuery] = React.useState('');

  // Quick PO submit state
  const [submittingPoId, setSubmittingPoId] = React.useState<string | null>(null);

  // QC Inspection Sheet state
  const [qcDelivery, setQcDelivery] = React.useState<ApiDeliveryRecord | null>(null);
  const [qcLines, setQcLines] = React.useState<QcLineDraft[]>([]);
  const [qcNotes, setQcNotes] = React.useState('');
  const [submittingQc, setSubmittingQc] = React.useState(false);

  // Accept Delivery Sheet state
  const [acceptTarget, setAcceptTarget] = React.useState<ApiDeliveryRecord | null>(null);
  const [acceptLocationId, setAcceptLocationId] = React.useState('');
  const [acceptClaimType, setAcceptClaimType] = React.useState<ApiClaimType>('CREDIT');
  const [acceptNotes, setAcceptNotes] = React.useState('');
  const [submittingAccept, setSubmittingAccept] = React.useState(false);

  // Quarantine Resolution Sheet state
  const [holdTarget, setHoldTarget] = React.useState<ApiQuarantineHold | null>(null);
  const [holdResolution, setHoldResolution] =
    React.useState<ApiQuarantineResolution>('RELEASE_TO_STOCK');
  const [holdQty, setHoldQty] = React.useState('');
  const [holdClaimType, setHoldClaimType] = React.useState<ApiClaimType>('CREDIT');
  const [holdNotes, setHoldNotes] = React.useState('');
  const [submittingHold, setSubmittingHold] = React.useState(false);

  // Supplier Claim Update Sheet state
  const [claimTarget, setClaimTarget] = React.useState<ApiSupplierClaim | null>(null);
  const [claimStatus, setClaimStatus] = React.useState<ApiClaimStatus>('SUBMITTED');
  const [claimAmount, setClaimAmount] = React.useState('');
  const [claimNotes, setClaimNotes] = React.useState('');
  const [submittingClaim, setSubmittingClaim] = React.useState(false);

  const loadData = React.useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await fetchReceptionHubData(session);
        setPurchaseOrders(data.purchaseOrders);
        setDeliveries(data.deliveries);
        setQuarantineHolds(data.quarantineHolds);
        setSupplierClaims(data.supplierClaims);
        setBranches(data.branches);
        setCurrency(data.currency);

        if (!branchSeededRef.current) {
          if (
            state.activeBranchId !== 'ALL' &&
            data.branches.some((b) => b.id === state.activeBranchId)
          ) {
            setBranchFilter(state.activeBranchId);
          }
          branchSeededRef.current = true;
        }
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [session, state.activeBranchId],
  );

  React.useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const scopedOrders = React.useMemo(
    () => purchaseOrders.filter((po) => branchFilter === 'ALL' || po.locationId === branchFilter),
    [purchaseOrders, branchFilter],
  );

  const scopedDeliveries = React.useMemo(
    () => deliveries.filter((d) => branchFilter === 'ALL' || d.locationId === branchFilter),
    [deliveries, branchFilter],
  );

  const scopedHolds = React.useMemo(
    () => quarantineHolds.filter((h) => branchFilter === 'ALL' || h.locationId === branchFilter),
    [quarantineHolds, branchFilter],
  );

  const scopedPoIds = React.useMemo(() => new Set(scopedOrders.map((p) => p.id)), [scopedOrders]);

  const scopedClaims = React.useMemo(
    () =>
      branchFilter === 'ALL'
        ? supplierClaims
        : supplierClaims.filter((c) => scopedPoIds.has(c.purchaseOrderId)),
    [supplierClaims, branchFilter, scopedPoIds],
  );

  const filteredOrders = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedOrders.filter((po) => {
      if (poStatusFilter !== 'All' && po.status !== poStatusFilter) return false;
      if (!q) return true;
      return `${po.poNumber} ${po.supplier.name} ${po.supplier.code} ${po.location.code} ${po.location.name}`
        .toLowerCase()
        .includes(q);
    });
  }, [scopedOrders, poStatusFilter, query]);

  const filteredDeliveries = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedDeliveries.filter((d) => {
      if (deliveryStatusFilter !== 'All' && d.status !== deliveryStatusFilter) return false;
      if (!q) return true;
      return `${d.receiptNumber} ${d.purchaseOrder.poNumber} ${d.purchaseOrder.supplier.name} ${d.location.code} ${d.carrier ?? ''} ${d.trackingNumber ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [scopedDeliveries, deliveryStatusFilter, query]);

  const filteredHolds = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return scopedHolds;
    return scopedHolds.filter((h) =>
      `${h.goodsReceipt.receiptNumber} ${h.item.sku} ${h.item.name} ${h.location.code} ${h.reasonCode ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [scopedHolds, query]);

  const filteredClaims = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return scopedClaims;
    return scopedClaims.filter((c) =>
      `${c.claimNumber} ${c.purchaseOrder.poNumber} ${c.supplier.name} ${c.item.sku} ${c.item.name}`
        .toLowerCase()
        .includes(q),
    );
  }, [scopedClaims, query]);

  // KPI metrics
  const openPoCount = scopedOrders.filter(
    (p) => p.status === 'SUBMITTED' || p.status === 'PARTIALLY_RECEIVED',
  ).length;
  const pendingQcCount = scopedDeliveries.filter(
    (d) =>
      d.status === 'PENDING_QC' || d.status === 'QC_IN_PROGRESS' || d.status === 'QC_COMPLETED',
  ).length;
  const openHoldsCount = scopedHolds.filter((h) => h.status === 'OPEN').length;
  const openClaimsCount = scopedClaims.filter(
    (c) => c.status === 'OPEN' || c.status === 'SUBMITTED',
  ).length;
  const receivedPoCount = scopedOrders.filter((p) => p.status === 'RECEIVED').length;

  const openQcSheet = (delivery: ApiDeliveryRecord) => {
    setQcDelivery(delivery);
    setQcNotes(delivery.qcNotes ?? '');
    setQcLines(
      delivery.lines.map((line) => ({
        deliveryLineId: line.id,
        sku: line.item.sku,
        itemName: line.item.name,
        receivedBaseQty: line.receivedBaseQty,
        acceptedBaseQty: String(
          line.qcStatus === 'PENDING' ? line.receivedBaseQty : line.acceptedBaseQty,
        ),
        rejectedBaseQty: String(line.rejectedBaseQty),
        quarantinedBaseQty: String(line.quarantinedBaseQty),
        rejectionDisposition: line.rejectionDisposition ?? 'SUPPLIER_CLAIM',
        defectReasonCode: line.defectReasonCode ?? '',
        lotNumber: line.lotNumber ?? '',
        expiresAt: line.expiresAt ? line.expiresAt.slice(0, 10) : '',
        qcNotes: line.qcNotes ?? '',
      })),
    );
  };

  const handleSubmitQc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qcDelivery) return;

    for (const line of qcLines) {
      const acc = Math.max(0, Number.parseInt(line.acceptedBaseQty, 10) || 0);
      const rej = Math.max(0, Number.parseInt(line.rejectedBaseQty, 10) || 0);
      const quar = Math.max(0, Number.parseInt(line.quarantinedBaseQty, 10) || 0);
      if (acc + rej + quar !== line.receivedBaseQty) {
        toast.error(`Line ${line.sku} quantities must sum to ${line.receivedBaseQty}`, {
          description: `Current split: ${acc} accepted + ${rej} rejected + ${quar} quarantined = ${acc + rej + quar}.`,
        });
        return;
      }
    }

    setSubmittingQc(true);
    try {
      await submitDeliveryQc(session, qcDelivery.id, {
        qcNotes: qcNotes.trim() || null,
        lines: qcLines.map((line) => {
          const acceptedBaseQty = Math.max(0, Number.parseInt(line.acceptedBaseQty, 10) || 0);
          const rejectedBaseQty = Math.max(0, Number.parseInt(line.rejectedBaseQty, 10) || 0);
          const quarantinedBaseQty = Math.max(0, Number.parseInt(line.quarantinedBaseQty, 10) || 0);
          return {
            deliveryLineId: line.deliveryLineId,
            acceptedBaseQty,
            rejectedBaseQty,
            quarantinedBaseQty,
            ...(rejectedBaseQty > 0 ? { rejectionDisposition: line.rejectionDisposition } : {}),
            ...(line.defectReasonCode.trim()
              ? { defectReasonCode: line.defectReasonCode.trim() }
              : {}),
            ...(line.lotNumber.trim() ? { lotNumber: line.lotNumber.trim() } : {}),
            ...(line.expiresAt
              ? { expiresAt: new Date(`${line.expiresAt}T23:59:59.000Z`).toISOString() }
              : {}),
            ...(line.qcNotes.trim() ? { qcNotes: line.qcNotes.trim() } : {}),
          };
        }),
      });
      toast.success(`Submitted QC inspection for ${qcDelivery.receiptNumber}`);
      setQcDelivery(null);
      await loadData(true);
    } catch (err) {
      toast.error('Failed to submit QC inspection', { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingQc(false);
    }
  };

  const openAcceptSheet = (delivery: ApiDeliveryRecord) => {
    setAcceptTarget(delivery);
    setAcceptLocationId(delivery.locationId);
    setAcceptClaimType('CREDIT');
    setAcceptNotes(delivery.acceptanceNotes ?? '');
  };

  const handleAcceptDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptTarget) return;
    setSubmittingAccept(true);
    try {
      await acceptDelivery(session, acceptTarget.id, {
        ...(acceptLocationId ? { locationId: acceptLocationId } : {}),
        defaultClaimType: acceptClaimType,
        acceptanceNotes: acceptNotes.trim() || null,
      });
      toast.success(`Accepted delivery ${acceptTarget.receiptNumber} into stock`);
      setAcceptTarget(null);
      await loadData(true);
    } catch (err) {
      toast.error('Failed to accept delivery', { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingAccept(false);
    }
  };

  const openResolveHoldSheet = (hold: ApiQuarantineHold) => {
    setHoldTarget(hold);
    setHoldResolution('RELEASE_TO_STOCK');
    setHoldQty(String(hold.remainingBaseQty));
    setHoldClaimType('CREDIT');
    setHoldNotes('');
  };

  const handleResolveHold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdTarget) return;
    const qty = Math.max(1, Number.parseInt(holdQty, 10) || holdTarget.remainingBaseQty);
    setSubmittingHold(true);
    try {
      await resolveQuarantineHold(session, holdTarget.id, {
        resolution: holdResolution,
        baseQty: Math.min(qty, holdTarget.remainingBaseQty),
        ...(holdResolution === 'SUPPLIER_CLAIM' ? { claimType: holdClaimType } : {}),
        resolutionNotes: holdNotes.trim() || null,
      });
      toast.success(`Resolved quarantine hold for ${holdTarget.item.sku}`);
      setHoldTarget(null);
      await loadData(true);
    } catch (err) {
      toast.error('Failed to resolve quarantine hold', { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingHold(false);
    }
  };

  const openClaimSheet = (claim: ApiSupplierClaim) => {
    setClaimTarget(claim);
    setClaimStatus(claim.status);
    setClaimAmount(String(centsToAmount(claim.claimAmountCents)));
    setClaimNotes(claim.resolutionNotes ?? '');
  };

  const handleUpdateClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimTarget) return;
    const parsedAmount = Number.parseFloat(claimAmount);
    setSubmittingClaim(true);
    try {
      await updateSupplierClaim(session, claimTarget.id, {
        status: claimStatus,
        ...(Number.isFinite(parsedAmount)
          ? { claimAmountCents: Math.max(0, Math.round(parsedAmount * 100)) }
          : {}),
        resolutionNotes: claimNotes.trim() || null,
      });
      toast.success(`Updated claim ${claimTarget.claimNumber}`);
      setClaimTarget(null);
      await loadData(true);
    } catch (err) {
      toast.error('Failed to update supplier claim', { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleSubmitPo = async (po: ApiPurchaseOrderSummary) => {
    setSubmittingPoId(po.id);
    try {
      await submitPurchaseOrder(session, po.id);
      toast.success(`Submitted purchase order ${po.poNumber}`);
      await loadData(true);
    } catch (err) {
      toast.error(`Failed to submit ${po.poNumber}`, { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingPoId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">
            Goods Reception & Purchase Orders
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live purchase orders, staged QC deliveries, quarantine holds, and supplier claims
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={branchFilter} onValueChange={(v) => v && setBranchFilter(v)}>
            <SelectTrigger
              aria-label="Filter by location"
              className="h-8 rounded-[4px] text-xs w-48 bg-card"
            >
              <SelectValue placeholder="All Locations">
                {branchFilter === 'ALL'
                  ? 'All Locations'
                  : (branches.find((b) => b.id === branchFilter)?.name ?? 'All Locations')}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Locations</SelectItem>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={loading || refreshing}
            onClick={() => void loadData(true)}
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>

          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            render={<Link to="/purchase-orders/new" />}
          >
            <Plus className="size-3.5" />
            <span>Create Purchase Order</span>
          </Button>
        </div>
      </div>

      {error ? (
        <div className="px-4 py-3 rounded-[6px] bg-status-error-bg border border-status-error/30 text-status-error-fg flex items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button
            size="xs"
            variant="outline"
            className="rounded-[4px] bg-card text-foreground"
            onClick={() => void loadData(true)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Open Inbound POs</span>
          <span className="font-headline text-2xl font-bold tabular-nums">{openPoCount}</span>
          <span className="text-[11px] text-muted-foreground">Submitted or partially received</span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Deliveries Pending QC</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-info-fg">
            {pendingQcCount}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Awaiting inspection or dock acceptance
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Quarantine & Active Claims</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-warning-fg">
            {openHoldsCount + openClaimsCount}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {openHoldsCount} holds · {openClaimsCount} open claims
          </span>
        </article>
        <article className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Completed Purchase Orders</span>
          <span className="font-headline text-2xl font-bold tabular-nums text-status-success-fg">
            {receivedPoCount}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Fully received into location stock
          </span>
        </article>
      </section>

      {/* Main Workspace Tabs */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="border-b border-border flex flex-wrap items-center justify-between gap-2 px-4 pt-2">
          <Tabs
            value={section}
            onValueChange={(v) => setSection(v as HubSection)}
            className="w-auto gap-0"
          >
            <TabsList variant="line" className="bg-card">
              <TabsTrigger value="orders">
                <span>Purchase Orders</span>
                <TabBadge>{scopedOrders.length}</TabBadge>
              </TabsTrigger>
              <TabsTrigger value="deliveries">
                <span>Goods Deliveries (QC)</span>
                <TabBadge>{scopedDeliveries.length}</TabBadge>
              </TabsTrigger>
              <TabsTrigger value="quarantine">
                <span>Quarantine & Claims</span>
                <TabBadge>{scopedHolds.length + scopedClaims.length}</TabBadge>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="pb-2 flex items-center gap-2">
            <div className="relative w-64">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search PO #, receipt, supplier, SKU..."
                className="pl-8 h-8 text-xs rounded-[4px] bg-background"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>Loading procurement & reception records...</span>
          </div>
        ) : section === 'orders' ? (
          <>
            <div className="px-4 py-2 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    'All',
                    'DRAFT',
                    'SUBMITTED',
                    'PARTIALLY_RECEIVED',
                    'RECEIVED',
                    'CANCELLED',
                  ] as const
                ).map((st) => {
                  const count =
                    st === 'All'
                      ? scopedOrders.length
                      : scopedOrders.filter((p) => p.status === st).length;
                  const active = poStatusFilter === st;
                  return (
                    <Button
                      key={st}
                      type="button"
                      size="xs"
                      variant={active ? 'default' : 'outline'}
                      className="rounded-[4px] text-[11px] h-7"
                      onClick={() => setPoStatusFilter(st)}
                    >
                      {st === 'All' ? 'All' : formatPoStatusLabel(st)} ({count})
                    </Button>
                  );
                })}
              </div>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {filteredOrders.length} purchase orders
              </span>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">PO Number</TableHead>
                  <TableHead className="text-[11px] uppercase">Supplier</TableHead>
                  <TableHead className="text-[11px] uppercase">Destination</TableHead>
                  <TableHead className="text-[11px] uppercase">Expected</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Subtotal</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Total</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      No purchase orders match the active filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredOrders.map((po) => (
                    <TableRow key={po.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/purchase-orders/$poId"
                          params={{ poId: po.id }}
                          className="text-primary font-semibold hover:underline"
                        >
                          {po.poNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        <Link
                          to="/suppliers/$supplierId"
                          params={{ supplierId: po.supplierId }}
                          className="hover:text-primary hover:underline"
                        >
                          {po.supplier.name}
                        </Link>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {po.supplier.code}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-mono font-medium">{po.location.code}</span>
                        <span className="text-muted-foreground"> · {po.location.name}</span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {po.expectedAt ? po.expectedAt.slice(0, 10) : '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                        {formatCurrency(centsToAmount(po.subtotalCents), po.currency || currency)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(centsToAmount(po.totalCents), po.currency || currency)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={formatPoStatusLabel(po.status)} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {po.status === 'DRAFT' ? (
                            <Button
                              size="xs"
                              variant="outline"
                              className="rounded-[4px] text-[11px]"
                              disabled={submittingPoId === po.id}
                              onClick={() => void handleSubmitPo(po)}
                            >
                              {submittingPoId === po.id ? 'Submitting...' : 'Submit PO'}
                            </Button>
                          ) : null}
                          <Button
                            size="xs"
                            variant={
                              po.status === 'SUBMITTED' || po.status === 'PARTIALLY_RECEIVED'
                                ? 'default'
                                : 'outline'
                            }
                            className="rounded-[4px] gap-1 text-[11px]"
                            render={<Link to="/purchase-orders/$poId" params={{ poId: po.id }} />}
                          >
                            <PackageCheck className="size-3" />
                            <span>
                              {po.status === 'SUBMITTED' || po.status === 'PARTIALLY_RECEIVED'
                                ? 'Receive / QC'
                                : 'Inspect'}
                            </span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </>
        ) : section === 'deliveries' ? (
          <>
            <div className="px-4 py-2 border-b border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    'All',
                    'PENDING_QC',
                    'QC_IN_PROGRESS',
                    'QC_COMPLETED',
                    'ACCEPTED',
                    'PARTIALLY_ACCEPTED',
                    'REJECTED',
                    'CANCELLED',
                  ] as const
                ).map((st) => {
                  const count =
                    st === 'All'
                      ? scopedDeliveries.length
                      : scopedDeliveries.filter((d) => d.status === st).length;
                  return (
                    <Button
                      key={st}
                      type="button"
                      size="xs"
                      variant={deliveryStatusFilter === st ? 'default' : 'outline'}
                      className="rounded-[4px] text-[11px] h-7"
                      onClick={() => setDeliveryStatusFilter(st)}
                    >
                      {st === 'All' ? 'All' : formatDeliveryStatusLabel(st)} ({count})
                    </Button>
                  );
                })}
              </div>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {filteredDeliveries.length} deliveries
              </span>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Receipt #</TableHead>
                  <TableHead className="text-[11px] uppercase">PO Number</TableHead>
                  <TableHead className="text-[11px] uppercase">Supplier</TableHead>
                  <TableHead className="text-[11px] uppercase">Location</TableHead>
                  <TableHead className="text-[11px] uppercase">Carrier / Tracking</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">
                    Accepted / Delivered
                  </TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDeliveries.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      No goods deliveries match the active filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDeliveries.map((d) => {
                    const deliveredQty = d.lines.reduce((sum, l) => sum + l.receivedBaseQty, 0);
                    const acceptedQty = d.lines.reduce((sum, l) => sum + l.acceptedBaseQty, 0);
                    const canInspect =
                      d.status === 'PENDING_QC' ||
                      d.status === 'QC_IN_PROGRESS' ||
                      d.status === 'QC_COMPLETED';
                    const canAccept = d.status === 'QC_COMPLETED';
                    return (
                      <TableRow key={d.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          <Link
                            to="/purchase-orders/$poId"
                            params={{ poId: d.purchaseOrderId }}
                            className="text-primary hover:underline"
                          >
                            {d.receiptNumber}
                          </Link>
                          <div className="text-[11px] text-muted-foreground font-normal">
                            {d.deliveredAt.slice(0, 10)}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/purchase-orders/$poId"
                            params={{ poId: d.purchaseOrderId }}
                            className="hover:text-primary hover:underline"
                          >
                            {d.purchaseOrder.poNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {d.purchaseOrder.supplier.name}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {d.location.code}
                          <span className="text-muted-foreground font-sans">
                            {' '}
                            · {d.location.name}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {d.carrier || '—'}
                          {d.trackingNumber ? (
                            <span className="font-mono"> · {d.trackingNumber}</span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {acceptedQty} / {deliveredQty}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={formatDeliveryStatusLabel(d.status)} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {canInspect ? (
                              <Button
                                size="xs"
                                variant="outline"
                                className="rounded-[4px] gap-1 text-[11px]"
                                onClick={() => openQcSheet(d)}
                              >
                                <ClipboardCheck className="size-3" />
                                <span>Inspect QC</span>
                              </Button>
                            ) : null}
                            {canAccept ? (
                              <Button
                                size="xs"
                                className="rounded-[4px] gap-1 text-[11px]"
                                onClick={() => openAcceptSheet(d)}
                              >
                                <CheckCircle2 className="size-3" />
                                <span>Accept</span>
                              </Button>
                            ) : null}
                            <Button
                              size="xs"
                              variant="ghost"
                              className="rounded-[4px] text-[11px]"
                              render={
                                <Link
                                  to="/purchase-orders/$poId"
                                  params={{ poId: d.purchaseOrderId }}
                                />
                              }
                            >
                              Open PO
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </>
        ) : (
          <div className="divide-y divide-border">
            {/* Quarantine Holds */}
            <div>
              <div className="px-4 py-3 bg-surface-subtle/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="size-4 text-status-warning-fg" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider">
                    Quarantine Holds ({filteredHolds.length})
                  </h3>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Release held stock, return to supplier, convert to claim, or scrap
                </span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Receipt #</TableHead>
                    <TableHead className="text-[11px] uppercase">Item / SKU</TableHead>
                    <TableHead className="text-[11px] uppercase">Location</TableHead>
                    <TableHead className="text-[11px] uppercase">Lot / Batch</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">
                      Remaining Qty
                    </TableHead>
                    <TableHead className="text-[11px] uppercase">Reason</TableHead>
                    <TableHead className="text-[11px] uppercase">Status</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHolds.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="py-8 text-center text-xs text-muted-foreground"
                      >
                        No quarantine holds recorded.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredHolds.map((hold) => (
                      <TableRow key={hold.id}>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/purchase-orders/$poId"
                            params={{ poId: hold.goodsReceipt.purchaseOrderId }}
                            className="text-primary font-semibold hover:underline"
                          >
                            {hold.goodsReceipt.receiptNumber}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-medium">{hold.item.name}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {hold.item.sku}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{hold.location.code}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {hold.stockLot?.lotNumber ?? '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {hold.remainingBaseQty} / {hold.quantityBase} {hold.item.unitOfMeasure}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {hold.reasonCode ?? hold.notes ?? '—'}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={formatQuarantineStatusLabel(hold.status)} />
                        </TableCell>
                        <TableCell className="text-right">
                          {hold.status === 'OPEN' ? (
                            <Button
                              size="xs"
                              variant="outline"
                              className="rounded-[4px] text-[11px]"
                              onClick={() => openResolveHoldSheet(hold)}
                            >
                              Resolve Hold
                            </Button>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Resolved</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Supplier Claims */}
            <div>
              <div className="px-4 py-3 bg-surface-subtle/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-status-error-fg" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider">
                    Supplier Claims ({filteredClaims.length})
                  </h3>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Track vendor credits, replacements, and closed discrepancies
                </span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                    <TableHead className="text-[11px] uppercase">Claim #</TableHead>
                    <TableHead className="text-[11px] uppercase">PO Number</TableHead>
                    <TableHead className="text-[11px] uppercase">Supplier</TableHead>
                    <TableHead className="text-[11px] uppercase">Item / SKU</TableHead>
                    <TableHead className="text-[11px] uppercase">Type</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Rejected Qty</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Claim Amount</TableHead>
                    <TableHead className="text-[11px] uppercase">Status</TableHead>
                    <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredClaims.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={9}
                        className="py-8 text-center text-xs text-muted-foreground"
                      >
                        No supplier claims logged.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredClaims.map((claim) => (
                      <TableRow key={claim.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {claim.claimNumber}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/purchase-orders/$poId"
                            params={{ poId: claim.purchaseOrderId }}
                            className="text-primary hover:underline"
                          >
                            {claim.purchaseOrder.poNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs">{claim.supplier.name}</TableCell>
                        <TableCell>
                          <div className="text-xs font-medium">{claim.item.name}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {claim.item.sku}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{claim.claimType}</TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {claim.rejectedBaseQty} {claim.item.unitOfMeasure}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                          {formatCurrency(
                            centsToAmount(claim.claimAmountCents),
                            claim.currency || currency,
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={formatClaimStatusLabel(claim.status)} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="xs"
                            variant="outline"
                            className="rounded-[4px] text-[11px]"
                            onClick={() => openClaimSheet(claim)}
                          >
                            Update Claim
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </section>

      {/* QC Inspection Sheet */}
      <Sheet open={Boolean(qcDelivery)} onOpenChange={(open) => !open && setQcDelivery(null)}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">
              QC Inspection · {qcDelivery?.receiptNumber}
            </SheetTitle>
            <SheetDescription>
              Split received quantities per line across accepted, rejected, and quarantined counts.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSubmitQc} className="flex flex-col gap-4 px-4 py-2">
            {qcLines.map((line, idx) => (
              <div
                key={line.deliveryLineId}
                className="p-3 rounded-[4px] border border-border bg-surface-subtle/50 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">{line.itemName}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{line.sku}</div>
                  </div>
                  <span className="font-mono text-xs font-semibold">
                    Delivered: {line.receivedBaseQty}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Accepted Qty</Label>
                    <Input
                      type="number"
                      min={0}
                      max={line.receivedBaseQty}
                      value={line.acceptedBaseQty}
                      onChange={(e) =>
                        setQcLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, acceptedBaseQty: e.target.value } : l,
                          ),
                        )
                      }
                      className="h-8 text-xs font-mono bg-card"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Rejected Qty</Label>
                    <Input
                      type="number"
                      min={0}
                      max={line.receivedBaseQty}
                      value={line.rejectedBaseQty}
                      onChange={(e) =>
                        setQcLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, rejectedBaseQty: e.target.value } : l,
                          ),
                        )
                      }
                      className="h-8 text-xs font-mono bg-card"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Quarantined Qty</Label>
                    <Input
                      type="number"
                      min={0}
                      max={line.receivedBaseQty}
                      value={line.quarantinedBaseQty}
                      onChange={(e) =>
                        setQcLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, quarantinedBaseQty: e.target.value } : l,
                          ),
                        )
                      }
                      className="h-8 text-xs font-mono bg-card"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Lot Number (Optional)</Label>
                    <Input
                      value={line.lotNumber}
                      onChange={(e) =>
                        setQcLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, lotNumber: e.target.value } : l)),
                        )
                      }
                      className="h-8 text-xs font-mono bg-card"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Expiry Date (Optional)</Label>
                    <Input
                      type="date"
                      value={line.expiresAt}
                      onChange={(e) =>
                        setQcLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, expiresAt: e.target.value } : l)),
                        )
                      }
                      className="h-8 text-xs font-mono bg-card"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Rejection Disposition</Label>
                    <Select
                      value={line.rejectionDisposition}
                      onValueChange={(v) =>
                        v &&
                        setQcLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, rejectionDisposition: v as ApiRejectionDisposition }
                              : l,
                          ),
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs bg-card w-full">
                        <SelectValue>
                          {
                            (
                              {
                                SUPPLIER_CLAIM: 'Supplier Claim',
                                REOPEN_PO: 'Reopen PO Line',
                                QUARANTINE: 'Move to Quarantine',
                                SCRAP: 'Scrap Damaged',
                              } as Record<string, string>
                            )[line.rejectionDisposition]
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SUPPLIER_CLAIM">Supplier Claim</SelectItem>
                        <SelectItem value="REOPEN_PO">Reopen PO Line</SelectItem>
                        <SelectItem value="QUARANTINE">Move to Quarantine</SelectItem>
                        <SelectItem value="SCRAP">Scrap Damaged</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Defect Code</Label>
                    <Input
                      value={line.defectReasonCode}
                      onChange={(e) =>
                        setQcLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, defectReasonCode: e.target.value } : l,
                          ),
                        )
                      }
                      placeholder="e.g. DMG_CARTON"
                      className="h-8 text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Line QC Notes</Label>
                    <Input
                      value={line.qcNotes}
                      onChange={(e) =>
                        setQcLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, qcNotes: e.target.value } : l)),
                        )
                      }
                      placeholder="Inspection notes..."
                      className="h-8 text-xs bg-card"
                    />
                  </div>
                </div>
              </div>
            ))}

            <div className="space-y-1.5">
              <Label className="text-xs">Overall QC Inspection Notes</Label>
              <Textarea
                rows={2}
                value={qcNotes}
                onChange={(e) => setQcNotes(e.target.value)}
                placeholder="Inspector summary, seal integrity, sampling observations..."
                className="text-xs rounded-[4px]"
              />
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setQcDelivery(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingQc}>
                {submittingQc ? 'Saving QC...' : 'Submit QC Inspection'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Accept Delivery Sheet */}
      <Sheet open={Boolean(acceptTarget)} onOpenChange={(open) => !open && setAcceptTarget(null)}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">
              Accept Delivery · {acceptTarget?.receiptNumber}
            </SheetTitle>
            <SheetDescription>
              Posts accepted quantities into branch inventory and creates any pending claims or
              quarantine holds.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleAcceptDelivery} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Putaway Location</Label>
              <Select value={acceptLocationId} onValueChange={(v) => v && setAcceptLocationId(v)}>
                <SelectTrigger className="h-9 text-xs rounded-[4px] w-full">
                  <SelectValue placeholder="Select location">
                    {branches.find((b) => b.id === acceptLocationId)?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Default Claim Type (if rejected qty &gt; 0)</Label>
              <Select
                value={acceptClaimType}
                onValueChange={(v) => v && setAcceptClaimType(v as ApiClaimType)}
              >
                <SelectTrigger className="h-9 text-xs rounded-[4px] w-full">
                  <SelectValue>
                    {
                      (
                        {
                          CREDIT: 'Vendor Credit',
                          REPLACEMENT: 'Replacement Shipment',
                          RETURN: 'Return to Supplier',
                        } as Record<string, string>
                      )[acceptClaimType]
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CREDIT">Vendor Credit</SelectItem>
                  <SelectItem value="REPLACEMENT">Replacement Shipment</SelectItem>
                  <SelectItem value="RETURN">Return to Supplier</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Acceptance Notes</Label>
              <Textarea
                rows={3}
                value={acceptNotes}
                onChange={(e) => setAcceptNotes(e.target.value)}
                placeholder="Bin putaway confirmation or discrepancy summary..."
                className="text-xs rounded-[4px]"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setAcceptTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingAccept}>
                {submittingAccept ? 'Posting Stock...' : 'Confirm Accept Delivery'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Resolve Quarantine Hold Sheet */}
      <Sheet open={Boolean(holdTarget)} onOpenChange={(open) => !open && setHoldTarget(null)}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Resolve Quarantine Hold</SheetTitle>
            <SheetDescription>
              {holdTarget?.item.sku} · {holdTarget?.item.name} ({holdTarget?.remainingBaseQty}{' '}
              remaining)
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleResolveHold} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Resolution Action</Label>
              <Select
                value={holdResolution}
                onValueChange={(v) => v && setHoldResolution(v as ApiQuarantineResolution)}
              >
                <SelectTrigger className="h-9 text-xs rounded-[4px] w-full">
                  <SelectValue>
                    {
                      (
                        {
                          RELEASE_TO_STOCK: 'Release to Stock',
                          RETURN_TO_SUPPLIER: 'Return to Supplier',
                          SUPPLIER_CLAIM: 'Create Supplier Claim',
                          SCRAP: 'Scrap Units',
                        } as Record<string, string>
                      )[holdResolution]
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RELEASE_TO_STOCK">Release to Stock</SelectItem>
                  <SelectItem value="RETURN_TO_SUPPLIER">Return to Supplier</SelectItem>
                  <SelectItem value="SUPPLIER_CLAIM">Create Supplier Claim</SelectItem>
                  <SelectItem value="SCRAP">Scrap Units</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Quantity to Resolve</Label>
              <Input
                type="number"
                min={1}
                max={holdTarget?.remainingBaseQty ?? 1}
                value={holdQty}
                onChange={(e) => setHoldQty(e.target.value)}
                className="h-9 text-xs font-mono rounded-[4px]"
              />
            </div>
            {holdResolution === 'SUPPLIER_CLAIM' ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Claim Type</Label>
                <Select
                  value={holdClaimType}
                  onValueChange={(v) => v && setHoldClaimType(v as ApiClaimType)}
                >
                  <SelectTrigger className="h-9 text-xs rounded-[4px] w-full">
                    <SelectValue>
                      {
                        (
                          {
                            CREDIT: 'Credit',
                            REPLACEMENT: 'Replacement',
                            RETURN: 'Return',
                          } as Record<string, string>
                        )[holdClaimType]
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CREDIT">Credit</SelectItem>
                    <SelectItem value="REPLACEMENT">Replacement</SelectItem>
                    <SelectItem value="RETURN">Return</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label className="text-xs">Resolution Notes</Label>
              <Textarea
                rows={3}
                value={holdNotes}
                onChange={(e) => setHoldNotes(e.target.value)}
                placeholder="Inspector decision notes..."
                className="text-xs rounded-[4px]"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setHoldTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingHold}>
                {submittingHold ? 'Resolving...' : 'Confirm Resolution'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Update Supplier Claim Sheet */}
      <Sheet open={Boolean(claimTarget)} onOpenChange={(open) => !open && setClaimTarget(null)}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">
              Update Claim · {claimTarget?.claimNumber}
            </SheetTitle>
            <SheetDescription>
              {claimTarget?.supplier.name} · {claimTarget?.item.sku}
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleUpdateClaim} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Claim Status</Label>
              <Select
                value={claimStatus}
                onValueChange={(v) => v && setClaimStatus(v as ApiClaimStatus)}
              >
                <SelectTrigger className="h-9 text-xs rounded-[4px] w-full">
                  <SelectValue>
                    {
                      (
                        {
                          OPEN: 'Open',
                          SUBMITTED: 'Submitted',
                          CREDITED: 'Credited',
                          REPLACED: 'Replaced',
                          CLOSED: 'Closed',
                        } as Record<string, string>
                      )[claimStatus]
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="OPEN">Open</SelectItem>
                  <SelectItem value="SUBMITTED">Submitted</SelectItem>
                  <SelectItem value="CREDITED">Credited</SelectItem>
                  <SelectItem value="REPLACED">Replaced</SelectItem>
                  <SelectItem value="CLOSED">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Claim Amount ({claimTarget?.currency || currency})</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={claimAmount}
                onChange={(e) => setClaimAmount(e.target.value)}
                className="h-9 text-xs font-mono rounded-[4px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Resolution Notes</Label>
              <Textarea
                rows={3}
                value={claimNotes}
                onChange={(e) => setClaimNotes(e.target.value)}
                placeholder="Credit memo #, replacement tracking, or correspondence notes..."
                className="text-xs rounded-[4px]"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setClaimTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingClaim}>
                {submittingClaim ? 'Updating...' : 'Save Claim Update'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
