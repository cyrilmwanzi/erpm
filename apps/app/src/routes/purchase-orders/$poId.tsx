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
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { downloadCsv, formatCurrency } from '@/lib/erp-logic';
import {
  type ApiClaimStatus,
  type ApiClaimType,
  type ApiDeliveryPreview,
  type ApiDeliveryRecord,
  type ApiPurchaseOrderDetail,
  type ApiQuarantineHold,
  type ApiQuarantineResolution,
  type ApiRejectionDisposition,
  type ApiSupplierClaim,
  acceptDelivery,
  cancelDelivery,
  cancelPurchaseOrder,
  centsToAmount,
  createPoDelivery,
  fetchPurchaseOrderDetailData,
  formatClaimStatusLabel,
  formatDeliveryStatusLabel,
  formatPoStatusLabel,
  formatQuarantineStatusLabel,
  getApiErrorMessage,
  receivePurchaseOrderDirect,
  resolveQuarantineHold,
  submitDeliveryQc,
  submitPurchaseOrder,
  updateSupplierClaim,
} from '@/lib/procurement-api';
import { formatDecimalQty, getItemUnits, type ItemUnitsDetail } from '@/lib/units-api';
import type { Branch } from '@/types/erp';

const BASE_PACK_VALUE = '__base__';

export const Route = createFileRoute('/purchase-orders/$poId')({
  component: PurchaseOrderDetailPage,
});

interface LineReceiveDraft {
  qty: string;
  packId: string;
  lotNumber: string;
  batchCode: string;
  expiresAt: string;
}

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
  qcNotes: string;
}

export function PurchaseOrderDetailPage() {
  const { poId } = Route.useParams();
  const { session } = useAuth();

  const [po, setPo] = React.useState<ApiPurchaseOrderDetail | null>(null);
  const [deliveryPreview, setDeliveryPreview] = React.useState<ApiDeliveryPreview | null>(null);
  const [deliveries, setDeliveries] = React.useState<ApiDeliveryRecord[]>([]);
  const [quarantineHolds, setQuarantineHolds] = React.useState<ApiQuarantineHold[]>([]);
  const [supplierClaims, setSupplierClaims] = React.useState<ApiSupplierClaim[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Receiving panel inputs (shared for Staged Delivery QC and Direct Receive)
  const [receiveLocationId, setReceiveLocationId] = React.useState('');
  const [carrier, setCarrier] = React.useState('');
  const [trackingNumber, setTrackingNumber] = React.useState('');
  const [packingSlipNumber, setPackingSlipNumber] = React.useState('');
  const [receiptNotes, setReceiptNotes] = React.useState('');
  const [lineDrafts, setLineDrafts] = React.useState<Record<string, LineReceiveDraft>>({});
  const [itemUnitsCache, setItemUnitsCache] = React.useState<Record<string, ItemUnitsDetail>>({});
  const [submittingMode, setSubmittingMode] = React.useState<'staged' | 'direct' | null>(null);

  // PO status action states
  const [submittingPoAction, setSubmittingPoAction] = React.useState(false);
  const [cancelSheetOpen, setCancelSheetOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('');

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

  // Quarantine Hold Sheet state
  const [holdTarget, setHoldTarget] = React.useState<ApiQuarantineHold | null>(null);
  const [holdResolution, setHoldResolution] =
    React.useState<ApiQuarantineResolution>('RELEASE_TO_STOCK');
  const [holdQty, setHoldQty] = React.useState('');
  const [holdClaimType, setHoldClaimType] = React.useState<ApiClaimType>('CREDIT');
  const [holdNotes, setHoldNotes] = React.useState('');
  const [submittingHold, setSubmittingHold] = React.useState(false);

  // Supplier Claim Sheet state
  const [claimTarget, setClaimTarget] = React.useState<ApiSupplierClaim | null>(null);
  const [claimStatus, setClaimStatus] = React.useState<ApiClaimStatus>('SUBMITTED');
  const [claimAmount, setClaimAmount] = React.useState('');
  const [claimNotes, setClaimNotes] = React.useState('');
  const [submittingClaim, setSubmittingClaim] = React.useState(false);

  const loadDetail = React.useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await fetchPurchaseOrderDetailData(session, poId);
        if (!data) {
          setPo(null);
          return;
        }
        setPo(data.po);
        setDeliveryPreview(data.deliveryPreview);
        setDeliveries(data.deliveries);
        setQuarantineHolds(data.quarantineHolds);
        setSupplierClaims(data.supplierClaims);
        setBranches(data.branches);
        setReceiveLocationId(data.po.locationId);

        const nextDrafts: Record<string, LineReceiveDraft> = {};
        for (const line of data.po.lines) {
          const previewLine = data.deliveryPreview?.lines.find(
            (pl) => pl.purchaseOrderLineId === line.id,
          );
          const openQty = previewLine ? previewLine.openBaseQty : line.openBaseQty;
          nextDrafts[line.id] = {
            qty: String(Math.max(0, openQty)),
            packId: BASE_PACK_VALUE,
            lotNumber: '',
            batchCode: '',
            expiresAt: '',
          };
          if (session) {
            getItemUnits(session, line.itemId)
              .then((detail) => setItemUnitsCache((prev) => ({ ...prev, [line.itemId]: detail })))
              .catch(() => undefined);
          }
        }
        setLineDrafts(nextDrafts);
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [session, poId],
  );

  React.useEffect(() => {
    void loadDetail(false);
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="bg-card border border-border rounded-[6px] py-16 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <span>Loading purchase order details...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 space-y-3 text-center">
        <div className="inline-flex items-center gap-2 text-xs text-status-error-fg">
          <AlertCircle className="size-4" />
          <span>{error}</span>
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadDetail(false)}>
            Retry
          </Button>
          <Button variant="ghost" size="sm" render={<Link to="/reception" />}>
            Back to Reception
          </Button>
        </div>
      </div>
    );
  }

  if (!po) {
    return (
      <div className="bg-card border border-border rounded-[6px] p-8 text-center">
        <p className="text-sm font-semibold">Purchase Order {poId} not found</p>
        <Button variant="outline" size="sm" className="mt-3" render={<Link to="/reception" />}>
          Back to Reception
        </Button>
      </div>
    );
  }

  const totalOrderedBase = po.lines.reduce((sum, l) => sum + l.orderedBaseQty, 0);
  const totalAcceptedBase = po.lines.reduce((sum, l) => sum + l.acceptedBaseQty, 0);
  const progressPct =
    totalOrderedBase > 0
      ? Math.min(100, Math.round((totalAcceptedBase / totalOrderedBase) * 100))
      : 0;

  const canReceive =
    (po.status === 'SUBMITTED' || po.status === 'PARTIALLY_RECEIVED') &&
    (deliveryPreview?.canReceiveDelivery ?? po.lines.some((l) => l.openBaseQty > 0));

  const collectReceiveLines = () => {
    const selected: Array<{
      purchaseOrderLineId: string;
      baseQty: number;
      packId?: string | null;
      packQty?: number;
      lotNumber?: string | null;
      batchCode?: string | null;
      expiresAt?: string | null;
    }> = [];

    for (const line of po.lines) {
      const draft = lineDrafts[line.id];
      if (!draft) continue;
      const entered = Number.parseFloat(draft.qty) || 0;
      if (entered <= 0) continue;
      const detail = itemUnitsCache[line.itemId];
      const chosenPack =
        draft.packId !== BASE_PACK_VALUE
          ? detail?.packs.find((p) => p.id === draft.packId)
          : undefined;
      if (chosenPack) {
        const packQty = Math.max(1, Math.round(entered));
        const baseQty = Math.max(1, Math.round(packQty * chosenPack.conversionFactor));
        selected.push({
          purchaseOrderLineId: line.id,
          packId: chosenPack.id,
          packQty,
          baseQty,
          lotNumber: draft.lotNumber.trim() || null,
          batchCode: draft.batchCode.trim() || null,
          expiresAt: draft.expiresAt ? `${draft.expiresAt}T00:00:00.000Z` : null,
        });
      } else {
        selected.push({
          purchaseOrderLineId: line.id,
          baseQty: Math.max(1, Math.round(entered)),
          lotNumber: draft.lotNumber.trim() || null,
          batchCode: draft.batchCode.trim() || null,
          expiresAt: draft.expiresAt ? `${draft.expiresAt}T00:00:00.000Z` : null,
        });
      }
    }
    return selected;
  };

  const handleLogDelivery = async (mode: 'staged' | 'direct') => {
    const linesToReceive = collectReceiveLines();
    if (linesToReceive.length === 0) {
      toast.error('Enter a receive quantity greater than 0 on at least one open line.');
      return;
    }

    setSubmittingMode(mode);
    try {
      if (mode === 'staged') {
        const delivery = await createPoDelivery(session, po.id, {
          locationId: receiveLocationId || po.locationId,
          carrier: carrier.trim() || null,
          trackingNumber: trackingNumber.trim() || null,
          packingSlipNumber: packingSlipNumber.trim() || null,
          notes: receiptNotes.trim() || null,
          lines: linesToReceive,
        });
        toast.success(`Logged staged delivery ${delivery.receiptNumber}`, {
          description: 'Pending QC inspection and acceptance.',
        });
      } else {
        await receivePurchaseOrderDirect(session, po.id, {
          locationId: receiveLocationId || po.locationId,
          carrier: carrier.trim() || null,
          trackingNumber: trackingNumber.trim() || null,
          packingSlipNumber: packingSlipNumber.trim() || null,
          notes: receiptNotes.trim() || undefined,
          lines: linesToReceive,
        });
        toast.success(`Received & accepted delivery for ${po.poNumber}`);
      }
      setCarrier('');
      setTrackingNumber('');
      setPackingSlipNumber('');
      setReceiptNotes('');
      await loadDetail(true);
    } catch (err) {
      toast.error(mode === 'staged' ? 'Failed to log staged delivery' : 'Failed to receive goods', {
        description: getApiErrorMessage(err),
      });
    } finally {
      setSubmittingMode(null);
    }
  };

  const handleSubmitDraftPo = async () => {
    setSubmittingPoAction(true);
    try {
      await submitPurchaseOrder(session, po.id);
      toast.success(`Submitted purchase order ${po.poNumber}`);
      await loadDetail(true);
    } catch (err) {
      toast.error('Failed to submit purchase order', { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingPoAction(false);
    }
  };

  const handleCancelPo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPoAction(true);
    try {
      await cancelPurchaseOrder(session, po.id, cancelReason.trim() || undefined);
      toast.success(`Cancelled purchase order ${po.poNumber}`);
      setCancelSheetOpen(false);
      setCancelReason('');
      await loadDetail(true);
    } catch (err) {
      toast.error('Failed to cancel purchase order', { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingPoAction(false);
    }
  };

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
        toast.error(`Line ${line.sku} quantities must sum to ${line.receivedBaseQty}`);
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
            ...(line.qcNotes.trim() ? { qcNotes: line.qcNotes.trim() } : {}),
          };
        }),
      });
      toast.success(`Submitted QC inspection for ${qcDelivery.receiptNumber}`);
      setQcDelivery(null);
      await loadDetail(true);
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
      toast.success(`Accepted delivery ${acceptTarget.receiptNumber}`);
      setAcceptTarget(null);
      await loadDetail(true);
    } catch (err) {
      toast.error('Failed to accept delivery', { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingAccept(false);
    }
  };

  const handleCancelDelivery = async (delivery: ApiDeliveryRecord) => {
    try {
      await cancelDelivery(session, delivery.id, 'Cancelled at receiving dock');
      toast.success(`Cancelled delivery ${delivery.receiptNumber}`);
      await loadDetail(true);
    } catch (err) {
      toast.error('Failed to cancel delivery', { description: getApiErrorMessage(err) });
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
      await loadDetail(true);
    } catch (err) {
      toast.error('Failed to resolve hold', { description: getApiErrorMessage(err) });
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
      await loadDetail(true);
    } catch (err) {
      toast.error('Failed to update supplier claim', { description: getApiErrorMessage(err) });
    } finally {
      setSubmittingClaim(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon-sm" render={<Link to="/reception" />}>
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{po.poNumber}</span>
              <StatusBadge label={formatPoStatusLabel(po.status)} />
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {totalAcceptedBase} / {totalOrderedBase} base units ({progressPct}%)
              </span>
            </div>
            <h2 className="font-headline text-2xl font-bold tracking-tight">
              {po.supplier.name} → {po.location.name}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            disabled={refreshing}
            onClick={() => void loadDetail(true)}
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() =>
              downloadCsv(
                `${po.poNumber}-receiving-sheet.csv`,
                [
                  'Item ID',
                  'SKU',
                  'Name',
                  'Ordered Base',
                  'Accepted Base',
                  'Pending QC',
                  'Open Base',
                  'Unit Cost',
                  'Line Total',
                ],
                po.lines.map((l) => [
                  l.itemId,
                  l.item.sku,
                  l.item.name,
                  l.orderedBaseQty,
                  l.acceptedBaseQty,
                  l.pendingQcBaseQty,
                  l.openBaseQty,
                  centsToAmount(l.unitCostCents),
                  centsToAmount(l.lineTotalCents),
                ]),
              )
            }
          >
            <Download className="size-3.5" />
            <span>Export CSV</span>
          </Button>

          {po.status === 'DRAFT' ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 text-xs"
              disabled={submittingPoAction}
              onClick={() => void handleSubmitDraftPo()}
            >
              Submit Purchase Order
            </Button>
          ) : null}

          {po.status === 'DRAFT' ||
          po.status === 'SUBMITTED' ||
          po.status === 'PARTIALLY_RECEIVED' ? (
            <Button
              variant="outline"
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs text-status-error-fg border-status-error/40 hover:bg-status-error-bg"
              disabled={submittingPoAction}
              onClick={() => setCancelSheetOpen(true)}
            >
              <XCircle className="size-3.5" />
              <span>Cancel PO</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* 4-Card Metadata Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Supplier
          </span>
          <div>
            <Link
              to="/suppliers/$supplierId"
              params={{ supplierId: po.supplier.id }}
              className="font-semibold text-primary hover:underline"
            >
              {po.supplier.name}
            </Link>
          </div>
          <div className="text-muted-foreground font-mono text-[11px]">
            {po.supplier.code}
            {po.supplier.email ? ` · ${po.supplier.email}` : ''}
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Receiving Location
          </span>
          <div>
            <Link
              to="/branches/$branchId"
              params={{ branchId: po.location.id }}
              className="font-mono font-semibold text-primary hover:underline"
            >
              {po.location.code}
            </Link>
            <span className="text-muted-foreground"> · {po.location.name}</span>
          </div>
          <div className="text-muted-foreground text-[11px]">{po.location.type}</div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Financial Totals
          </span>
          <div className="font-mono font-semibold tabular-nums">
            {formatCurrency(centsToAmount(po.totalCents), po.currency)}
          </div>
          <div className="text-muted-foreground font-mono text-[11px] tabular-nums">
            Subtotal {formatCurrency(centsToAmount(po.subtotalCents), po.currency)} · Tax{' '}
            {formatCurrency(centsToAmount(po.taxCents), po.currency)}
          </div>
        </article>

        <article className="bg-card border border-border rounded-[6px] p-4 space-y-1 text-xs">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
            Schedule & Lifecycle
          </span>
          <div className="font-mono font-semibold tabular-nums">
            Expected: {po.expectedAt ? po.expectedAt.slice(0, 10) : 'Not set'}
          </div>
          <div className="text-muted-foreground text-[11px] font-mono">
            Created {po.createdAt.slice(0, 10)}
            {po.submittedAt ? ` · Submitted ${po.submittedAt.slice(0, 10)}` : ''}
          </div>
        </article>
      </section>

      {/* Dock Reception / Delivery Logging Controls */}
      {canReceive ? (
        <section className="bg-card border border-border rounded-[6px] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Dock Check-In & Delivery Logging</h3>
              <p className="text-[11px] text-muted-foreground">
                Log a staged delivery for QC inspection, or receive & accept open quantities
                directly into stock.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs"
                disabled={submittingMode !== null}
                onClick={() => void handleLogDelivery('direct')}
              >
                <PackageCheck className="size-3.5" />
                <span>
                  {submittingMode === 'direct' ? 'Receiving...' : 'Direct Receive & Accept'}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs"
                disabled={submittingMode !== null}
                onClick={() => void handleLogDelivery('staged')}
              >
                <Truck className="size-3.5" />
                <span>
                  {submittingMode === 'staged' ? 'Logging Delivery...' : 'Log Staged Delivery (QC)'}
                </span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Receiving Location</Label>
              <Select value={receiveLocationId} onValueChange={(v) => v && setReceiveLocationId(v)}>
                <SelectTrigger className="h-8 rounded-[4px] text-xs w-full">
                  <SelectValue placeholder="Select location">
                    {branches.find((b) => b.id === receiveLocationId)?.name}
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
            <div className="space-y-1">
              <Label className="text-xs">Carrier</Label>
              <Input
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                placeholder="e.g. DHL Freight"
                className="h-8 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tracking Number</Label>
              <Input
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="AWB / Tracking #"
                className="h-8 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Packing Slip #</Label>
              <Input
                value={packingSlipNumber}
                onChange={(e) => setPackingSlipNumber(e.target.value)}
                placeholder="Slip / Waybill #"
                className="h-8 rounded-[4px] font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Receipt Notes</Label>
              <Input
                value={receiptNotes}
                onChange={(e) => setReceiptNotes(e.target.value)}
                placeholder="Seal, dock notes..."
                className="h-8 rounded-[4px] text-xs"
              />
            </div>
          </div>
        </section>
      ) : null}

      {/* Line Items & Financial Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <section className="lg:col-span-2 bg-card border border-border rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-semibold">Line Items & Open Receiving Quantities</h3>
            <span className="font-mono text-[11px] text-muted-foreground">
              {po.lines.length} SKU lines
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="text-[11px] uppercase">SKU / Item</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Ordered</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Accepted</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Pending QC</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Open</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Unit Cost</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Receive Qty</TableHead>
                <TableHead className="text-[11px] uppercase">Lot / Expiry</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {po.lines.map((line) => {
                const draft = lineDrafts[line.id] ?? {
                  qty: '0',
                  packId: BASE_PACK_VALUE,
                  lotNumber: '',
                  batchCode: '',
                  expiresAt: '',
                };
                const itemPacks = (itemUnitsCache[line.itemId]?.packs ?? []).filter(
                  (p) => p.isPurchasable,
                );
                const selectedPack =
                  draft.packId !== BASE_PACK_VALUE
                    ? itemPacks.find((p) => p.id === draft.packId)
                    : undefined;
                const enteredQty = Number.parseFloat(draft.qty) || 0;
                const basePreview = selectedPack
                  ? Math.round(enteredQty * selectedPack.conversionFactor)
                  : null;
                return (
                  <TableRow key={line.id}>
                    <TableCell>
                      <Link
                        to="/items/$itemId"
                        params={{ itemId: line.itemId }}
                        className="text-xs font-semibold text-foreground hover:text-primary hover:underline block"
                      >
                        {line.item.name}
                      </Link>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {line.item.sku} · {line.item.unitOfMeasure}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {line.orderedBaseQty}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-status-success-fg">
                      {line.acceptedBaseQty}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-status-info-fg">
                      {line.pendingQcBaseQty}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {line.openBaseQty}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCurrency(centsToAmount(line.unitCostCents), po.currency)}
                    </TableCell>
                    <TableCell className="text-right">
                      {canReceive && line.openBaseQty > 0 ? (
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center justify-end gap-1.5">
                            {itemPacks.length > 0 ? (
                              <Select
                                value={draft.packId}
                                onValueChange={(v) =>
                                  v &&
                                  setLineDrafts((prev) => ({
                                    ...prev,
                                    [line.id]: { ...draft, packId: v },
                                  }))
                                }
                              >
                                <SelectTrigger className="w-28 h-8 rounded-[4px] text-[11px]">
                                  <SelectValue>
                                    {(() => {
                                      if (draft.packId === BASE_PACK_VALUE) {
                                        return line.item.unitOfMeasure;
                                      }
                                      const pack = itemPacks.find((p) => p.id === draft.packId);
                                      return pack
                                        ? `${pack.name} (×${formatDecimalQty(pack.conversionFactorDecimal)})`
                                        : undefined;
                                    })()}
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={BASE_PACK_VALUE}>
                                    {line.item.unitOfMeasure}
                                  </SelectItem>
                                  {itemPacks.map((p) => (
                                    <SelectItem key={p.id} value={p.id}>
                                      {p.name} (×{formatDecimalQty(p.conversionFactorDecimal)})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : null}
                            <Input
                              type="number"
                              aria-label={`Receive qty for ${line.item.sku}`}
                              min={0}
                              value={draft.qty}
                              onChange={(e) =>
                                setLineDrafts((prev) => ({
                                  ...prev,
                                  [line.id]: { ...draft, qty: e.target.value },
                                }))
                              }
                              className="w-20 h-8 rounded-[4px] font-mono text-xs text-right"
                            />
                          </div>
                          {basePreview !== null ? (
                            <span className="text-[10px] font-mono text-muted-foreground">
                              = {basePreview} {line.item.unitOfMeasure}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {canReceive && line.openBaseQty > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            placeholder="Lot #"
                            value={draft.lotNumber}
                            onChange={(e) =>
                              setLineDrafts((prev) => ({
                                ...prev,
                                [line.id]: { ...draft, lotNumber: e.target.value },
                              }))
                            }
                            className="w-20 h-8 rounded-[4px] font-mono text-xs"
                          />
                          <Input
                            type="date"
                            value={draft.expiresAt}
                            onChange={(e) =>
                              setLineDrafts((prev) => ({
                                ...prev,
                                [line.id]: { ...draft, expiresAt: e.target.value },
                              }))
                            }
                            className="w-32 h-8 rounded-[4px] font-mono text-xs"
                          />
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </section>

        {/* Order Totals & Instructions */}
        <aside className="bg-card border border-border rounded-[6px] p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold">Order Totals & Notes</h3>
          <div className="space-y-2 pt-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Merchandise Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(centsToAmount(po.subtotalCents), po.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tax</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(centsToAmount(po.taxCents), po.currency)}
              </span>
            </div>
            <div className="pt-2 border-t border-border flex justify-between items-center">
              <span className="font-semibold">Total Order Value</span>
              <span className="font-mono text-base font-bold tabular-nums">
                {formatCurrency(centsToAmount(po.totalCents), po.currency)}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-border space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium block">
              Receiving Instructions
            </span>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {po.notes || 'Standard receiving and QC checks apply.'}
            </p>
          </div>
        </aside>
      </div>

      {/* Linked Goods Deliveries & QC Inspections */}
      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold">Goods Deliveries & QC Inspections</h3>
          <span className="font-mono text-[11px] text-muted-foreground">
            {deliveries.length} deliveries logged
          </span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Receipt #</TableHead>
              <TableHead className="text-[11px] uppercase">Delivered At</TableHead>
              <TableHead className="text-[11px] uppercase">Carrier / Tracking</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Delivered</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Accepted</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Rejected / Quar.</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-[11px] uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {deliveries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-xs text-muted-foreground">
                  No deliveries logged for this purchase order yet.
                </TableCell>
              </TableRow>
            ) : (
              deliveries.map((d) => {
                const delivered = d.lines.reduce((s, l) => s + l.receivedBaseQty, 0);
                const accepted = d.lines.reduce((s, l) => s + l.acceptedBaseQty, 0);
                const rejected = d.lines.reduce((s, l) => s + l.rejectedBaseQty, 0);
                const quarantined = d.lines.reduce((s, l) => s + l.quarantinedBaseQty, 0);
                const canInspect =
                  d.status === 'PENDING_QC' ||
                  d.status === 'QC_IN_PROGRESS' ||
                  d.status === 'QC_COMPLETED';
                const canAccept = d.status === 'QC_COMPLETED';
                const canCancel =
                  d.status === 'PENDING_QC' ||
                  d.status === 'QC_IN_PROGRESS' ||
                  d.status === 'QC_COMPLETED';

                return (
                  <TableRow key={d.id}>
                    <TableCell className="font-mono text-xs font-semibold text-primary">
                      {d.receiptNumber}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {d.deliveredAt.slice(0, 10)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {d.carrier || '—'}
                      {d.trackingNumber ? (
                        <span className="font-mono"> · {d.trackingNumber}</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {delivered}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-status-success-fg">
                      {accepted}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-status-warning-fg">
                      {rejected} / {quarantined}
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
                        {canCancel ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            className="rounded-[4px] text-[11px] text-status-error-fg"
                            onClick={() => void handleCancelDelivery(d)}
                          >
                            Cancel
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>

      {/* Quarantine Holds & Supplier Claims for this PO */}
      {quarantineHolds.length > 0 || supplierClaims.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-card border border-border rounded-[6px] overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <ShieldAlert className="size-4 text-status-warning-fg" />
              <h3 className="text-sm font-semibold">Quarantine Holds ({quarantineHolds.length})</h3>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Item</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Remaining</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quarantineHolds.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-6 text-center text-xs text-muted-foreground"
                    >
                      No quarantine holds on this PO.
                    </TableCell>
                  </TableRow>
                ) : (
                  quarantineHolds.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell>
                        <div className="text-xs font-medium">{h.item.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {h.item.sku} · {h.goodsReceipt.receiptNumber}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {h.remainingBaseQty} / {h.quantityBase}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={formatQuarantineStatusLabel(h.status)} />
                      </TableCell>
                      <TableCell className="text-right">
                        {h.status === 'OPEN' ? (
                          <Button
                            size="xs"
                            variant="outline"
                            className="rounded-[4px] text-[11px]"
                            onClick={() => openResolveHoldSheet(h)}
                          >
                            Resolve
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
          </section>

          <section className="bg-card border border-border rounded-[6px] overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <AlertTriangle className="size-4 text-status-error-fg" />
              <h3 className="text-sm font-semibold">Supplier Claims ({supplierClaims.length})</h3>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                  <TableHead className="text-[11px] uppercase">Claim #</TableHead>
                  <TableHead className="text-[11px] uppercase">Item / Qty</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Amount</TableHead>
                  <TableHead className="text-[11px] uppercase">Status</TableHead>
                  <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {supplierClaims.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-6 text-center text-xs text-muted-foreground"
                    >
                      No supplier claims on this PO.
                    </TableCell>
                  </TableRow>
                ) : (
                  supplierClaims.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {c.claimNumber}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs">{c.item.sku}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {c.rejectedBaseQty} {c.item.unitOfMeasure} ({c.claimType})
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatCurrency(centsToAmount(c.claimAmountCents), c.currency)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={formatClaimStatusLabel(c.status)} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          className="rounded-[4px] text-[11px]"
                          onClick={() => openClaimSheet(c)}
                        >
                          Update
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </section>
        </div>
      ) : null}

      {/* Cancel PO Sheet */}
      <Sheet open={cancelSheetOpen} onOpenChange={setCancelSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Cancel Purchase Order</SheetTitle>
            <SheetDescription>
              Cancel {po.poNumber}. Any open unreceived quantities will be closed.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCancelPo} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Cancellation Reason</Label>
              <Textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Supplier stockout, duplicate PO, or revised schedule..."
                className="text-xs rounded-[4px]"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setCancelSheetOpen(false)}>
                Keep PO
              </Button>
              <Button type="submit" variant="destructive" disabled={submittingPoAction}>
                {submittingPoAction ? 'Cancelling...' : 'Confirm Cancel PO'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* QC Inspection Sheet */}
      <Sheet open={Boolean(qcDelivery)} onOpenChange={(open) => !open && setQcDelivery(null)}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">
              QC Inspection · {qcDelivery?.receiptNumber}
            </SheetTitle>
            <SheetDescription>
              Record accepted, rejected, and quarantined quantities for each delivery line.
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
              </div>
            ))}

            <div className="space-y-1.5">
              <Label className="text-xs">Overall QC Inspection Notes</Label>
              <Textarea
                rows={2}
                value={qcNotes}
                onChange={(e) => setQcNotes(e.target.value)}
                placeholder="Inspector notes..."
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
              Posts accepted inventory into stock and records any rejections or quarantine holds.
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
              <Label className="text-xs">Default Claim Type</Label>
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
                placeholder="Putaway confirmation..."
                className="text-xs rounded-[4px]"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setAcceptTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingAccept}>
                {submittingAccept ? 'Accepting...' : 'Confirm Accept Delivery'}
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
              {holdTarget?.item.sku} ({holdTarget?.remainingBaseQty} remaining)
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleResolveHold} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Resolution</Label>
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
              <Label className="text-xs">Quantity</Label>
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
              <Label className="text-xs">Status</Label>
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
              <Label className="text-xs">
                Claim Amount ({claimTarget?.currency ?? po.currency})
              </Label>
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
